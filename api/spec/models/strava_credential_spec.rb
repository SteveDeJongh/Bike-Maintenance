require "rails_helper"

RSpec.describe StravaCredential, type: :model do
  it "is valid with a user, tokens, athlete_id, and expires_at" do
    expect(build(:strava_credential)).to be_valid
  end

  it "is invalid without an access_token" do
    credential = build(:strava_credential, access_token: nil)

    expect(credential).not_to be_valid
    expect(credential.errors[:access_token]).to be_present
  end

  it "is invalid without a refresh_token" do
    credential = build(:strava_credential, refresh_token: nil)

    expect(credential).not_to be_valid
    expect(credential.errors[:refresh_token]).to be_present
  end

  it "is invalid with a second credential for the same user" do
    user = create(:user)
    create(:strava_credential, user: user)
    duplicate = build(:strava_credential, user: user)

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:user_id]).to be_present
  end

  it "is invalid with the same athlete_id already linked to a different user" do
    create(:strava_credential, athlete_id: 777)
    duplicate = build(:strava_credential, athlete_id: 777)

    expect(duplicate).not_to be_valid
    expect(duplicate.errors[:athlete_id]).to be_present
  end

  describe "#ensure_fresh_access_token!" do
    it "returns the current access_token when it is not near expiry, with no Strava call or lock" do
      credential = create(:strava_credential, access_token: "still-good", expires_at: 1.hour.from_now)
      expect(Strava::Client).not_to receive(:new)
      expect(credential).not_to receive(:with_lock)

      expect(credential.ensure_fresh_access_token!).to eq("still-good")
    end

    it "refreshes and persists the rotated tokens when near expiry" do
      credential = create(:strava_credential, access_token: "stale", refresh_token: "old-refresh",
        expires_at: 1.minute.from_now)
      new_expiry = 6.hours.from_now
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:refresh_access_token).with("old-refresh").and_return(
        "access_token" => "fresh",
        "refresh_token" => "new-refresh",
        "expires_at" => new_expiry.to_i,
      )

      result = credential.ensure_fresh_access_token!

      expect(client).to have_received(:refresh_access_token).once
      expect(result).to eq("fresh")
      expect(credential.reload.access_token).to eq("fresh")
      expect(credential.refresh_token).to eq("new-refresh")
      expect(credential.expires_at).to be_within(1.second).of(Time.at(new_expiry.to_i))
    end

    it "uses tokens another process already refreshed instead of spending the old refresh token" do
      credential = create(:strava_credential, access_token: "stale", refresh_token: "old-refresh",
        expires_at: 1.minute.from_now)
      # Another process loads the same row and refreshes first.
      StravaCredential.find(credential.id).update!(access_token: "refreshed-elsewhere",
        refresh_token: "rotated-refresh", expires_at: 6.hours.from_now)
      expect(Strava::Client).not_to receive(:new)

      expect(credential.ensure_fresh_access_token!).to eq("refreshed-elsewhere")
      expect(credential.refresh_token).to eq("rotated-refresh")
    end

    it "still raises AuthenticationError when the refresh token was revoked" do
      credential = create(:strava_credential, access_token: "stale", refresh_token: "revoked",
        expires_at: 1.minute.from_now)
      client = instance_double(Strava::Client)
      allow(Strava::Client).to receive(:new).and_return(client)
      allow(client).to receive(:refresh_access_token).with("revoked")
        .and_raise(Strava::Client::AuthenticationError, "Strava token request failed: 401")

      expect { credential.ensure_fresh_access_token! }.to raise_error(Strava::Client::AuthenticationError)
      expect(credential.reload.access_token).to eq("stale")
    end
  end

  describe "#full_sync_available_at / #full_sync_available?" do
    it "is available when neither started_at nor last_full_sync_at is set" do
      credential = build(:strava_credential, full_sync_started_at: nil, last_full_sync_at: nil)

      expect(credential.full_sync_available_at).to be_nil
      expect(credential.full_sync_available?).to be true
    end

    it "is unavailable within the cooldown after the last completed full sync" do
      credential = build(:strava_credential, last_full_sync_at: 5.minutes.ago)

      expect(credential.full_sync_available?).to be false
      expect(credential.full_sync_available_at).to be_within(1.second).of(5.minutes.ago + StravaCredential::FULL_SYNC_COOLDOWN)
    end

    it "is available again once the cooldown has passed" do
      credential = build(:strava_credential, last_full_sync_at: 20.minutes.ago)

      expect(credential.full_sync_available?).to be true
    end

    it "is unavailable while a full sync appears to still be running" do
      credential = build(:strava_credential, full_sync_started_at: 2.minutes.ago, last_full_sync_at: nil)

      expect(credential.full_sync_available?).to be false
      expect(credential.full_sync_available_at).to be_within(1.second).of(2.minutes.ago + StravaCredential::RUNNING_TIMEOUT)
    end

    it "treats a stale started_at as expired, self-healing a stuck lock" do
      credential = build(:strava_credential, full_sync_started_at: 20.minutes.ago, last_full_sync_at: nil)

      expect(credential.full_sync_available?).to be true
    end

    it "reports the later of the two blockers when both apply" do
      credential = build(:strava_credential, full_sync_started_at: 1.minute.ago, last_full_sync_at: 14.minutes.ago)

      # started_at's own blocker (1.minute.ago + RUNNING_TIMEOUT, ~9 minutes
      # from now) is later than last_full_sync_at's (14.minutes.ago +
      # FULL_SYNC_COOLDOWN, ~1 minute from now).
      expect(credential.full_sync_available_at).to be_within(1.second).of(1.minute.ago + StravaCredential::RUNNING_TIMEOUT)
    end
  end

  describe "#full_sync_request_estimate" do
    it "is 2 (the paging overhead alone) with no rides and no gear" do
      credential = create(:strava_credential)

      expect(credential.full_sync_request_estimate).to eq(2)
    end

    it "rounds the ride count up to the next full page of 100" do
      user = create(:user)
      credential = create(:strava_credential, user: user)
      bike = create(:bike, user: user)
      create_list(:strava_activity, 101, user: user, bike: bike)

      # ceil(101 / 100) = 2, + 2 paging overhead + 0 gear
      expect(credential.full_sync_request_estimate).to eq(4)
    end

    it "adds one call per distinct cached gear id" do
      user = create(:user)
      credential = create(:strava_credential, user: user)
      create_list(:strava_gear, 3, user: user)

      # ceil(0 / 100) + 2 + 3 gear
      expect(credential.full_sync_request_estimate).to eq(5)
    end
  end
end
