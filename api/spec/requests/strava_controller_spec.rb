require "rails_helper"

RSpec.describe "Strava", type: :request do
  let!(:current_user) { create(:user) }
  before { sign_in(current_user) }

  describe "GET /strava/status" do
    it "reports disconnected when there is no credential" do
      get "/strava/status"

      expect(response).to have_http_status(:ok)
      expect(JSON.parse(response.body)).to eq(
        "connected" => false, "athlete_id" => nil, "athlete_name" => nil, "last_synced_at" => nil,
        "last_full_sync_at" => nil, "full_sync_available_at" => nil,
        "full_sync_request_estimate" => nil, "max_bulk_resync" => 25,
        "last_sync_failed_at" => nil, "last_sync_error" => nil,
        "last_sync_failed_kind" => nil, "last_sync_retry_at" => nil,
        "sync_in_progress" => false, "attention_count" => 0, "unmapped_gear_count" => 0,
        "attention_with_gear_count" => 0, "attention_no_gear_count" => 0, "rides_total" => 0,
      )
    end

    it "counts the rides needing attention for the nav badge: only unattributed, unignored ones of mine, 0 when disconnected" do
      create(:strava_activity, user: current_user, bike: nil, gear_id: nil)
      create(:strava_activity, user: current_user, bike: nil, gear_id: "b1")
      create(:strava_activity, user: current_user, bike: nil, ignored_at: Time.current)
      create(:strava_activity, user: current_user, bike: create(:bike, user: current_user))
      other = create(:user)
      create(:strava_activity, user: other, bike: nil)

      get "/strava/status"
      expect(JSON.parse(response.body)["attention_count"]).to eq(0)

      create(:strava_credential, user: current_user)
      get "/strava/status"
      expect(JSON.parse(response.body)["attention_count"]).to eq(2)
    end

    it "counts my gear needing a decision: unmapped and not ignored, 0 when disconnected" do
      create(:strava_gear, user: current_user, strava_gear_id: "b1")
      create(:strava_gear, user: current_user, strava_gear_id: "b2")
      create(:bike, user: current_user, strava_gear_id: "b2")
      create(:strava_gear, user: current_user, strava_gear_id: "b3", ignored_at: Time.current)
      create(:strava_gear, user: create(:user), strava_gear_id: "b4")

      get "/strava/status"
      expect(JSON.parse(response.body)["unmapped_gear_count"]).to eq(0)

      create(:strava_credential, user: current_user)
      get "/strava/status"
      expect(JSON.parse(response.body)["unmapped_gear_count"]).to eq(1)
    end

    it "splits the rides needing attention by gear, counts every synced ride, and is 0 when disconnected" do
      create(:strava_activity, user: current_user, bike: nil, gear_id: nil)
      create(:strava_activity, user: current_user, bike: nil, gear_id: "")
      create(:strava_activity, user: current_user, bike: nil, gear_id: "b1")
      create(:strava_activity, user: current_user, bike: nil, gear_id: nil, ignored_at: Time.current)
      create(:strava_activity, user: current_user, bike: create(:bike, user: current_user))
      create(:strava_activity, user: create(:user), bike: nil, gear_id: nil)

      get "/strava/status"
      body = JSON.parse(response.body)
      expect(body.values_at("attention_with_gear_count", "attention_no_gear_count", "rides_total")).to eq([ 0, 0, 0 ])

      create(:strava_credential, user: current_user, athlete_name: "Jamie Rivera")
      get "/strava/status"
      body = JSON.parse(response.body)
      expect(body.values_at("attention_with_gear_count", "attention_no_gear_count", "rides_total")).to eq([ 1, 2, 5 ])
      expect(body["attention_with_gear_count"] + body["attention_no_gear_count"]).to eq(body["attention_count"])
      expect(body["athlete_name"]).to eq("Jamie Rivera")
    end

    it "reports connected with the athlete_id when a credential exists" do
      create(:strava_credential, user: current_user, athlete_id: 555)

      get "/strava/status"

      body = JSON.parse(response.body)
      expect(body["connected"]).to be true
      expect(body["athlete_id"]).to eq(555)
    end

    it "reports last_synced_at when the credential has one" do
      create(:strava_credential, user: current_user, last_synced_at: Time.zone.local(2026, 11, 4, 9, 0))

      get "/strava/status"

      expect(JSON.parse(response.body)["last_synced_at"]).to eq("2026-11-04T09:00:00.000Z")
    end

    it "reports last_synced_at as nil when the credential has never synced" do
      create(:strava_credential, user: current_user, last_synced_at: nil)

      get "/strava/status"

      expect(JSON.parse(response.body)["last_synced_at"]).to be_nil
    end

    it "reports last_full_sync_at and full_sync_available_at" do
      create(:strava_credential, user: current_user, last_full_sync_at: 5.minutes.ago)

      get "/strava/status"

      body = JSON.parse(response.body)
      expect(Time.zone.parse(body["last_full_sync_at"])).to be_within(1.second).of(5.minutes.ago)
      expect(body["full_sync_available_at"]).to be_present
    end

    it "reports full_sync_available_at as nil when a full refresh can run right now" do
      create(:strava_credential, user: current_user, last_full_sync_at: 1.hour.ago)

      get "/strava/status"

      expect(JSON.parse(response.body)["full_sync_available_at"]).to be_nil
    end

    it "reports the sync failure fields when the last run failed" do
      create(:strava_credential, user: current_user,
        last_sync_failed_at: Time.zone.local(2026, 11, 10, 9, 0),
        last_sync_error: "rate_limited", last_sync_failed_kind: "full",
        last_sync_retry_at: Time.zone.local(2026, 11, 10, 9, 15))

      get "/strava/status"

      body = JSON.parse(response.body)
      expect(Time.zone.parse(body["last_sync_failed_at"])).to be_within(1.second).of(Time.zone.local(2026, 11, 10, 9, 0))
      expect(body["last_sync_error"]).to eq("rate_limited")
      expect(body["last_sync_failed_kind"]).to eq("full")
      expect(Time.zone.parse(body["last_sync_retry_at"])).to be_within(1.second).of(Time.zone.local(2026, 11, 10, 9, 15))
    end
  end

  describe "POST /strava/sync" do
    it "enqueues a sync job with the full gear refresh for \"Sync now\"" do
      expect { post "/strava/sync" }.to have_enqueued_job(StravaSyncJob).with(current_user.id, full_gear: true)
      expect(response).to have_http_status(:accepted)
    end

    describe "with auto: true" do
      def auto_sync
        post "/strava/sync", params: { auto: true }, as: :json
        JSON.parse(response.body)
      end

      def expect_skipped(reason)
        expect { expect(auto_sync).to eq("started" => false, "reason" => reason) }.not_to have_enqueued_job(StravaSyncJob)
        expect(response).to have_http_status(:ok)
      end

      it "starts an incremental sync without the full gear refresh and stamps sync_started_at" do
        credential = create(:strava_credential, user: current_user, last_synced_at: 31.minutes.ago)

        expect { expect(auto_sync).to eq("started" => true) }
          .to have_enqueued_job(StravaSyncJob).with(current_user.id, full_gear: false)
        expect(response).to have_http_status(:accepted)
        expect(credential.reload.sync_started_at).to be_within(5.seconds).of(Time.current)
      end

      it "starts when Strava has never been synced" do
        create(:strava_credential, user: current_user, last_synced_at: nil)

        expect { auto_sync }.to have_enqueued_job(StravaSyncJob).with(current_user.id, full_gear: false)
      end

      it "starts once an old failure is past the window" do
        create(:strava_credential, user: current_user, last_synced_at: 2.hours.ago,
          last_sync_failed_at: 31.minutes.ago, last_sync_error: "strava_unavailable")

        expect { auto_sync }.to have_enqueued_job(StravaSyncJob)
      end

      it "skips when Strava isn't connected" do
        expect_skipped("not_connected")
      end

      it "skips when the last sync is recent" do
        create(:strava_credential, user: current_user, last_synced_at: 10.minutes.ago)

        expect_skipped("recent")
      end

      it "skips while a sync (incremental or full) is in progress" do
        credential = create(:strava_credential, user: current_user, sync_started_at: 1.minute.ago)
        expect_skipped("in_progress")

        credential.update!(sync_started_at: nil, full_sync_started_at: 1.minute.ago)
        expect_skipped("in_progress")
      end

      it "skips after a recent failure, or before a rate limit's retry time" do
        credential = create(:strava_credential, user: current_user, last_synced_at: 2.hours.ago,
          last_sync_failed_at: 5.minutes.ago, last_sync_error: "strava_unavailable")
        expect_skipped("failed_recently")

        credential.update!(last_sync_failed_at: 2.hours.ago, last_sync_error: "rate_limited",
          last_sync_retry_at: 10.minutes.from_now)
        expect_skipped("failed_recently")
      end

      it "skips when the last failure needs Strava reconnecting, however old" do
        create(:strava_credential, user: current_user, last_synced_at: 2.days.ago,
          last_sync_failed_at: 1.day.ago, last_sync_error: "auth_failed")

        expect_skipped("auth_failed")
      end

      it "starts only one sync when asked twice in a row" do
        create(:strava_credential, user: current_user, last_synced_at: 2.hours.ago)

        expect do
          expect(auto_sync).to eq("started" => true)
          expect(auto_sync).to eq("started" => false, "reason" => "in_progress")
        end.to have_enqueued_job(StravaSyncJob).exactly(:once)
      end
    end

    describe "with full: true" do
      it "enqueues a full-refresh job and sets full_sync_started_at" do
        credential = create(:strava_credential, user: current_user)

        expect { post "/strava/sync", params: { full: true } }
          .to have_enqueued_job(StravaSyncJob).with(current_user.id, full_resync: true)
        expect(response).to have_http_status(:accepted)
        expect(credential.reload.full_sync_started_at).to be_present
      end

      it "responds 429 with retry_at during the cooldown, without enqueueing anything" do
        create(:strava_credential, user: current_user, last_full_sync_at: 5.minutes.ago)

        expect { post "/strava/sync", params: { full: true } }.not_to have_enqueued_job(StravaSyncJob)
        expect(response).to have_http_status(:too_many_requests)
        expect(JSON.parse(response.body)["retry_at"]).to be_present
      end

      it "responds 429 while a full refresh appears to still be running" do
        create(:strava_credential, user: current_user, full_sync_started_at: 1.minute.ago)

        expect { post "/strava/sync", params: { full: true } }.not_to have_enqueued_job(StravaSyncJob)
        expect(response).to have_http_status(:too_many_requests)
      end

      it "is available again once the cooldown has passed" do
        create(:strava_credential, user: current_user, last_full_sync_at: 20.minutes.ago)

        post "/strava/sync", params: { full: true }

        expect(response).to have_http_status(:accepted)
      end

      it "enqueues without a cooldown check when there is no credential" do
        expect { post "/strava/sync", params: { full: true } }
          .to have_enqueued_job(StravaSyncJob).with(current_user.id, full_resync: true)
        expect(response).to have_http_status(:accepted)
      end
    end
  end

  describe "sync_in_progress" do
    let!(:credential) { create(:strava_credential, user: current_user, expires_at: 1.hour.from_now) }
    let(:client) { instance_double(Strava::Client) }

    def sync_in_progress
      get "/strava/status"
      JSON.parse(response.body).fetch("sync_in_progress")
    end

    before do
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_athlete).and_return({})
      allow(client).to receive(:fetch_gear).and_return({})
    end

    it "is false when nothing is running" do
      expect(sync_in_progress).to be(false)
    end

    it "is true after an incremental POST /strava/sync, and false once the job has run" do
      allow(client).to receive(:fetch_activities).and_return([])

      post "/strava/sync"
      expect(credential.reload.sync_started_at).to be_present
      expect(sync_in_progress).to be(true)

      perform_enqueued_jobs
      expect(sync_in_progress).to be(false)
    end

    it "is true after a full POST /strava/sync, and false once the job has run" do
      allow(client).to receive(:fetch_activities).and_return([])

      post "/strava/sync", params: { full: true }
      expect(sync_in_progress).to be(true)

      perform_enqueued_jobs
      expect(sync_in_progress).to be(false)
    end

    it "is false after the job raises, for both kinds" do
      allow(client).to receive(:fetch_activities).and_raise(Strava::Client::Error, "boom")

      post "/strava/sync"
      expect { perform_enqueued_jobs }.to raise_error(Strava::Client::Error)
      expect(sync_in_progress).to be(false)

      post "/strava/sync", params: { full: true }
      expect { perform_enqueued_jobs }.to raise_error(Strava::Client::Error)
      expect(sync_in_progress).to be(false)
    end

    it "reads a sync_started_at older than RUNNING_TIMEOUT as not running (a killed worker never cleared it)" do
      credential.update!(sync_started_at: (StravaCredential::RUNNING_TIMEOUT + 1.minute).ago)

      expect(sync_in_progress).to be(false)
    end

    it "reads a recent full_sync_started_at as running" do
      credential.update!(full_sync_started_at: 1.minute.ago)

      expect(sync_in_progress).to be(true)
    end
  end

  describe "GET /strava/unmapped_gear" do
    it "lists cached gear with no mapped bike, scoped to the current user, with enriched details" do
      bike = create(:bike, user: current_user, strava_gear_id: "g2")
      create(:strava_gear, user: current_user, strava_gear_id: "g1",
        name: "Gravel Bike", brand_name: "Specialized", model: "Diverge", retired: true,
        distance_meters: 1000)
      create(:strava_gear, user: current_user, strava_gear_id: "g2") # already mapped to a bike
      create(:strava_gear, strava_gear_id: "g3") # another user's gear

      get "/strava/unmapped_gear"

      expect(JSON.parse(response.body)).to eq(
        [{ "gear_id" => "g1", "name" => "Gravel Bike", "brand_name" => "Specialized",
           "model_name" => "Diverge", "retired" => true, "activity_count" => 0,
           "distance_meters" => 1000, "last_activity_on" => nil, "resurfaced" => false }],
      )
    end

    it "sorts retired gear to the bottom, and ascending by activity count within each group" do
      bike_for_count = create(:bike, user: current_user)
      create(:strava_gear, user: current_user, strava_gear_id: "active-many", retired: false)
      create(:strava_gear, user: current_user, strava_gear_id: "active-zero", retired: false)
      create(:strava_gear, user: current_user, strava_gear_id: "retired-zero", retired: true)
      create(:strava_gear, user: current_user, strava_gear_id: "retired-many", retired: true)
      create_list(:strava_activity, 3, user: current_user, bike: bike_for_count, gear_id: "active-many")
      create_list(:strava_activity, 2, user: current_user, bike: bike_for_count, gear_id: "retired-many")

      get "/strava/unmapped_gear"

      gear_ids = JSON.parse(response.body).map { |g| g["gear_id"] }
      expect(gear_ids).to eq(%w[active-zero active-many retired-zero retired-many])
    end

    it "excludes ignored gear, and includes last_activity_on" do
      bike = create(:bike, user: current_user)
      create(:strava_gear, user: current_user, strava_gear_id: "ignored", ignored_at: Time.current)
      create(:strava_gear, user: current_user, strava_gear_id: "active")
      create(:strava_activity, user: current_user, bike: bike, gear_id: "active", moved_at: Time.zone.local(2026, 10, 1))
      create(:strava_activity, user: current_user, bike: bike, gear_id: "active", moved_at: Time.zone.local(2026, 10, 15))

      get "/strava/unmapped_gear"

      body = JSON.parse(response.body)
      expect(body.map { |g| g["gear_id"] }).to eq(["active"])
      expect(body.first["last_activity_on"]).to eq("2026-10-15")
    end

    it "includes a resurfaced ignored gear, flagged" do
      bike = create(:bike, user: current_user)
      create(:strava_gear, user: current_user, strava_gear_id: "g1", ignored_at: 10.days.ago)
      create(:strava_activity, user: current_user, bike: bike, gear_id: "g1", moved_at: 1.day.ago)

      get "/strava/unmapped_gear"

      body = JSON.parse(response.body)
      expect(body.map { |g| g["gear_id"] }).to eq(["g1"])
      expect(body.first["resurfaced"]).to be true
    end
  end

  describe "GET /strava/ignored_gear" do
    it "lists ignored, non-resurfaced gear with the same row shape as unmapped, plus ignored_at" do
      create(:strava_gear, user: current_user, strava_gear_id: "g1",
        name: "Old Bike", brand_name: "Trek", model: "Domane", retired: true,
        distance_meters: 5_000, ignored_at: Time.zone.local(2026, 11, 1, 9, 0))

      get "/strava/ignored_gear"

      expect(JSON.parse(response.body)).to eq(
        [{ "gear_id" => "g1", "name" => "Old Bike", "brand_name" => "Trek", "model_name" => "Domane",
           "retired" => true, "activity_count" => 0, "distance_meters" => 5_000,
           "last_activity_on" => nil, "ignored_at" => "2026-11-01T09:00:00.000Z" }],
      )
    end

    it "excludes a resurfaced gear (it belongs in unmapped instead)" do
      bike = create(:bike, user: current_user)
      create(:strava_gear, user: current_user, strava_gear_id: "g1", ignored_at: 10.days.ago)
      create(:strava_activity, user: current_user, bike: bike, gear_id: "g1", moved_at: 1.day.ago)

      get "/strava/ignored_gear"

      expect(JSON.parse(response.body)).to eq([])
    end

    it "sorts by ignored_at descending (most recently ignored first)" do
      create(:strava_gear, user: current_user, strava_gear_id: "older", ignored_at: 10.days.ago)
      create(:strava_gear, user: current_user, strava_gear_id: "newer", ignored_at: 1.day.ago)

      get "/strava/ignored_gear"

      expect(JSON.parse(response.body).map { |g| g["gear_id"] }).to eq(%w[newer older])
    end

    it "is scoped to the current user" do
      create(:strava_gear, ignored_at: Time.current) # another user's

      get "/strava/ignored_gear"

      expect(JSON.parse(response.body)).to eq([])
    end
  end

  describe "POST /strava/ignore_gear" do
    it "sets ignored_at on the current user's gear" do
      create(:strava_gear, user: current_user, strava_gear_id: "g1")

      post "/strava/ignore_gear", params: { gear_id: "g1" }

      expect(response).to have_http_status(:no_content)
      expect(StravaGear.find_by(user: current_user, strava_gear_id: "g1").ignored_at).to be_present
    end

    it "rejects ignoring gear that's already mapped to a bike" do
      create(:bike, user: current_user, strava_gear_id: "g1")
      gear = create(:strava_gear, user: current_user, strava_gear_id: "g1")

      post "/strava/ignore_gear", params: { gear_id: "g1" }

      expect(response).to have_http_status(:unprocessable_content)
      expect(gear.reload.ignored_at).to be_nil
    end

    it "404s for another user's gear id" do
      create(:strava_gear, strava_gear_id: "g1") # another user's

      post "/strava/ignore_gear", params: { gear_id: "g1" }

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "POST /strava/unignore_gear" do
    it "clears ignored_at on the current user's gear" do
      gear = create(:strava_gear, user: current_user, strava_gear_id: "g1", ignored_at: Time.current)

      post "/strava/unignore_gear", params: { gear_id: "g1" }

      expect(response).to have_http_status(:no_content)
      expect(gear.reload.ignored_at).to be_nil
    end

    it "404s for another user's gear id" do
      create(:strava_gear, strava_gear_id: "g1", ignored_at: Time.current) # another user's

      post "/strava/unignore_gear", params: { gear_id: "g1" }

      expect(response).to have_http_status(:not_found)
    end
  end

  describe "GET /strava/mapped_gear" do
    it "lists the current user's bikes that have a strava_gear_id, enriched from the cache" do
      bike = create(:bike, user: current_user, name: "Soloist", strava_gear_id: "g1")
      create(:strava_gear, user: current_user, strava_gear_id: "g1",
        name: "Juan solo", brand_name: "C", model: "S", retired: false, distance_meters: 999_999)
      create(:strava_activity, user: current_user, bike: bike, distance_meters: 1_000)
      create(:strava_activity, user: current_user, bike: bike, distance_meters: 2_000)
      create(:bike, user: current_user, strava_gear_id: nil) # unmapped, excluded

      get "/strava/mapped_gear"

      expect(JSON.parse(response.body)).to eq(
        [{ "bike_id" => bike.id, "bike_name" => "Soloist", "gear_id" => "g1",
           "name" => "Juan solo", "brand_name" => "C", "model_name" => "S", "retired" => false,
           "activity_count" => 2, "distance_meters" => 3_000 }],
      )
    end

    it "falls back gracefully when the gear is not in the cache" do
      create(:bike, user: current_user, name: "Manual Bike", strava_gear_id: "uncached")

      get "/strava/mapped_gear"

      expect(JSON.parse(response.body)).to eq(
        [{ "bike_id" => Bike.find_by(name: "Manual Bike").id, "bike_name" => "Manual Bike",
           "gear_id" => "uncached", "name" => nil, "brand_name" => nil, "model_name" => nil,
           "retired" => false, "activity_count" => 0, "distance_meters" => 0 }],
      )
    end

    it "sorts alphabetically by bike name" do
      create(:bike, user: current_user, name: "Zeta", strava_gear_id: "g1")
      create(:bike, user: current_user, name: "Alpha", strava_gear_id: "g2")

      get "/strava/mapped_gear"

      expect(JSON.parse(response.body).map { |b| b["bike_name"] }).to eq(%w[Alpha Zeta])
    end

    it "sorts gear with active (non-retired) Strava status before retired, alphabetically within each group" do
      create(:bike, user: current_user, name: "Alpha Retired", strava_gear_id: "g1")
      create(:strava_gear, user: current_user, strava_gear_id: "g1", retired: true)
      create(:bike, user: current_user, name: "Zeta Active", strava_gear_id: "g2")
      create(:strava_gear, user: current_user, strava_gear_id: "g2", retired: false)
      create(:bike, user: current_user, name: "Alpha Active", strava_gear_id: "g3")
      create(:strava_gear, user: current_user, strava_gear_id: "g3", retired: false)

      get "/strava/mapped_gear"

      names = JSON.parse(response.body).map { |b| b["bike_name"] }
      expect(names).to eq(["Alpha Active", "Zeta Active", "Alpha Retired"])
    end

    it "is scoped to the current user" do
      create(:bike, strava_gear_id: "other-users-gear")

      get "/strava/mapped_gear"

      expect(JSON.parse(response.body)).to eq([])
    end
  end

  describe "PATCH /strava/mapped_gear/:gear_id" do
    it "unlinks the mapping and nullifies the activities' bike_id" do
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      activity = create(:strava_activity, user: current_user, bike: bike, gear_id: "g1")

      patch "/strava/mapped_gear/g1", params: { bike_id: nil }

      expect(response).to have_http_status(:no_content)
      expect(bike.reload.strava_gear_id).to be_nil
      expect(activity.reload.bike_id).to be_nil
    end

    it "reassigns the mapping and the activities to a different, currently-unmapped bike" do
      old_bike = create(:bike, user: current_user, strava_gear_id: "g1")
      new_bike = create(:bike, user: current_user, strava_gear_id: nil)
      activity = create(:strava_activity, user: current_user, bike: old_bike, gear_id: "g1")

      patch "/strava/mapped_gear/g1", params: { bike_id: new_bike.id }

      expect(response).to have_http_status(:no_content)
      expect(old_bike.reload.strava_gear_id).to be_nil
      expect(new_bike.reload.strava_gear_id).to eq("g1")
      expect(activity.reload.bike_id).to eq(new_bike.id)
    end

    it "rejects a target bike that is already mapped to a different gear" do
      create(:bike, user: current_user, strava_gear_id: "g1")
      other_bike = create(:bike, user: current_user, strava_gear_id: "g2")

      patch "/strava/mapped_gear/g1", params: { bike_id: other_bike.id }

      expect(response).to have_http_status(:unprocessable_content)
      expect(other_bike.reload.strava_gear_id).to eq("g2")
    end

    it "is scoped to the current user" do
      other_bike = create(:bike, strava_gear_id: "g1")

      patch "/strava/mapped_gear/g1", params: { bike_id: nil }

      expect(other_bike.reload.strava_gear_id).to eq("g1")
    end
  end

  describe "POST /strava/refresh_gear" do
    it "runs a gear sync for the current user" do
      create(:strava_credential, user: current_user)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_athlete).and_return("bikes" => [{ "id" => "g1" }])
      allow(client).to receive(:fetch_gear).and_return("name" => "Synced Bike")

      post "/strava/refresh_gear"

      expect(response).to have_http_status(:no_content)
      expect(StravaGear.find_by(user: current_user, strava_gear_id: "g1").name).to eq("Synced Bike")
    end
  end

  describe "GET /strava/callback" do
    it "redirects to the frontend with an error when Strava reports one" do
      get "/auth/strava/callback", params: { error: "access_denied" }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?error=access_denied")
    end

    it "stores the credential and redirects to the frontend on success" do
      state = authorize_and_capture_state

      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).with("auth-code").and_return(
        "access_token" => "at",
        "refresh_token" => "rt",
        "expires_at" => 6.hours.from_now.to_i,
        "athlete" => { "id" => 999, "firstname" => "Jamie", "lastname" => "Rivera" },
      )

      get "/auth/strava/callback", params: { code: "auth-code", scope: "activity:read_all", state: state }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?connected=1")
      credential = current_user.reload.strava_credential
      expect(credential.access_token).to eq("at")
      expect(credential.athlete_id).to eq(999)
      expect(credential.athlete_name).to eq("Jamie Rivera")
    end

    it "clears a recorded sync failure on reconnect, so automatic syncs resume" do
      create(:strava_credential, user: current_user, athlete_id: 999, last_sync_failed_at: 1.minute.ago,
        last_sync_error: "auth_failed", last_sync_failed_kind: "incremental")
      state = authorize_and_capture_state
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).with("auth-code").and_return(
        "access_token" => "at", "refresh_token" => "rt", "expires_at" => 6.hours.from_now.to_i,
        "athlete" => { "id" => 999 },
      )

      get "/auth/strava/callback", params: { code: "auth-code", scope: "activity:read_all", state: state }

      credential = current_user.reload.strava_credential
      expect(credential.last_sync_error).to be_nil
      expect(credential.last_sync_failed_at).to be_nil
      expect(credential.auto_sync_skip_reason).to be_nil
    end

    it "redirects to the frontend with athlete_already_linked when the athlete is already linked to a different account" do
      create(:strava_credential, athlete_id: 999)
      state = authorize_and_capture_state

      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).with("auth-code").and_return(
        "access_token" => "at",
        "refresh_token" => "rt",
        "expires_at" => 6.hours.from_now.to_i,
        "athlete" => { "id" => 999 },
      )

      get "/auth/strava/callback", params: { code: "auth-code", scope: "activity:read_all", state: state }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?error=athlete_already_linked")
      expect(current_user.reload.strava_credential).to be_nil
    end

    it "redirects to the frontend with exchange_failed when the token exchange errors" do
      state = authorize_and_capture_state

      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).and_raise(Strava::Client::Error)

      get "/auth/strava/callback", params: { code: "bad-code", state: state }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?error=exchange_failed")
    end

    it "redirects to the frontend with invalid_state when the state param doesn't match" do
      authorize_and_capture_state

      get "/auth/strava/callback", params: { code: "auth-code", state: "not-the-real-state" }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?error=invalid_state")
    end

    it "redirects to the frontend with invalid_state when no authorize step happened first" do
      get "/auth/strava/callback", params: { code: "auth-code", state: "anything" }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?error=invalid_state")
    end

    it "refuses to link a Strava athlete already linked to a different account" do
      create(:user_identity, provider: "strava", uid: "333")
      state = authorize_and_capture_state
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).with("auth-code").and_return(
        "access_token" => "at", "refresh_token" => "rt", "expires_at" => 6.hours.from_now.to_i,
        "athlete" => { "id" => 333 },
      )

      get "/auth/strava/callback", params: { code: "auth-code", state: state }

      expect(response).to redirect_to("http://localhost:5173/settings/strava?error=identity_already_linked")
    end
  end

  describe "GET /auth/strava/callback as a sign-in method (not already signed in)" do
    before { delete "/auth/logout" }

    it "creates a new user, provisions defaults, and signs them in when the athlete has never been seen" do
      state = authorize_and_capture_state
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).with("auth-code").and_return(
        "access_token" => "at", "refresh_token" => "rt", "expires_at" => 6.hours.from_now.to_i,
        "athlete" => { "id" => 111, "firstname" => "Jamie", "lastname" => "Rivera" },
      )

      expect {
        get "/auth/strava/callback", params: { code: "auth-code", state: state }
      }.to change(User, :count).by(1)

      expect(response).to redirect_to("http://localhost:5173/")
      new_user = User.find_by(name: "Jamie Rivera")
      expect(new_user).to be_present
      expect(new_user.strava_credential.athlete_id).to eq(111)
      expect(new_user.user_identities.find_by(provider: "strava", uid: "111")).to be_present
      expect(new_user.service_types.count).to eq(4)

      get "/me"
      expect(JSON.parse(response.body)["id"]).to eq(new_user.id)
    end

    it "signs in the existing user already linked to that Strava athlete, without creating a new one" do
      identity = create(:user_identity, provider: "strava", uid: "222")
      state = authorize_and_capture_state
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:exchange_code).with("auth-code").and_return(
        "access_token" => "at", "refresh_token" => "rt", "expires_at" => 6.hours.from_now.to_i,
        "athlete" => { "id" => 222 },
      )

      expect {
        get "/auth/strava/callback", params: { code: "auth-code", state: state }
      }.not_to change(User, :count)

      get "/me"
      expect(JSON.parse(response.body)["id"]).to eq(identity.user_id)
    end
  end

  describe "GET /strava/rides" do
    it "returns shape and values, including attributed/needs_attention/ignored and nulls preserved" do
      attributed_bike = create(:bike, user: current_user, name: "Soloist")
      attributed = create(:strava_activity, user: current_user, bike: attributed_bike, gear_id: "g0", strava_id: 1,
        elapsed_time: nil, average_watts: nil)

      get "/strava/rides", params: { status: "all" }

      body = JSON.parse(response.body)
      row = body["rides"].find { |r| r["id"] == attributed.id }
      expect(row["bike"]).to eq("id" => attributed_bike.id, "name" => "Soloist")
      expect(row["attribution"]).to eq("attributed")
      expect(row["reason"]).to be_nil
      expect(row["ignored_at"]).to be_nil
      expect(row["elapsed_time"]).to be_nil
      expect(row["average_watts"]).to be_nil
      expect(row).not_to have_key("cumulative_distance_meters")
    end

    it "defaults to status=attention" do
      create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil)
      attributed = create(:bike, user: current_user)
      create(:strava_activity, user: current_user, bike: attributed)

      get "/strava/rides"

      expect(JSON.parse(response.body)["rides"].length).to eq(1)
    end

    it "status=ignored returns ride-ignored and gear-ignored rows with the right reason" do
      create(:strava_gear, user: current_user, strava_gear_id: "g1", ignored_at: Time.current)
      gear_ignored = create(:strava_activity, user: current_user, bike_id: nil, gear_id: "g1", moved_at: 10.days.ago)
      ride_ignored = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, ignored_at: Time.current)

      get "/strava/rides", params: { status: "ignored" }

      rides = JSON.parse(response.body)["rides"].index_by { |r| r["id"] }
      expect(rides[gear_ignored.id]["reason"]).to eq("gear")
      expect(rides[ride_ignored.id]["reason"]).to eq("ride")
      expect(rides.keys).to contain_exactly(gear_ignored.id, ride_ignored.id)
    end

    it "includes gear name and strava_gear_id from the StravaGear cache" do
      create(:strava_gear, user: current_user, strava_gear_id: "g1", name: "Gravel Bike")
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: "g1")

      get "/strava/rides"

      row = JSON.parse(response.body)["rides"].find { |r| r["id"] == ride.id }
      expect(row["gear"]).to eq("strava_gear_id" => "g1", "name" => "Gravel Bike")
    end

    it "filters by bike_id only for status=all" do
      bike_a = create(:bike, user: current_user)
      bike_b = create(:bike, user: current_user)
      ride_a = create(:strava_activity, user: current_user, bike: bike_a)
      create(:strava_activity, user: current_user, bike: bike_b)

      get "/strava/rides", params: { status: "all", bike_id: bike_a.id }

      expect(JSON.parse(response.body)["rides"].map { |r| r["id"] }).to eq([ride_a.id])
    end

    it "sorts by distance, tie-broken by id" do
      bike = create(:bike, user: current_user)
      small = create(:strava_activity, user: current_user, bike: bike, distance_meters: 1_000, moved_at: 2.days.ago)
      big = create(:strava_activity, user: current_user, bike: bike, distance_meters: 5_000, moved_at: 1.day.ago)

      get "/strava/rides", params: { status: "all", sort: "distance", order: "desc" }

      expect(JSON.parse(response.body)["rides"].map { |r| r["id"] }).to eq([big.id, small.id])
    end

    it "paginates with page/per_page, defaulting to 50 and capping at 200" do
      bike = create(:bike, user: current_user)
      3.times { |i| create(:strava_activity, user: current_user, bike: bike, moved_at: i.days.ago) }

      get "/strava/rides", params: { status: "all", page: 2, per_page: 2 }

      body = JSON.parse(response.body)
      expect(body["rides"].length).to eq(1)
      expect(body["meta"]).to include("page" => 2, "per_page" => 2, "next_page" => nil, "total_count" => 3)
    end

    it "includes status_counts for all three statuses regardless of the active filter" do
      create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil)
      create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, ignored_at: Time.current)
      create(:strava_activity, user: current_user, bike: create(:bike, user: current_user))

      get "/strava/rides", params: { status: "attention" }

      expect(JSON.parse(response.body)["meta"]["status_counts"])
        .to eq("attention" => 1, "ignored" => 1, "all" => 3)
    end

    it "includes counted_toward" do
      bike = create(:bike, user: current_user)
      component = create(:component, user: current_user, category: "chain")
      create(:component_assignment, component: component, bike: bike, started_at: 10.days.ago)
      ride = create(:strava_activity, user: current_user, bike: bike, moved_at: 1.day.ago)

      get "/strava/rides", params: { status: "all" }

      row = JSON.parse(response.body)["rides"].find { |r| r["id"] == ride.id }
      expect(row["counted_toward"]).to eq([{ "component_id" => component.id, "label" => component.label }])
    end

    it "never includes another user's rides" do
      create(:strava_activity, bike_id: nil, gear_id: nil)

      get "/strava/rides", params: { status: "all" }

      expect(JSON.parse(response.body)["rides"]).to eq([])
    end
  end

  describe "POST /strava/rides/ignore" do
    it "ignores rides by activity_ids" do
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil)

      post "/strava/rides/ignore", params: { activity_ids: [ride.id] }

      expect(response).to have_http_status(:ok)
      expect(JSON.parse(response.body)["ignored_count"]).to eq(1)
      expect(ride.reload.ignored_at).to be_present
    end

    it "resolves all_matching against needs_attention_for, not just loaded rows" do
      rides = create_list(:strava_activity, 3, user: current_user, bike_id: nil, gear_id: nil)

      post "/strava/rides/ignore", params: { all_matching: true, status: "attention" }

      expect(JSON.parse(response.body)["ignored_count"]).to eq(3)
      expect(rides).to all(satisfy { |r| r.reload.ignored_at.present? })
    end

    it "silently skips an attributed ride among the given ids, rather than erroring" do
      bike = create(:bike, user: current_user)
      attributed = create(:strava_activity, user: current_user, bike: bike)
      unattributed = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil)

      post "/strava/rides/ignore", params: { activity_ids: [attributed.id, unattributed.id] }

      expect(response).to have_http_status(:ok)
      expect(JSON.parse(response.body)["ignored_count"]).to eq(1)
      expect(attributed.reload.ignored_at).to be_nil
      expect(unattributed.reload.ignored_at).to be_present
    end

    it "never touches another user's rides" do
      other_ride = create(:strava_activity, bike_id: nil, gear_id: nil)

      post "/strava/rides/ignore", params: { activity_ids: [other_ride.id] }

      expect(JSON.parse(response.body)["ignored_count"]).to eq(0)
      expect(other_ride.reload.ignored_at).to be_nil
    end
  end

  describe "POST /strava/rides/unignore" do
    it "clears ignored_at by activity_ids" do
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, ignored_at: Time.current)

      post "/strava/rides/unignore", params: { activity_ids: [ride.id] }

      expect(response).to have_http_status(:ok)
      expect(JSON.parse(response.body)["unignored_count"]).to eq(1)
      expect(ride.reload.ignored_at).to be_nil
    end

    it "does not affect a gear-ignored ride, which has no ignored_at of its own" do
      create(:strava_gear, user: current_user, strava_gear_id: "g1", ignored_at: Time.current)
      gear_ignored = create(:strava_activity, user: current_user, bike_id: nil, gear_id: "g1", moved_at: 10.days.ago)

      post "/strava/rides/unignore", params: { activity_ids: [gear_ignored.id] }

      expect(JSON.parse(response.body)["unignored_count"]).to eq(0)
      expect(gear_ignored.reload.ignored_at).to be_nil
    end

    it "never touches another user's rides" do
      other_ride = create(:strava_activity, bike_id: nil, gear_id: nil, ignored_at: Time.current)

      post "/strava/rides/unignore", params: { activity_ids: [other_ride.id] }

      expect(JSON.parse(response.body)["unignored_count"]).to eq(0)
      expect(other_ride.reload.ignored_at).to be_present
    end
  end

  describe "POST /strava/rides/:id/resync" do
    def raw_activity(gear_id: nil, type: "Ride", distance: 15_000)
      {
        "name" => "Resynced Ride", "distance" => distance, "type" => type, "sport_type" => "Ride",
        "start_date" => "2026-06-02T09:00:00Z", "gear_id" => gear_id, "trainer" => false, "commute" => false,
      }
    end

    it "re-attributes the ride to the bike Strava now reports for it" do
      credential = create(:strava_credential, user: current_user, last_synced_at: 2.days.ago, last_full_sync_at: 3.days.ago)
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 999)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).with(999, access_token: anything).and_return(raw_activity(gear_id: "g1"))
      allow(client).to receive(:fetch_gear).and_return({})

      post "/strava/rides/#{ride.id}/resync"

      expect(response).to have_http_status(:ok)
      expect(JSON.parse(response.body)["deleted"]).to be false
      ride.reload
      expect(ride.bike_id).to eq(bike.id)
      expect(ride.distance_meters).to eq(15_000)
      # A standalone one-ride action, not a sync cycle -- these are untouched.
      expect(credential.reload.last_synced_at).to be_within(1.second).of(2.days.ago)
      expect(credential.reload.last_full_sync_at).to be_within(1.second).of(3.days.ago)
    end

    it "clears ignored_at when the ride becomes attributed" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 999, ignored_at: Time.current)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(gear_id: "g1"))
      allow(client).to receive(:fetch_gear).and_return({})

      post "/strava/rides/#{ride.id}/resync"

      expect(ride.reload.ignored_at).to be_nil
    end

    it "deletes the local ride when Strava no longer has it" do
      create(:strava_credential, user: current_user)
      ride = create(:strava_activity, user: current_user, strava_id: 999)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_raise(Strava::Client::NotFoundError)

      post "/strava/rides/#{ride.id}/resync"

      expect(response).to have_http_status(:ok)
      expect(JSON.parse(response.body)["deleted"]).to be true
      expect(StravaActivity.exists?(ride.id)).to be false
    end

    it "deletes the local ride when its type changed to something no longer synced" do
      create(:strava_credential, user: current_user)
      ride = create(:strava_activity, user: current_user, strava_id: 999)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(type: "Run"))

      post "/strava/rides/#{ride.id}/resync"

      expect(JSON.parse(response.body)["deleted"]).to be true
      expect(StravaActivity.exists?(ride.id)).to be false
    end

    it "responds 502 and leaves the ride untouched when Strava fails" do
      create(:strava_credential, user: current_user)
      ride = create(:strava_activity, user: current_user, strava_id: 999, name: "Original")
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_raise(Strava::Client::Error)

      post "/strava/rides/#{ride.id}/resync"

      expect(response).to have_http_status(:bad_gateway)
      expect(ride.reload.name).to eq("Original")
    end

    it "responds 429 with retry_at when Strava rate limits the request" do
      create(:strava_credential, user: current_user)
      ride = create(:strava_activity, user: current_user, strava_id: 999, name: "Original")
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      retry_at = Time.zone.local(2026, 11, 10, 13, 0)
      allow(client).to receive(:fetch_activity).and_raise(
        Strava::Client::RateLimitedError.new(
          "rate limited", read_limit: nil, read_usage: nil, overall_limit: nil, overall_usage: nil, retry_at: retry_at,
        ),
      )

      post "/strava/rides/#{ride.id}/resync"

      expect(response).to have_http_status(:too_many_requests)
      expect(Time.zone.parse(JSON.parse(response.body)["retry_at"])).to be_within(1.second).of(retry_at)
      expect(ride.reload.name).to eq("Original")
    end

    it "returns unprocessable_content when Strava isn't connected" do
      ride = create(:strava_activity, user: current_user, strava_id: 999)

      post "/strava/rides/#{ride.id}/resync"

      expect(response).to have_http_status(:unprocessable_content)
    end

    it "never resyncs another user's ride" do
      other_ride = create(:strava_activity, strava_id: 999)

      post "/strava/rides/#{other_ride.id}/resync"

      expect(response).to have_http_status(:not_found)
    end

    it "backfills StravaGear for a gear_id the cache doesn't have yet" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "new-gear")
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 999)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(gear_id: "new-gear"))
      allow(client).to receive(:fetch_gear).with("new-gear", access_token: anything).and_return("name" => "New Bike")

      post "/strava/rides/#{ride.id}/resync"

      expect(ride.reload.bike_id).to eq(bike.id)
      gear = StravaGear.find_by(user: current_user, strava_gear_id: "new-gear")
      expect(gear).to be_present
      expect(gear.name).to eq("New Bike")
    end

    it "doesn't re-fetch a gear_id already cached" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      create(:strava_gear, user: current_user, strava_gear_id: "g1")
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 999)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(gear_id: "g1"))
      allow(client).to receive(:fetch_gear)

      post "/strava/rides/#{ride.id}/resync"

      expect(ride.reload.bike_id).to eq(bike.id)
      expect(client).not_to have_received(:fetch_gear)
    end

    it "still resyncs the ride when the gear backfill fetch fails" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "new-gear")
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 999)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(gear_id: "new-gear"))
      allow(client).to receive(:fetch_gear).and_raise(Strava::Client::Error)

      post "/strava/rides/#{ride.id}/resync"

      expect(response).to have_http_status(:ok)
      expect(ride.reload.bike_id).to eq(bike.id)
      expect(StravaGear.find_by(user: current_user, strava_gear_id: "new-gear")).to be_nil
    end
  end

  describe "POST /strava/rides/resync" do
    def raw_activity(gear_id: nil, type: "Ride", distance: 15_000)
      {
        "name" => "Resynced Ride", "distance" => distance, "type" => type, "sport_type" => "Ride",
        "start_date" => "2026-06-02T09:00:00Z", "gear_id" => gear_id, "trainer" => false, "commute" => false,
      }
    end

    it "resyncs every given ride in one request" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      rides = create_list(:strava_activity, 3, user: current_user, bike_id: nil, gear_id: nil)
      rides.each_with_index { |r, i| r.update!(strava_id: 1000 + i) }
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(gear_id: "g1"))
      allow(client).to receive(:fetch_gear).and_return({})

      post "/strava/rides/resync", params: { activity_ids: rides.map(&:id) }

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body).to eq("resynced_count" => 3, "deleted_count" => 0, "failed_count" => 0)
      expect(rides).to all(satisfy { |r| r.reload.bike_id == bike.id })
    end

    it "counts deletions separately from resyncs" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      keep = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 2001)
      gone = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 2002)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).with(2001, access_token: anything).and_return(raw_activity(gear_id: "g1"))
      allow(client).to receive(:fetch_activity).with(2002, access_token: anything).and_raise(Strava::Client::NotFoundError)
      allow(client).to receive(:fetch_gear).and_return({})

      post "/strava/rides/resync", params: { activity_ids: [keep.id, gone.id] }

      body = JSON.parse(response.body)
      expect(body).to eq("resynced_count" => 1, "deleted_count" => 1, "failed_count" => 0)
      expect(keep.reload.bike_id).to eq(bike.id)
      expect(StravaActivity.exists?(gone.id)).to be false
    end

    it "counts a transient Strava failure without aborting the rest of the batch" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "g1")
      flaky = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 3001)
      fine = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 3002)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).with(3001, access_token: anything).and_raise(Strava::Client::Error)
      allow(client).to receive(:fetch_activity).with(3002, access_token: anything).and_return(raw_activity(gear_id: "g1"))
      allow(client).to receive(:fetch_gear).and_return({})

      post "/strava/rides/resync", params: { activity_ids: [flaky.id, fine.id] }

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body).to eq("resynced_count" => 1, "deleted_count" => 0, "failed_count" => 1)
      expect(fine.reload.bike_id).to eq(bike.id)
    end

    it "rejects more than MAX_BULK_RESYNC ids with 422, rather than silently truncating" do
      create(:strava_credential, user: current_user)
      rides = create_list(:strava_activity, 3, user: current_user, bike_id: nil, gear_id: nil)
      stub_const("StravaController::MAX_BULK_RESYNC", 2)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity)

      post "/strava/rides/resync", params: { activity_ids: rides.map(&:id) }

      expect(response).to have_http_status(:unprocessable_content)
      expect(client).not_to have_received(:fetch_activity)
    end

    it "never touches another user's rides" do
      other_ride = create(:strava_activity, bike_id: nil, gear_id: nil)
      create(:strava_credential, user: current_user)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)

      post "/strava/rides/resync", params: { activity_ids: [other_ride.id] }

      expect(JSON.parse(response.body)).to eq("resynced_count" => 0, "deleted_count" => 0, "failed_count" => 0)
    end

    it "returns unprocessable_content when Strava isn't connected" do
      ride = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil)

      post "/strava/rides/resync", params: { activity_ids: [ride.id] }

      expect(response).to have_http_status(:unprocessable_content)
    end

    it "stops the batch on a rate limit and reports what wasn't attempted" do
      create(:strava_credential, user: current_user)
      done = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 4001)
      limited = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 4002)
      never_attempted = create(:strava_activity, user: current_user, bike_id: nil, gear_id: nil, strava_id: 4003)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      retry_at = Time.zone.local(2026, 11, 10, 13, 0)
      allow(client).to receive(:fetch_activity).with(4001, access_token: anything).and_return(raw_activity)
      allow(client).to receive(:fetch_activity).with(4002, access_token: anything).and_raise(
        Strava::Client::RateLimitedError.new(
          "rate limited", read_limit: nil, read_usage: nil, overall_limit: nil, overall_usage: nil, retry_at: retry_at,
        ),
      )

      post "/strava/rides/resync", params: { activity_ids: [done.id, limited.id, never_attempted.id] }

      expect(response).to have_http_status(:ok)
      body = JSON.parse(response.body)
      expect(body["resynced_count"]).to eq(1)
      expect(body["not_attempted_count"]).to eq(2)
      expect(Time.zone.parse(body["retry_at"])).to be_within(1.second).of(retry_at)
      expect(client).not_to have_received(:fetch_activity).with(4003, access_token: anything)
    end

    it "fetches a gear_id shared by several rides exactly once" do
      create(:strava_credential, user: current_user)
      bike = create(:bike, user: current_user, strava_gear_id: "new-gear")
      rides = create_list(:strava_activity, 3, user: current_user, bike_id: nil, gear_id: nil)
      rides.each_with_index { |r, i| r.update!(strava_id: 5000 + i) }
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:fetch_activity).and_return(raw_activity(gear_id: "new-gear"))
      allow(client).to receive(:fetch_gear).with("new-gear", access_token: anything).and_return("name" => "New Bike")

      post "/strava/rides/resync", params: { activity_ids: rides.map(&:id) }

      expect(rides).to all(satisfy { |r| r.reload.bike_id == bike.id })
      expect(client).to have_received(:fetch_gear).once
    end
  end

  def authorize_and_capture_state
    allow(Rails.application.credentials).to receive(:strava).and_return(client_id: "test-client", client_secret: "test-secret")
    get "/auth/strava"
    session[:strava_oauth_state]
  end
end
