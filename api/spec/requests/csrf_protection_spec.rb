require "rails_helper"

RSpec.describe "CSRF protection", type: :request do
  # test.rb turns forgery protection off; force it on, as the real app runs.
  around do |example|
    original = ApplicationController.allow_forgery_protection
    ApplicationController.allow_forgery_protection = true
    example.run
  ensure
    ApplicationController.allow_forgery_protection = original
  end

  let(:user) { create(:user, password: "password123") }
  let(:session_cookie) { "_bike_maintenance_session" }

  def fetch_token
    get "/auth/csrf"
    JSON.parse(response.body).fetch("csrf_token")
  end

  def log_in(token)
    post "/auth/login", params: { email: user.email, password: "password123" },
                        headers: { "X-CSRF-Token" => token }, as: :json
    expect(response).to have_http_status(:ok)
  end

  def create_bike(token)
    post "/bikes", params: { bike: { name: "Soloist" } }, headers: { "X-CSRF-Token" => token }, as: :json
  end

  it "rejects a bad token with a 422 the client can recognise, and writes nothing" do
    log_in(fetch_token)

    expect { create_bike("not-the-token") }.not_to change(Bike, :count)

    expect(response).to have_http_status(:unprocessable_content)
    expect(JSON.parse(response.body)).to eq(
      "code" => "invalid_csrf_token",
      "base" => ["Your session changed. Reload the page and try again."],
    )
  end

  it "rejects a token fetched before login, and accepts one fetched after" do
    stale = fetch_token
    log_in(stale)

    expect { create_bike(stale) }.not_to change(Bike, :count)
    expect(response).to have_http_status(:unprocessable_content)

    expect { create_bike(fetch_token) }.to change(Bike, :count).by(1)
    expect(response).to have_http_status(:created)
  end

  # A GET that loaded the session before GET /auth/csrf, but finished after
  # it, writes its copy of the session cookie back last. Login seeds the
  # token, so that copy carries it too.
  it "keeps the token when an earlier GET's session cookie lands after the token fetch" do
    log_in(fetch_token)
    after_login = cookies[session_cookie]

    token = fetch_token

    cookies[session_cookie] = after_login # the GET started from the post-login cookie...
    get "/me"
    expect(response).to have_http_status(:ok) # ...and its response cookie lands last

    expect { create_bike(token) }.to change(Bike, :count).by(1)
  end

  it "still lets the Strava webhook through without a token" do
    allow(Rails.application.credentials).to receive(:strava).and_return({ webhook_verify_token: "t" })
    post "/strava/webhook", params: { object_type: "athlete", aspect_type: "update", owner_id: 1 }, as: :json

    expect(response).not_to have_http_status(:unprocessable_content)
  end
end
