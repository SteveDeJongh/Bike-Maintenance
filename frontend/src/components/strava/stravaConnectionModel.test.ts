import { describe, expect, it } from 'vitest'
import { connectionCardState } from './stravaConnectionModel'
import type { StravaStatus } from '../../types/models'

const now = new Date('2026-11-27T12:00:00Z')

const status = (changes: Partial<StravaStatus> = {}): StravaStatus => ({
  connected: true,
  athlete_id: 555,
  athlete_name: 'Jamie Rivera',
  last_synced_at: '2026-11-27T11:48:00Z',
  last_full_sync_at: '2026-11-18T09:00:00Z',
  full_sync_available_at: null,
  full_sync_request_estimate: 30,
  max_bulk_resync: 25,
  last_sync_failed_at: null,
  last_sync_error: null,
  last_sync_failed_kind: null,
  last_sync_retry_at: null,
  sync_in_progress: false,
  attention_count: 0,
  unmapped_gear_count: 0,
  attention_with_gear_count: 0,
  attention_no_gear_count: 0,
  rides_total: 2312,
  ...changes,
})

const idle = { syncing: false, stillRunning: false, liveFailure: null }

describe('the connection card', () => {
  it('reads connected: the athlete, the last sync and the ride count, the last full refresh', () => {
    expect(connectionCardState(status(), idle, now)).toMatchObject({
      kind: 'ok',
      title: 'Connected as Jamie Rivera',
      syncLine: 'Last synced 12 min ago · 2,312 rides synced',
      syncedAt: '2026-11-27T11:48:00Z',
      failure: null,
      cooldownLine: null,
    })
    expect(connectionCardState(status(), idle, now)).toMatchObject({ fullRefreshLine: expect.stringMatching(/^Last full refresh Nov 18\. It re-reads/) })
  })

  it('has shorter lines for the phone', () => {
    expect(connectionCardState(status(), idle, now)).toMatchObject({
      phoneSyncLine: 'Synced 12 min ago · 2,312 rides',
      phoneFullRefreshLine: 'Last full refresh Nov 18',
    })
    expect(connectionCardState(status({ last_full_sync_at: null }), { ...idle, syncing: true }, now)).toMatchObject({
      phoneSyncLine: 'Syncing…',
      phoneFullRefreshLine: 'No full refresh yet',
    })
  })

  it('falls back without a stored name, a first sync or a full refresh', () => {
    const state = connectionCardState(status({ athlete_name: null, last_synced_at: null, last_full_sync_at: null, rides_total: 1 }), idle, now)
    expect(state).toMatchObject({ title: 'Connected to Strava', syncLine: 'Not synced yet · 1 ride synced' })
    expect(state).toMatchObject({ fullRefreshLine: expect.stringMatching(/^No full refresh yet\./) })
  })

  it('reads Syncing… while either runner or the server says a sync is running', () => {
    expect(connectionCardState(status(), { ...idle, syncing: true }, now)).toMatchObject({ kind: 'syncing', syncLine: 'Syncing…' })
    expect(connectionCardState(status({ sync_in_progress: true }), idle, now)).toMatchObject({ kind: 'syncing' })
    expect(connectionCardState(status(), { ...idle, stillRunning: true }, now)).toMatchObject({ kind: 'syncing', stillRunning: true })
  })

  it('shows a live failure, or the last one recorded until a later sync succeeds', () => {
    const live = { code: 'auth_failed' as const, retryAt: null }
    expect(connectionCardState(status(), { ...idle, liveFailure: live }, now)).toMatchObject({ kind: 'failed', failure: live })

    const recorded = status({ last_synced_at: '2026-11-27T10:00:00Z', last_sync_failed_at: '2026-11-27T11:00:00Z', last_sync_error: 'rate_limited', last_sync_retry_at: '2026-11-27T12:15:00Z' })
    expect(connectionCardState(recorded, idle, now)).toMatchObject({ kind: 'failed', failure: { code: 'rate_limited', retryAt: '2026-11-27T12:15:00Z' } })
    expect(connectionCardState({ ...recorded, last_synced_at: '2026-11-27T11:30:00Z' }, idle, now)).toMatchObject({ kind: 'ok', failure: null })
  })

  it('adds when a full refresh is available again during the cooldown', () => {
    const later = new Date(now.getTime() + 60 * 60_000).toISOString()
    const expected = new Date(later).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })
    expect(connectionCardState(status({ full_sync_available_at: later }), idle, now)).toMatchObject({ cooldownLine: `Available again at ${expected}` })
  })

  it('is not connected without a credential', () => {
    expect(connectionCardState(status({ connected: false }), idle, now)).toEqual({ kind: 'not_connected' })
  })
})
