require "rails_helper"
require "rake"

RSpec.describe "strava sync tasks", type: :task do
  before(:all) do
    Rails.application.load_tasks if Rake::Task.tasks.empty?
  end

  before do
    %w[sync_all resync_all].each { |name| Rake::Task["strava:#{name}"].reenable }
  end

  let!(:connected) { create(:strava_credential).user }
  let!(:not_connected) { create(:user) }

  it "sync_all syncs every connected user with the full gear refresh" do
    allow(StravaSyncJob).to receive(:perform_now)

    Rake::Task["strava:sync_all"].invoke

    expect(StravaSyncJob).to have_received(:perform_now).with(connected.id, full_gear: true).once
    expect(StravaSyncJob).not_to have_received(:perform_now).with(not_connected.id, anything)
  end

  it "resync_all runs a full refresh for every connected user" do
    allow(StravaSyncJob).to receive(:perform_now)

    Rake::Task["strava:resync_all"].invoke

    expect(StravaSyncJob).to have_received(:perform_now).with(connected.id, full_resync: true).once
  end
end
