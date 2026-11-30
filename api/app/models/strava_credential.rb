class StravaCredential < ApplicationRecord
  REFRESH_BUFFER = 5.minutes

  # One full refresh per 15 minutes, once completed. full_sync_started_at
  # (set by the controller right before enqueueing, cleared by the job in
  # an ensure) blocks a *second* request while one is still running --
  # RUNNING_TIMEOUT is a self-healing fallback in case that ensure never
  # ran (a killed worker process), so the lock can't get stuck forever.
  FULL_SYNC_COOLDOWN = 15.minutes
  RUNNING_TIMEOUT = 10.minutes

  # An automatic sync (POST /strava/sync with auto: true, sent when the app
  # is opened or brought to the front) starts only when the last successful
  # sync is older than this -- and not within this long of a failure.
  AUTO_SYNC_AFTER = 30.minutes

  belongs_to :user

  validates :access_token, :refresh_token, :athlete_id, :expires_at, presence: true
  validates :user_id, uniqueness: true
  validates :athlete_id, uniqueness: true

  # Returns a valid access token, refreshing via the Strava API first if the
  # current one is at or near expiry. Strava can rotate the refresh_token on
  # a refresh, invalidating the old one at once, so the new one is persisted
  # and the old one discarded.
  #
  # The fast path (token not near expiry) takes no lock and runs no query.
  # Otherwise the refresh runs under this row's lock: with_lock reloads the
  # record (SELECT ... FOR UPDATE), and the expiry is checked again on those
  # values. Two callers that find the token expired together (a webhook's
  # create and update seconds apart, or an automatic sync starting beside
  # one), or a caller holding a record loaded before another process
  # refreshed, then don't both spend the same refresh token -- the second
  # would get a 401 and read as "reconnect Strava". The Strava call happens
  # inside that short transaction: one HTTP round trip, bounded by
  # Strava::Client's Faraday timeouts. A genuinely revoked refresh token
  # still raises Strava::Client::AuthenticationError.
  def ensure_fresh_access_token!
    return access_token unless near_expiry?

    with_lock do
      if near_expiry?
        response = Strava::Client.new.refresh_access_token(refresh_token)
        update!(
          access_token: response.fetch("access_token"),
          refresh_token: response.fetch("refresh_token"),
          expires_at: Time.at(response.fetch("expires_at")),
        )
      end
    end
    access_token
  end

  # nil when a full refresh can be triggered right now; otherwise the time
  # it becomes available -- the later of "a run is still (plausibly)
  # in-flight" and "the last completed run's cooldown hasn't expired."
  def full_sync_available_at
    blockers = []
    if full_sync_started_at.present? && full_sync_started_at > RUNNING_TIMEOUT.ago
      blockers << full_sync_started_at + RUNNING_TIMEOUT
    end
    if last_full_sync_at.present? && last_full_sync_at > FULL_SYNC_COOLDOWN.ago
      blockers << last_full_sync_at + FULL_SYNC_COOLDOWN
    end
    blockers.max
  end

  def full_sync_available?
    full_sync_available_at.nil?
  end

  # GET /strava/status's sync_in_progress: either kind of sync started
  # within RUNNING_TIMEOUT and not yet cleared by the job's ensure. The same
  # timeout self-heals a flag a killed worker never cleared. A signal only --
  # unlike full_sync_started_at, sync_started_at gates nothing, since
  # overlapping incremental runs are harmless.
  def sync_in_progress?
    [sync_started_at, full_sync_started_at].any? { |started_at| started_at.present? && started_at > RUNNING_TIMEOUT.ago }
  end

  private def near_expiry?
    expires_at <= Time.current + REFRESH_BUFFER
  end

  # Why an automatic sync shouldn't start now, or nil when it should. Checked
  # (and sync_started_at stamped) under this row's lock by the controller,
  # so two tabs or devices asking at once start one sync between them.
  # - auth_failed: Strava needs reconnecting; retrying can't help.
  # - in_progress: either kind of sync is already running.
  # - failed_recently: a failure within AUTO_SYNC_AFTER, or a rate-limit
  #   retry time still ahead -- so a failing sync isn't retried on every
  #   focus (the failure UI already says so).
  # - recent: the last successful sync is within AUTO_SYNC_AFTER.
  def auto_sync_skip_reason(now = Time.current)
    return "auth_failed" if last_sync_error == "auth_failed"
    return "in_progress" if sync_in_progress?
    if (last_sync_failed_at.present? && last_sync_failed_at > now - AUTO_SYNC_AFTER) ||
        (last_sync_retry_at.present? && last_sync_retry_at > now)
      return "failed_recently"
    end
    return "recent" if last_synced_at.present? && last_synced_at > now - AUTO_SYNC_AFTER

    nil
  end

  # Roughly how many Strava API calls a full refresh would cost right now:
  # ceil(rides / 100) paginated listing calls, + 1 empty final page, +
  # Strava::GearSync's 1 fetch_athlete call, + 1 fetch_gear call per
  # distinct gear id. `gear` reads the StravaGear cache count rather than a
  # fresh distinct-gear_id scan over activities -- in steady state these
  # converge (GearSync upserts every known id into that cache), and this is
  # a cheap pre-existing count instead of a `.distinct.pluck` that could
  # scan thousands of rows. Used to decide whether a bulk resync of k rides
  # (k calls) or a full refresh is cheaper -- see StravaController.
  def full_sync_request_estimate
    rides = user.strava_activities.count
    gear = user.strava_gears.count
    (rides / 100.0).ceil + 2 + gear
  end
end
