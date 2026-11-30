module Maintenance
  # The due-point rule, shared by Maintenance::RequirementStatus (where a
  # requirement stands now) and Maintenance::RequirementHistory (every
  # cycle over the component's life, for the service chart) so the two can
  # never drift apart. Pure: no queries -- callers supply positions.
  #
  # Per dimension, the candidates are one synthetic baseline point
  # (position 0 -- or the baseline date for calendar -- with the
  # dimension's own threshold as its allowance) followed by every
  # satisfying event in time order, each with its own resolved allowance.
  # The due point is the MAX of position + allowance over all of them, ties
  # preferring the later candidate. See docs/service-requirements.md.
  module DuePoint
    NUMERIC_KEYS = {
      distance: { threshold: :distance_meters, allowance: :allowance_distance_meters },
      moving_time: { threshold: :moving_time_seconds, allowance: :allowance_moving_time_seconds },
    }.freeze

    # [{ position:, due:, event: }] for distance or moving_time, or nil
    # when the dimension isn't active. `position_for` returns an event's
    # position, or nil to leave it out (BatchedPositionQuery's bounding
    # excludes provably dominated events).
    def self.numeric_candidates(dimension, effective:, events:, allowances_by_type:, position_for:)
      keys = NUMERIC_KEYS.fetch(dimension)
      threshold = effective[keys[:threshold]]
      return nil if threshold.blank?

      candidates = [ { position: 0, due: threshold, event: nil } ]
      events.each do |event|
        position = position_for.call(event)
        next if position.nil?

        allowance = allowances_by_type.fetch(event.service_type_id)[keys[:allowance]]
        candidates << { position: position, due: position + allowance, event: event }
      end
      candidates
    end

    # The calendar equivalent: positions and due points are dates. An event
    # whose satisfier has no calendar allowance isn't a candidate.
    def self.calendar_candidates(effective:, baseline_date:, events:, allowances_by_type:)
      amount = effective[:calendar_amount]
      unit = effective[:calendar_unit]
      return nil unless amount.present? && unit.present?

      candidates = [ { position: baseline_date, due: calendar_due(baseline_date, amount, unit), event: nil } ]
      events.each do |event|
        allowances = allowances_by_type.fetch(event.service_type_id)
        a_amount = allowances[:allowance_calendar_amount]
        a_unit = allowances[:allowance_calendar_unit]
        next unless a_amount.present? && a_unit.present?

        date = event.performed_at.to_date
        candidates << { position: date, due: calendar_due(date, a_amount, a_unit), event: event }
      end
      candidates
    end

    # Date#advance handles mixed units and end-of-month clamping.
    def self.calendar_due(date, amount, unit)
      date.advance(unit.pluralize.to_sym => amount)
    end

    # The candidate that sets the due point: the max due, ties preferring
    # the later one.
    def self.winner(candidates)
      candidates.reduce { |best, candidate| candidate[:due] >= best[:due] ? candidate : best }
    end

    # Each candidate in order with `reset:` -- whether it moved the running
    # due point (ties count, as in #winner). The last candidate with
    # reset: true is always #winner's, so a chart built from this walk ends
    # exactly where the status does.
    def self.walk(candidates)
      running_due = nil
      candidates.map do |candidate|
        reset = running_due.nil? || candidate[:due] >= running_due
        running_due = candidate[:due] if reset
        candidate.merge(reset: reset)
      end
    end
  end
end
