import { describe, expect, it } from 'vitest'
import { AUTO_SYNC_AFTER_MS, AUTO_SYNC_THROTTLE_MS, shouldRequestAutoSync } from './autoSync'

const now = Date.parse('2026-11-30T12:00:00Z')
const ago = (ms: number) => new Date(now - ms).toISOString()
const status = (overrides: Partial<{ connected: boolean; sync_in_progress: boolean; last_synced_at: string | null }> = {}) => ({
  connected: true,
  sync_in_progress: false,
  last_synced_at: ago(AUTO_SYNC_AFTER_MS + 60_000),
  ...overrides,
})

describe('shouldRequestAutoSync', () => {
  it('asks when the last sync is stale, or there has never been one', () => {
    expect(shouldRequestAutoSync({ status: status(), now, lastRequestAt: null })).toBe(true)
    expect(shouldRequestAutoSync({ status: status({ last_synced_at: null }), now, lastRequestAt: null })).toBe(true)
  })

  it("doesn't ask when Strava isn't connected", () => {
    expect(shouldRequestAutoSync({ status: status({ connected: false }), now, lastRequestAt: null })).toBe(false)
  })

  it("doesn't ask while a sync is in progress", () => {
    expect(shouldRequestAutoSync({ status: status({ sync_in_progress: true }), now, lastRequestAt: null })).toBe(false)
  })

  it("doesn't ask when the last sync is within 30 minutes", () => {
    expect(shouldRequestAutoSync({ status: status({ last_synced_at: ago(AUTO_SYNC_AFTER_MS - 60_000) }), now, lastRequestAt: null })).toBe(false)
  })

  it('asks at most once per 5 minutes per tab', () => {
    expect(shouldRequestAutoSync({ status: status(), now, lastRequestAt: now - AUTO_SYNC_THROTTLE_MS + 1 })).toBe(false)
    expect(shouldRequestAutoSync({ status: status(), now, lastRequestAt: now - AUTO_SYNC_THROTTLE_MS })).toBe(true)
  })

  it('leaves an unknown status to the server', () => {
    expect(shouldRequestAutoSync({ status: undefined, now, lastRequestAt: null })).toBe(true)
    expect(shouldRequestAutoSync({ status: undefined, now, lastRequestAt: now - 1000 })).toBe(false)
  })
})
