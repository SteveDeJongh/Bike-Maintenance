import type { StravaStatus } from '../types/models'

// Mirrors StravaCredential::AUTO_SYNC_AFTER: the server starts an automatic
// sync only when the last successful one is older than this.
export const AUTO_SYNC_AFTER_MS = 30 * 60 * 1000
// Each tab asks the server at most this often, however often it's focused.
export const AUTO_SYNC_THROTTLE_MS = 5 * 60 * 1000

// Whether this tab should ask the server for an automatic sync now
// (useAutoSync). A cheap pre-check only -- it saves a request when the
// cached status already shows the answer would be no. The server
// (POST /strava/sync with auto: true) stays the authority, including on
// failures, so an unknown status means ask.
export function shouldRequestAutoSync({
  status,
  now,
  lastRequestAt,
}: {
  status: Pick<StravaStatus, 'connected' | 'sync_in_progress' | 'last_synced_at'> | undefined
  now: number
  lastRequestAt: number | null
}): boolean {
  if (lastRequestAt !== null && now - lastRequestAt < AUTO_SYNC_THROTTLE_MS) return false
  if (!status) return true
  if (!status.connected || status.sync_in_progress) return false
  if (status.last_synced_at && now - Date.parse(status.last_synced_at) < AUTO_SYNC_AFTER_MS) return false
  return true
}
