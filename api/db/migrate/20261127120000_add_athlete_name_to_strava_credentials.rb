class AddAthleteNameToStravaCredentials < ActiveRecord::Migration[7.1]
  def change
    # The connected athlete's display name, from the OAuth token exchange
    # (Settings → Strava's "Connected as ..."). Nil until the next connect.
    add_column :strava_credentials, :athlete_name, :string
  end
end
