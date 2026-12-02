require "rails_helper"

RSpec.describe "GET /activity/chart", type: :request do
  let!(:current_user) { create(:user) }
  let(:bike) { create(:bike, user: current_user, name: "Soloist") }
  let(:gravel) { create(:bike, user: current_user, name: "Gravel") }

  before do
    sign_in(current_user)
    travel_to Time.utc(2026, 12, 2, 18, 0)
  end

  def ride(on: bike, at:, distance: 10_000, moving_time: 1_800, elevation: 100.5, **attrs)
    create(:strava_activity, user: current_user, bike: on, moved_at: at, distance_meters: distance,
      moving_time: moving_time, total_elevation_gain: elevation, **attrs)
  end

  def chart(params = {})
    get "/activity/chart", params: params
    expect(response).to have_http_status(:ok)
    JSON.parse(response.body)
  end

  def feed_totals(params)
    get "/activity", params: params
    JSON.parse(response.body).dig("meta", "ride_totals")
  end

  # The main assertion: the chart's totals are the summary tiles'.
  def expect_tile_totals(chart_params, feed_params = chart_params)
    totals = chart(chart_params)["totals"]
    tiles = feed_totals(feed_params)
    expect(totals["ride_count"]).to eq(tiles["count"])
    expect(totals["distance_meters"]).to eq(tiles["distance_meters"])
    expect(totals["moving_time_seconds"]).to eq(tiles["moving_time"])
    expect(totals["elevation_gain_meters"]).to be_within(0.05).of(tiles["total_elevation_gain"].to_f)
    totals
  end

  def series_values(body, key)
    body["buckets"].map { |b| b["values"].dig(key, "distance_meters") || 0 }
  end

  it "only sees the current user's rides" do
    ride(at: Time.utc(2026, 11, 20, 12))
    other_bike = create(:bike)
    create(:strava_activity, user: other_bike.user, bike: other_bike, moved_at: Time.utc(2026, 11, 20, 12))

    body = chart(from: "2026-11-01", to: "2026-11-30")
    expect(body["totals"]["ride_count"]).to eq(1)
    expect(body["series"].map { |s| s["bike_id"] }).to eq([ bike.id ])

    expect(chart(from: "2026-11-01", to: "2026-11-30", bike_id: other_bike.id)["totals"]["ride_count"]).to eq(0)
  end

  describe "totals equal the feed's meta.ride_totals" do
    let(:component) { create(:component, user: current_user) }

    before do
      create(:component_assignment, component: component, bike: bike, started_at: Time.utc(2026, 9, 1), ride_context: "indoor_only")
      ride(at: Time.utc(2026, 8, 15, 12), name: "Old loop")
      ride(at: Time.utc(2026, 10, 3, 9), name: "Zwift race", trainer: true, distance: 30_000, elevation: 0)
      ride(at: Time.utc(2026, 10, 4, 9), name: "Sunday loop", distance: 62_500, elevation: 812.3)
      ride(on: gravel, at: Time.utc(2026, 11, 1, 9), name: "Gravel loop", distance: 48_000)
      ride(on: nil, at: Time.utc(2026, 11, 20, 9), name: "Unknown bike", distance: 5_000)
    end

    [
      {},
      { from: "2026-09-01", to: "2026-11-30" },
      { from: "2026-10-01" },
      { from: "2026-08-01", to: "2026-12-02", bike_id: :bike },
      { from: "2026-08-01", to: "2026-12-02", q: "loop" },
      { from: "2026-08-01", to: "2026-12-02", component_id: :component },
    ].each do |filters|
      it "with #{filters.inspect}" do
        params = filters.transform_values { |v| v.is_a?(Symbol) ? send(v).id : v }.merge(tz: "UTC")
        if params[:from]
          expect_tile_totals(params)
        else
          # All time: the chart covers its resolved range; the tiles that same range.
          resolved = chart(params)
          expect_tile_totals(params, params.merge(from: resolved["from"], to: resolved["to"]))
        end
      end
    end

    it "counts only rides a component's indoor-only slot counted" do
      totals = expect_tile_totals(from: "2026-08-01", to: "2026-12-02", component_id: component.id)
      expect(totals["ride_count"]).to eq(1)
      expect(totals["distance_meters"]).to eq(30_000)
    end

    it "matches the name search" do
      totals = expect_tile_totals(from: "2026-08-01", to: "2026-12-02", q: "zwift")
      expect(totals["ride_count"]).to eq(1)
    end
  end

  describe "range and auto bucket" do
    it "picks days up to 31 days, then weeks" do
      expect(chart(from: "2026-11-01", to: "2026-12-01")).to include("bucket" => "day", "auto_bucket" => "day")
      expect(chart(from: "2026-11-01", to: "2026-12-02")).to include("bucket" => "week", "auto_bucket" => "week")
    end

    it "picks weeks up to 26 weeks, then months" do
      expect(chart(from: "2026-06-01", to: "2026-11-29")["bucket"]).to eq("week") # 182 days
      expect(chart(from: "2026-06-01", to: "2026-11-30")["bucket"]).to eq("month") # 183 days
    end

    it "keeps auto_bucket when another bucket is asked for" do
      body = chart(from: "2026-11-01", to: "2026-11-30", bucket: "week")
      expect(body).to include("bucket" => "week", "auto_bucket" => "day")
    end

    it "covers the last 12 calendar months with no date filter" do
      body = chart(tz: "UTC")
      expect(body).to include("from" => "2026-01-01", "to" => "2026-12-02", "range_source" => "all_time", "bucket" => "month")
      expect(body["buckets"].size).to eq(12)
      expect(body["buckets"].last).to include("start" => "2026-12-01", "end" => "2027-01-01", "partial" => true)
    end

    it "runs an open-ended from to today" do
      body = chart(from: "2026-11-20", tz: "UTC")
      expect(body).to include("from" => "2026-11-20", "to" => "2026-12-02", "range_source" => "open_from", "bucket" => "day")
      expect(body["buckets"].size).to eq(13)
    end

    it "takes the 12 months ending with an open-ended to's month" do
      body = chart(to: "2026-06-15")
      expect(body).to include("from" => "2025-07-01", "to" => "2026-06-15", "range_source" => "open_to", "bucket" => "month")
      expect(body["buckets"].first["start"]).to eq("2025-07-01")
      expect(body["buckets"].last).to include("start" => "2026-06-01", "partial" => true)
    end
  end

  describe "buckets" do
    it "zero-fills every bucket and flags partial first and last weeks" do
      ride(at: Time.utc(2026, 11, 10, 12))
      body = chart(from: "2026-11-04", to: "2026-11-25", bucket: "week", tz: "UTC")

      expect(body["buckets"].map { |b| [ b["start"], b["end"], b["partial"] ] }).to eq([
        [ "2026-11-02", "2026-11-09", true ],
        [ "2026-11-09", "2026-11-16", false ],
        [ "2026-11-16", "2026-11-23", false ],
        [ "2026-11-23", "2026-11-30", true ],
      ])
      expect(body["buckets"].map { |b| b["values"].keys }).to eq([ [], [ "bike:#{bike.id}" ], [], [] ])
    end

    it "groups by local week and day in tz" do
      # Sunday Nov 8, 23:30 in New York (UTC-5) is Monday 04:30 UTC.
      ride(at: Time.utc(2026, 11, 9, 4, 30))

      weeks = chart(from: "2026-11-02", to: "2026-11-15", bucket: "week", tz: "America/New_York")
      expect(series_values(weeks, "bike:#{bike.id}")).to eq([ 10_000, 0 ])

      days = chart(from: "2026-11-02", to: "2026-11-15", tz: "America/New_York")
      sunday = days["buckets"].find { |b| b["start"] == "2026-11-08" }
      expect(sunday["values"]["bike:#{bike.id}"]["ride_count"]).to eq(1)
    end
  end

  describe "series" do
    it "orders bikes by distance, flags retired ones, and puts No bike last" do
      bike.update!(retired_on: Date.new(2026, 11, 30))
      ride(at: Time.utc(2026, 11, 3, 12), distance: 20_000)
      ride(on: gravel, at: Time.utc(2026, 11, 4, 12), distance: 50_000)
      ride(on: nil, at: Time.utc(2026, 11, 5, 12), distance: 90_000)

      series = chart(from: "2026-11-01", to: "2026-11-30")["series"]
      expect(series).to eq([
        { "key" => "bike:#{gravel.id}", "label" => "Gravel", "bike_id" => gravel.id, "retired" => false },
        { "key" => "bike:#{bike.id}", "label" => "Soloist", "bike_id" => bike.id, "retired" => true },
        { "key" => "no_bike", "label" => "No bike", "bike_id" => nil, "retired" => false },
      ])
    end

    it "folds all but the top 5 into Other bikes past 6 bikes" do
      bikes = (1..7).map { |n| create(:bike, user: current_user, name: "B#{n}") }
      bikes.each_with_index { |b, i| ride(on: b, at: Time.utc(2026, 11, 3, 12), distance: (i + 1) * 1_000) }

      body = chart(from: "2026-11-01", to: "2026-11-30", bucket: "month")
      expect(body["series"].map { |s| s["label"] }).to eq([ "B7", "B6", "B5", "B4", "B3", "Other bikes (2)" ])
      expect(body["buckets"].first["values"]["other_bikes"]).to include("distance_meters" => 3_000, "ride_count" => 2)
    end

    it "splits indoor and outdoor with the shared indoor definition" do
      ride(at: Time.utc(2026, 11, 3, 12), distance: 40_000)
      ride(at: Time.utc(2026, 11, 4, 12), distance: 25_000, trainer: true)
      ride(at: Time.utc(2026, 11, 5, 12), distance: 15_000, activity_type: "VirtualRide")
      ride(at: Time.utc(2026, 11, 6, 12), distance: 5_000, activity_type: nil)

      body = chart(from: "2026-11-01", to: "2026-11-30", bucket: "month", split: "indoor")
      expect(body["series"].map { |s| s["key"] }).to eq(%w[outdoor indoor])
      values = body["buckets"].first["values"]
      expect(values["indoor"]["distance_meters"]).to eq(current_user.strava_activities.indoor.sum(:distance_meters))
      # #indoor?, not the .outdoor scope: Rails' where.not drops a NULL
      # activity_type, which the shared SQL (and #indoor?) count as outdoor.
      outdoor = current_user.strava_activities.reject(&:indoor?).sum(&:distance_meters)
      expect(values["outdoor"]["distance_meters"]).to eq(outdoor)
      expect(values).to match(
        "indoor" => hash_including("distance_meters" => 40_000, "ride_count" => 2),
        "outdoor" => hash_including("distance_meters" => 45_000, "ride_count" => 2),
      )
    end
  end

  describe "errors" do
    it "refuses more than 400 buckets" do
      get "/activity/chart", params: { from: "2025-01-01", to: "2026-12-02", bucket: "day" }
      expect(response).to have_http_status(:unprocessable_content)
      expect(JSON.parse(response.body)["base"].first).to include("max 400")
    end

    it "refuses an unknown bucket or split, a bad date and from after to" do
      [
        { bucket: "year" }, { split: "sport" }, { from: "nope" }, { from: "2026-11-10", to: "2026-11-01" },
      ].each do |params|
        get "/activity/chart", params: params
        expect(response).to have_http_status(:unprocessable_content), params.inspect
      end
    end
  end

  it "runs the same number of queries however many rides, bikes and buckets" do
    def count_queries
      count = 0
      counter = ->(*, payload) { count += 1 unless payload[:name] == "SCHEMA" || payload[:sql].start_with?("BEGIN", "COMMIT") }
      ActiveSupport::Notifications.subscribed(counter, "sql.active_record") { yield }
      count
    end

    ride(at: Time.utc(2026, 11, 3, 12))
    small = count_queries { chart(from: "2026-11-01", to: "2026-11-07") }

    (1..8).each do |n|
      extra = create(:bike, user: current_user)
      ride(on: extra, at: Time.utc(2026, 11, n, 12))
      ride(on: extra, at: Time.utc(2026, 3, n, 12))
    end
    ride(on: nil, at: Time.utc(2026, 6, 1, 12))
    large = count_queries { chart(from: "2025-12-01", to: "2026-11-30", bucket: "day") }

    expect(large).to eq(small)
  end
end
