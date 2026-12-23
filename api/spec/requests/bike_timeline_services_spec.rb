require "rails_helper"

RSpec.describe "GET /bikes/:id/timeline_services", type: :request do
  let!(:current_user) { create(:user) }
  let(:bike) { create(:bike, user: current_user) }
  let(:other_bike) { create(:bike, user: current_user) }
  let(:wax) { create(:service_type, user: current_user, name: "Hot wax") }

  before { sign_in(current_user) }

  def chain(label)
    create(:component, user: current_user, label: label, category: "chain")
  end

  def install(component, on:, from:, to: nil)
    create(:component_assignment, component: component, bike: on, started_at: from, ended_at: to)
  end

  def service(component, at)
    create(:maintenance_event, component: component, service_type: wax, performed_at: at)
  end

  def timeline(of = bike)
    get "/bikes/#{of.id}/timeline_services"
    expect(response).to have_http_status(:ok)
    JSON.parse(response.body)
  end

  let(:t) { ->(month, day, hour = 12) { Time.zone.local(2026, month, day, hour) } }

  it "returns each service with its installation and the service type's name" do
    s1 = chain("Chain S1")
    installation = install(s1, on: bike, from: t[1, 1])
    event = service(s1, t[2, 1])

    expect(timeline).to eq([
      {
        "id" => event.id, "component_id" => s1.id, "component_assignment_id" => installation.id,
        "performed_at" => event.performed_at.iso8601(3), "service_type_name" => "Hot wax",
      },
    ])
  end

  it "is half-open at a swap: a service at the swap instant belongs to the new installation" do
    s1 = chain("Chain S1")
    s2 = chain("Chain S2")
    swap = t[3, 1, 8]
    install(s1, on: bike, from: t[1, 1], to: swap)
    second = install(s2, on: bike, from: swap)
    install(s1, on: other_bike, from: swap) # S1 goes to the other bike

    on_s2 = service(s2, swap)
    service(s1, swap) # S1 is on the other bike from this instant

    rows = timeline
    expect(rows.map { |r| r["id"] }).to eq([ on_s2.id ])
    expect(rows.first["component_assignment_id"]).to eq(second.id)
  end

  it "leaves out a service done while the part was off the bike" do
    s1 = chain("Chain S1")
    install(s1, on: bike, from: t[1, 1], to: t[2, 1])
    install(s1, on: bike, from: t[4, 1])
    service(s1, t[3, 1]) # off the bike, being waxed

    expect(timeline).to eq([])
  end

  it "puts each service of a component installed on this bike twice on the right installation" do
    s1 = chain("Chain S1")
    first = install(s1, on: bike, from: t[1, 1], to: t[2, 1])
    again = install(s1, on: bike, from: t[4, 1])
    early = service(s1, t[1, 15])
    late = service(s1, t[5, 1])

    expect(timeline.map { |r| [ r["id"], r["component_assignment_id"] ] }).to eq([ [ early.id, first.id ], [ late.id, again.id ] ])
  end

  it "gives each bike only the services from its own stints with a component" do
    s1 = chain("Chain S1")
    install(s1, on: bike, from: t[1, 1], to: t[2, 1])
    install(s1, on: other_bike, from: t[2, 1])
    here = service(s1, t[1, 15])
    there = service(s1, t[3, 1])

    expect(timeline(bike).map { |r| r["id"] }).to eq([ here.id ])
    expect(timeline(other_bike).map { |r| r["id"] }).to eq([ there.id ])
  end

  it "404s for another user's bike" do
    stranger_bike = create(:bike)

    get "/bikes/#{stranger_bike.id}/timeline_services"

    expect(response).to have_http_status(:not_found)
  end

  it "runs the same number of queries however many services and installations there are" do
    count_queries = lambda do
      count = 0
      counter = ->(*, payload) { count += 1 unless payload[:name] == "SCHEMA" || payload[:sql].start_with?("BEGIN", "COMMIT") }
      ActiveSupport::Notifications.subscribed(counter, "sql.active_record") { timeline }
      count
    end

    s1 = chain("Chain S1")
    install(s1, on: bike, from: t[1, 1], to: t[1, 10])
    service(s1, t[1, 5])
    small = count_queries.call

    (2..9).each do |n|
      part = chain("Chain #{n}")
      install(part, on: bike, from: t[n, 1], to: t[n, 20])
      3.times { |i| service(part, t[n, 2 + i]) }
    end
    large = count_queries.call

    expect(large).to eq(small)
  end
end
