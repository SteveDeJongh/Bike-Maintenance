require "rails_helper"

RSpec.describe Maintenance::DuePoint do
  let(:event_class) { Struct.new(:id, :service_type_id, :performed_at) }

  let(:allowances) do
    {
      1 => { allowance_distance_meters: 500, allowance_calendar_amount: 1, allowance_calendar_unit: "year" },
      2 => { allowance_distance_meters: 250, allowance_calendar_amount: nil, allowance_calendar_unit: nil },
    }
  end

  describe ".numeric_candidates" do
    it "starts with the baseline point and skips events without a position" do
      events = [ event_class.new(10, 1, Time.zone.now), event_class.new(11, 2, Time.zone.now) ]
      candidates = described_class.numeric_candidates(
        :distance, effective: { distance_meters: 400 }, events: events, allowances_by_type: allowances,
        position_for: ->(event) { event.id == 10 ? 100 : nil },
      )

      expect(candidates.map { |c| c.slice(:position, :due) }).to eq([ { position: 0, due: 400 }, { position: 100, due: 600 } ])
    end

    it "is nil for an inactive dimension" do
      expect(described_class.numeric_candidates(:moving_time, effective: {}, events: [], allowances_by_type: {}, position_for: ->(_) { 0 })).to be_nil
    end
  end

  describe ".calendar_candidates" do
    it "leaves out events whose satisfier buys no calendar time" do
      events = [ event_class.new(10, 1, Time.zone.local(2026, 3, 1)), event_class.new(11, 2, Time.zone.local(2026, 4, 1)) ]
      candidates = described_class.calendar_candidates(
        effective: { calendar_amount: 6, calendar_unit: "month" }, baseline_date: Date.new(2026, 1, 1),
        events: events, allowances_by_type: allowances,
      )

      expect(candidates.map { |c| c[:due] }).to eq([ Date.new(2026, 7, 1), Date.new(2027, 3, 1) ])
    end
  end

  describe ".walk" do
    def candidate(position, due) = { position: position, due: due, event: position }

    it "resets on a raise or a tie, not on a lower due point" do
      walked = described_class.walk([ candidate(0, 500), candidate(100, 350), candidate(250, 500), candidate(300, 800) ])

      expect(walked.map { |c| c[:reset] }).to eq([ true, false, true, true ])
    end

    it "always ends its last reset on .winner's candidate" do
      rng = Random.new(42)
      200.times do
        candidates = Array.new(rng.rand(1..8)) { |i| candidate(i * 10, rng.rand(0..60)) }
        last_reset = described_class.walk(candidates).reverse.find { |c| c[:reset] }

        expect(last_reset[:event]).to eq(described_class.winner(candidates)[:event])
      end
    end
  end
end
