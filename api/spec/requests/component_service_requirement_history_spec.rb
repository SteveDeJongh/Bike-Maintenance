require "rails_helper"

RSpec.describe "GET /component_service_requirements/:id/history", type: :request do
  let!(:current_user) { create(:user) }
  before { sign_in(current_user) }

  let(:bike) { create(:bike, user: current_user, name: "Soloist") }
  let(:component) { create(:component, user: current_user, category: "chain", acquired_on: Date.new(2026, 1, 1)) }
  let(:hot_wax) { create(:service_type, user: current_user, name: "Hot wax") }
  let(:drip_wax) { create(:service_type, user: current_user, name: "Drip wax") }

  def install(on: bike, from: Time.zone.local(2026, 1, 1, 8), to: nil, ride_context: "both")
    create(:component_assignment, component: component, bike: on, started_at: from, ended_at: to, ride_context: ride_context)
  end

  # Hot wax buys 500 km, drip wax 250 km.
  def chain_lube(**attrs)
    requirement = create(:component_service_requirement, component: component, name: "Chain lube",
      distance_interval_meters: 500_000, service_type: hot_wax, **attrs)
    create(:service_requirement_satisfier, owner: requirement, service_type: drip_wax, position: 2,
      allowance_distance_meters: 250_000)
    requirement
  end

  def ride(at, km, on: bike, **attrs)
    create(:strava_activity, bike: on, moved_at: at, distance_meters: km * 1000, **attrs)
  end

  def service(type, at)
    create(:maintenance_event, component: component, service_type: type, performed_at: at)
  end

  def history(requirement)
    get "/component_service_requirements/#{requirement.id}/history"
    expect(response).to have_http_status(:ok)
    JSON.parse(response.body)
  end

  # The main assertion: each dimension's current values and final point
  # equal what RequirementStatus (the row's wear bar) says.
  def expect_matches_status(requirement, body)
    status = Maintenance::RequirementStatus.for_component(requirement.component)
      .find { |result| result.component_service_requirement.id == requirement.id }
    expected = {
      "distance" => [ status.distance_used_meters, status.distance_remaining_meters ],
      "moving_time" => [ status.moving_time_used_seconds, status.moving_time_remaining_seconds ],
      "days" => [ status.days_used, status.days_remaining ],
    }.reject { |_, (used, _)| used.nil? }

    expect(body["dimensions"].keys).to match_array(expected.keys)
    expected.each do |dimension, (used, remaining)|
      series = body["dimensions"][dimension]
      expect(series["current"]).to include("used" => used, "remaining" => remaining)
      expect(series["points"].last["used"]).to eq(used)
    end
    expect(body["requirement"]["driving_dimension"]).to eq(status.driving_dimension.to_s)
  end

  describe "access" do
    it "404s for another user's requirement" do
      other = create(:component_service_requirement)

      get "/component_service_requirements/#{other.id}/history"

      expect(response).to have_http_status(:not_found)
    end

    it "404s for a disabled requirement" do
      install
      requirement = chain_lube(enabled: false)

      get "/component_service_requirements/#{requirement.id}/history"

      expect(response).to have_http_status(:not_found)
    end
  end

  it "a drip wax right after a hot wax is a marker, not a reset" do
    install
    requirement = chain_lube
    hot = service(hot_wax, Time.zone.local(2026, 1, 1, 9))
    ride(Time.zone.local(2026, 1, 10), 100)
    drip = service(drip_wax, Time.zone.local(2026, 1, 11)) # due 350 km < 500 km
    ride(Time.zone.local(2026, 1, 20), 50)

    body = history(requirement)

    expect_matches_status(requirement, body)
    events = body["events"].map { |e| [ e["event_id"], e["dimensions"]["distance"] ] }
    expect(events).to eq([
      [ hot.id, { "position" => 0, "reset" => true, "since_previous" => nil } ],
      [ drip.id, { "position" => 100_000, "reset" => false, "since_previous" => 100_000 } ],
    ])
    distance = body["dimensions"]["distance"]
    expect(distance["cycles"].map { |c| c["setting_event_id"] }).to eq([ nil, hot.id ])
    expect(distance["current"]).to eq("used" => 150_000, "allowance" => 500_000, "remaining" => 350_000)
    expect(distance["points"].map { |p| p["used"] }).to eq([ 0, 0, 0, 100_000, 150_000, 150_000 ])
  end

  it "a tie counts as a reset, and the line drops vertically" do
    install
    requirement = chain_lube
    service(hot_wax, Time.zone.local(2026, 1, 1, 9))
    ride(Time.zone.local(2026, 1, 10), 250)
    drip = service(drip_wax, Time.zone.local(2026, 1, 11)) # 250 + 250 = 500: ties the hot wax
    ride(Time.zone.local(2026, 1, 20), 40)

    body = history(requirement)

    expect_matches_status(requirement, body)
    distance = body["dimensions"]["distance"]
    expect(body["events"].last["dimensions"]["distance"]).to include("reset" => true, "since_previous" => 250_000)
    drop = distance["points"].select { |p| Time.zone.parse(p["at"]) == drip.performed_at }
    expect(drop.map { |p| p["used"] }).to eq([ 250_000, 0 ])
    expect(distance["cycles"].last).to include("setting_event_id" => drip.id, "start_position" => 250_000,
      "allowance" => 250_000, "end_at" => nil, "peak_used" => 40_000, "late" => false)
  end

  it "marks a cycle that ran past its allowance as late" do
    install
    requirement = chain_lube
    service(hot_wax, Time.zone.local(2026, 1, 1, 9))
    ride(Time.zone.local(2026, 1, 10), 600)
    service(hot_wax, Time.zone.local(2026, 1, 11))

    cycles = history(requirement)["dimensions"]["distance"]["cycles"]

    expect(cycles.map { |c| [ c["peak_used"], c["late"] ] }).to eq([ [ 0, false ], [ 600_000, true ], [ 0, false ] ])
  end

  it "adds no position while the component is off the bike" do
    other_bike = create(:bike, user: current_user, name: "Libre")
    install(to: Time.zone.local(2026, 2, 1))
    install(on: other_bike, from: Time.zone.local(2026, 3, 1))
    requirement = chain_lube
    ride(Time.zone.local(2026, 1, 10), 100)
    ride(Time.zone.local(2026, 2, 10), 70) # off the bike: doesn't count
    ride(Time.zone.local(2026, 3, 5), 30, on: other_bike)

    body = history(requirement)

    expect_matches_status(requirement, body)
    expect(body["installations"].map { |i| i["bike"]["name"] }).to eq(%w[ Soloist Libre ])
    expect(body["dimensions"]["distance"]["points"].map { |p| p["position"] }).to eq([ 0, 100_000, 130_000, 130_000 ])
  end

  it "counts only rides both the slot's ride_context and the requirement's ride_filter admit" do
    trainer_bike = create(:bike, user: current_user, name: "Trainer")
    install(to: Time.zone.local(2026, 2, 1))
    install(on: trainer_bike, from: Time.zone.local(2026, 2, 1), ride_context: "indoor_only")
    requirement = chain_lube(ride_filter: "outdoor")
    ride(Time.zone.local(2026, 1, 10), 100)                            # counts
    ride(Time.zone.local(2026, 1, 11), 20, trainer: true)              # filtered out: indoor
    ride(Time.zone.local(2026, 1, 12), 30, activity_type: "VirtualRide") # filtered out: indoor
    ride(Time.zone.local(2026, 2, 10), 40, on: trainer_bike)           # outdoor: the slot excludes it
    ride(Time.zone.local(2026, 2, 11), 50, on: trainer_bike, trainer: true) # indoor: the filter excludes it

    body = history(requirement)

    expect_matches_status(requirement, body)
    expect(body["dimensions"]["distance"]["current"]["used"]).to eq(100_000)
  end

  it "adds nothing for a ride with no moving time" do
    install
    requirement = create(:component_service_requirement, component: component, distance_interval_meters: nil,
      moving_time_seconds: 50 * 3600, service_type: hot_wax)
    ride(Time.zone.local(2026, 1, 10), 40, moving_time: 3600)
    ride(Time.zone.local(2026, 1, 11), 40, moving_time: nil)

    body = history(requirement)

    expect_matches_status(requirement, body)
    expect(body["dimensions"]["moving_time"]["points"].map { |p| p["position"] }).to eq([ 0, 3600, 3600, 3600 ])
  end

  it "a calendar-only requirement has days and no rides" do
    install
    requirement = create(:component_service_requirement, component: component, distance_interval_meters: nil,
      time_interval_days: 90, service_type: hot_wax)
    ride(Time.zone.local(2026, 1, 10), 40)
    event = service(hot_wax, Time.zone.local(2026, 3, 1, 9))
    service(hot_wax, Time.zone.local(2026, 3, 11, 9))

    body = history(requirement)

    expect_matches_status(requirement, body)
    days = body["dimensions"]["days"]
    expect(body["requirement"]["dimensions"]).to eq([ "days" ])
    expect(days["cycles"].first).to include("start_position" => "2026-01-01", "allowance" => 90, "peak_used" => 59)
    expect(days["cycles"].second).to include("setting_event_id" => event.id, "peak_used" => 10)
    expect(body["events"].map { |e| e["dimensions"]["days"]["since_previous"] }).to eq([ nil, 10 ])
  end

  it "with no satisfying event, rises from the baseline" do
    install
    requirement = chain_lube
    ride(Time.zone.local(2026, 1, 10), 120)

    body = history(requirement)

    expect_matches_status(requirement, body)
    expect(body["events"]).to eq([])
    expect(body["dimensions"]["distance"]["cycles"]).to contain_exactly(
      include("setting_event_id" => nil, "start_position" => 0, "allowance" => 500_000, "peak_used" => 120_000),
    )
  end

  it "a retired component still measures to now, with retired_on alongside" do
    install(to: Time.zone.local(2026, 2, 1))
    requirement = chain_lube
    component.update!(retired_on: Date.new(2026, 2, 1))
    ride(Time.zone.local(2026, 1, 10), 100)
    ride(Time.zone.local(2026, 3, 10), 100)

    body = history(requirement)

    expect_matches_status(requirement, body)
    expect(body["retired_on"]).to eq("2026-02-01")
    expect(body["dimensions"]["distance"]["current"]["used"]).to eq(100_000)
  end

  it "uses the category's warning threshold" do
    install
    requirement = chain_lube
    ComponentCategorySetting.find_or_create_by!(user: current_user, category: "chain")
      .update!(warning_threshold_percent: 20)

    expect(history(requirement)["requirement"]["warning_threshold_percent"]).to eq(20)
  end

  it "runs a constant number of queries as rides and events grow" do
    install
    requirement = chain_lube

    count_queries = lambda do
      count = 0
      callback = ->(*, payload) { count += 1 unless payload[:name].in?(%w[ SCHEMA TRANSACTION ]) || payload[:cached] }
      ActiveSupport::Notifications.subscribed(callback, "sql.active_record") { history(requirement) }
      count
    end

    2.times { |i| service(i.even? ? hot_wax : drip_wax, Time.zone.local(2026, 1, 2 + i)) }
    3.times { |i| ride(Time.zone.local(2026, 1, 10 + i), 10) }
    small = count_queries.call

    10.times { |i| service(i.even? ? hot_wax : drip_wax, Time.zone.local(2026, 2, 1 + i)) }
    30.times { |i| ride(Time.zone.local(2026, 3, 1 + i), 10) }
    large = count_queries.call

    expect(large).to eq(small)
  end
end
