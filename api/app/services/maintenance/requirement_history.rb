module Maintenance
  # Every service cycle of one requirement over its component's life -- the
  # component page's service chart (GET /component_service_requirements/:id/history,
  # docs/service-requirements.md, "Service chart").
  #
  # Mirrors Maintenance::RequirementStatus rather than re-implementing it:
  # the candidates, allowances and reset rule come from Maintenance::DuePoint,
  # the counted rides from Maintenance::CountedRidesSql, the baseline from
  # Component#service_baseline_at, and the driving dimension from running
  # RequirementStatus itself over the positions computed here. Walking the
  # candidates in time order with a running max (DuePoint.walk) gives the
  # cycles; its last reset is always RequirementStatus's setting event, so
  # each dimension's final point equals the status the row shows.
  #
  # Queries stay constant however many rides and events there are: the
  # satisfying events, the assignments with their bikes, and one ride query
  # with a running SUM() window. Event positions are looked up in Ruby.
  class RequirementHistory
    NUMERIC_DIMENSIONS = { distance: "distance_meters", moving_time: "moving_time" }.freeze

    def self.call(requirement, now: Time.current)
      new(requirement, now).call
    end

    def initialize(requirement, now)
      @requirement = requirement
      @component = requirement.component
      @now = now
      @effective = requirement.effective
      @allowances_by_type = effective[:satisfiers].index_by { |s| s[:service_type_id] }
    end

    def call
      events = MaintenanceEvent
        .where(component_id: component.id, service_type_id: allowances_by_type.keys)
        .includes(:service_type).order(:performed_at, :id).to_a
      assignments = component.component_assignments.includes(:bike).order(:started_at).to_a
      baseline_at = assignments.first&.started_at || component.acquired_on
      rides = numeric_active? ? counted_rides : []

      positions = numeric_positions(events, rides)
      dimensions = {}
      walks = {}

      NUMERIC_DIMENSIONS.each_key do |dimension|
        candidates = DuePoint.numeric_candidates(
          dimension, effective: effective, events: events, allowances_by_type: allowances_by_type,
          position_for: ->(event) { positions.dig(event.id, dimension) },
        )
        next if candidates.nil?

        walks[dimension] = DuePoint.walk(candidates)
        dimensions[dimension] = numeric_series(dimension, walks[dimension], rides, baseline_at, positions.dig(:now, dimension))
      end

      calendar = DuePoint.calendar_candidates(
        effective: effective, baseline_date: baseline_at.to_date, events: events, allowances_by_type: allowances_by_type,
      )
      if calendar
        walks[:days] = DuePoint.walk(calendar)
        dimensions[:days] = calendar_series(walks[:days], baseline_at)
      end

      status = RequirementStatus.new(
        requirement, BatchedPositionQuery::Bundle.new(baseline_at: baseline_at, events: events, positions: positions),
      ).call

      {
        requirement: {
          id: requirement.id,
          name: effective[:name],
          warning_threshold_percent: NotificationSetting.effective_for(
            user: component.user, category: component.category,
          )[:warning_threshold_percent],
          dimensions: dimensions.keys,
          driving_dimension: status.driving_dimension,
        },
        installations: assignments.map do |assignment|
          {
            id: assignment.id, bike: { id: assignment.bike.id, name: assignment.bike.name },
            ride_context: assignment.ride_context, started_at: assignment.started_at, ended_at: assignment.ended_at,
          }
        end,
        baseline_at: baseline_at,
        now: now,
        retired_on: component.retired_on,
        dimensions: dimensions,
        events: serialize_events(events, walks, positions),
      }
    end

    private

    attr_reader :requirement, :component, :now, :effective, :allowances_by_type

    def numeric_active?
      effective[:distance_meters].present? || effective[:moving_time_seconds].present?
    end

    # Every counted ride up to now, oldest first, with its running position
    # on both numeric dimensions. A null moving_time adds nothing, matching
    # SUM() in BatchedPositionQuery.
    def counted_rides
      sql = <<~SQL
        SELECT
          sa.moved_at,
          SUM(COALESCE(sa.distance_meters, 0)) OVER running AS distance_position,
          SUM(COALESCE(sa.moving_time, 0)) OVER running AS moving_time_position
        FROM component_assignments ca
        CROSS JOIN (SELECT CAST(:ride_filter AS text) AS ride_filter) req
        JOIN strava_activities sa ON #{CountedRidesSql.condition(assignment_alias: "ca", activity_alias: "sa", requirement_alias: "req")}
        WHERE ca.component_id = :component_id AND sa.moved_at <= :now
        WINDOW running AS (ORDER BY sa.moved_at, sa.id ROWS UNBOUNDED PRECEDING)
        ORDER BY sa.moved_at, sa.id
      SQL
      bound = ActiveRecord::Base.sanitize_sql([ sql, { ride_filter: effective[:ride_filter], component_id: component.id, now: now } ])

      ActiveRecord::Base.connection.select_all(bound).map do |row|
        {
          at: row["moved_at"].is_a?(String) ? Time.zone.parse(row["moved_at"]) : row["moved_at"].in_time_zone,
          distance: row["distance_position"].to_i,
          moving_time: row["moving_time_position"].to_i,
        }
      end
    end

    # { event_id => {distance:, moving_time:}, :now => {...} } -- the same
    # shape BatchedPositionQuery hands RequirementStatus. An event's position
    # counts every ride up to and including its own time (<=, as there).
    def numeric_positions(events, rides)
      times = rides.map { |ride| ride[:at] }
      position_at = lambda do |time|
        index = times.bsearch_index { |at| at > time } || rides.size
        ride = index.zero? ? nil : rides[index - 1]
        { distance: ride ? ride[:distance] : 0, moving_time: ride ? ride[:moving_time] : 0 }
      end

      positions = events.to_h { |event| [ event.id, position_at.call(event.performed_at) ] }
      positions[:now] = position_at.call(now)
      positions
    end

    # Points: the baseline, one per counted ride, a before/after pair at
    # each reset (the vertical drop), and now.
    def numeric_series(dimension, walk, rides, baseline_at, now_position)
      resets = walk.select { |c| c[:reset] }
      cycles = build_cycles(resets, baseline_at) { |cycle_start, next_reset| (next_reset ? next_reset[:position] : now_position) - cycle_start[:position] }

      timeline = rides.map { |ride| [ ride[:at], 0, ride ] } +
        resets.drop(1).map { |reset| [ reset[:event].performed_at, 1, reset ] }
      timeline.sort_by!.with_index { |(at, kind, _), index| [ at, kind, index ] }

      start = resets.first
      points = [ { at: baseline_at, position: 0, used: 0 } ]
      timeline.each do |at, kind, entry|
        if kind.zero?
          position = entry[dimension]
          points << { at: at, position: position, used: position - start[:position] }
        else
          points << { at: at, position: entry[:position], used: entry[:position] - start[:position] }
          start = entry
          points << { at: at, position: entry[:position], used: 0 }
        end
      end
      points << { at: now, position: now_position, used: now_position - start[:position] }

      { points: points, cycles: cycles, current: current(start, now_position) }
    end

    # Calendar: used is days since the cycle's start date. Points only where
    # the line bends (the baseline, each reset, now); it's straight between.
    def calendar_series(walk, baseline_at)
      today = Date.current
      baseline_date = baseline_at.to_date
      resets = walk.select { |c| c[:reset] }
      cycles = build_cycles(resets, baseline_at) { |cycle_start, next_reset| ((next_reset ? next_reset[:position] : today) - cycle_start[:position]).to_i }

      days = ->(date) { (date - baseline_date).to_i }
      start = resets.first
      points = [ { at: baseline_at, position: 0, used: 0 } ]
      resets.drop(1).each do |reset|
        at = reset[:event].performed_at
        points << { at: at, position: days.call(reset[:position]), used: (reset[:position] - start[:position]).to_i }
        start = reset
        points << { at: at, position: days.call(reset[:position]), used: 0 }
      end
      points << { at: now, position: days.call(today), used: (today - start[:position]).to_i }

      allowance = (start[:due] - start[:position]).to_i
      used = (today - start[:position]).to_i
      { points: points, cycles: cycles, current: { used: used, allowance: allowance, remaining: (start[:due] - today).to_i } }
    end

    def build_cycles(resets, baseline_at)
      resets.each_with_index.map do |reset, index|
        next_reset = resets[index + 1]
        allowance = reset[:due] - reset[:position]
        allowance = allowance.to_i if allowance.is_a?(Rational)
        peak_used = yield(reset, next_reset)
        {
          start_at: reset[:event]&.performed_at || baseline_at,
          start_position: reset[:position],
          allowance: allowance,
          setting_event_id: reset[:event]&.id,
          end_at: next_reset && next_reset[:event].performed_at,
          peak_used: peak_used,
          late: peak_used > allowance,
        }
      end
    end

    def current(start, now_position)
      allowance = start[:due] - start[:position]
      { used: now_position - start[:position], allowance: allowance, remaining: start[:due] - now_position }
    end

    # Per dimension: the event's position (meters, seconds, or its date),
    # whether it moved the due point, and the gap since the previous
    # satisfying event (null for the first; days for calendar) -- part 2's
    # gap column.
    def serialize_events(events, walks, positions)
      resets = walks.transform_values { |walk| walk.select { |c| c[:event] }.to_h { |c| [ c[:event].id, c[:reset] ] } }
      previous = nil

      events.map do |event|
        dims = walks.keys.to_h do |dimension|
          position = event_position(event, dimension, positions)
          since_previous = previous && (position - event_position(previous, dimension, positions))
          since_previous = since_previous.to_i if dimension == :days && since_previous
          [ dimension, { position: position, reset: resets[dimension].fetch(event.id, false), since_previous: since_previous } ]
        end
        previous = event

        {
          event_id: event.id,
          performed_at: event.performed_at,
          service_type_id: event.service_type_id,
          service_type_name: event.service_type.name,
          dimensions: dims,
        }
      end
    end

    def event_position(event, dimension, positions)
      dimension == :days ? event.performed_at.to_date : positions.dig(event.id, dimension)
    end
  end
end
