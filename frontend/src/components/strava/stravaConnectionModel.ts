import type { SyncFailure } from '../../hooks/useStravaSyncRunner'
import { formatDateTime, formatRelativeTimeShort, formatShortDate } from '../../utils/datetime'
import { resolveFailure } from '../../utils/syncFailure'
import type { StravaStatus } from '../../types/models'

export type ConnectionCardState =
  | { kind: 'not_connected' }
  | {
      kind: 'syncing' | 'failed' | 'ok'
      // "Connected as Jamie Rivera", or "Connected to Strava" with no name stored.
      title: string
      // "Syncing…", or "Last synced 12 min ago · 2,312 rides synced".
      syncLine: string
      // The phone's shorter one: "Synced 12 min ago · 2,312 rides".
      phoneSyncLine: string
      // The absolute time for the sync line's tooltip; null before a first sync.
      syncedAt: string | null
      // The live run's failure, else the credential's last one (resolveFailure).
      failure: SyncFailure | null
      // The sync outlived its poll cap and is still going in the background.
      stillRunning: boolean
      // "Last full refresh Nov 18. It re-reads ..."
      fullRefreshLine: string
      // The phone's: "Last full refresh Nov 18", no explainer.
      phoneFullRefreshLine: string
      // "Available again at 3:40 pm" during the full refresh cooldown.
      cooldownLine: string | null
    }

const FULL_REFRESH_EXPLAINER = 'It re-reads your whole Strava history, so rides you edited or deleted there are updated here.'

// Settings → Strava's connection card, from the status query and the page's
// two sync runners. Syncing wins over a failure (a new run is already
// retrying), and a failure over the plain "synced" state.
export function connectionCardState(
  status: StravaStatus,
  { syncing, stillRunning, liveFailure }: { syncing: boolean; stillRunning: boolean; liveFailure: SyncFailure | null },
  now: Date = new Date(),
): ConnectionCardState {
  if (!status.connected) return { kind: 'not_connected' }

  const running = syncing || stillRunning || status.sync_in_progress
  const failure = running ? null : resolveFailure(status, liveFailure)
  const rides = `${status.rides_total.toLocaleString()} ${status.rides_total === 1 ? 'ride' : 'rides'} synced`
  const ago = status.last_synced_at ? formatRelativeTimeShort(status.last_synced_at, now) : null
  const synced = ago ? `Last synced ${ago}` : 'Not synced yet'
  const lastFull = status.last_full_sync_at ? `Last full refresh ${formatShortDate(status.last_full_sync_at, now)}` : null

  return {
    kind: running ? 'syncing' : failure ? 'failed' : 'ok',
    title: status.athlete_name ? `Connected as ${status.athlete_name}` : 'Connected to Strava',
    syncLine: running ? 'Syncing…' : `${synced} · ${rides}`,
    phoneSyncLine: running
      ? 'Syncing…'
      : `${ago ? `Synced ${ago}` : 'Not synced yet'} · ${status.rides_total.toLocaleString()} ${status.rides_total === 1 ? 'ride' : 'rides'}`,
    syncedAt: status.last_synced_at,
    failure,
    stillRunning,
    fullRefreshLine: `${lastFull ?? 'No full refresh yet'}. ${FULL_REFRESH_EXPLAINER}`,
    phoneFullRefreshLine: lastFull ?? 'No full refresh yet',
    cooldownLine: status.full_sync_available_at ? `Available again at ${availableAt(status.full_sync_available_at, now)}` : null,
  }
}

// The time alone when it's later today, else the date and time.
function availableAt(value: string, now: Date): string {
  const at = new Date(value)
  return at.toDateString() === now.toDateString()
    ? at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    : formatDateTime(value)
}
