import { describe, expect, it } from 'vitest'
import { stravaSettingsPath } from './stravaPaths'

describe('stravaSettingsPath', () => {
  it('builds the Settings → Strava path with its tab and gear', () => {
    expect(stravaSettingsPath()).toBe('/settings/strava')
    expect(stravaSettingsPath({ tab: 'rides' })).toBe('/settings/strava?tab=rides')
    expect(stravaSettingsPath({ tab: 'gear', gear: 'b123' })).toBe('/settings/strava?tab=gear&gear=b123')
    expect(stravaSettingsPath({ tab: 'gear', gear: '' })).toBe('/settings/strava?tab=gear')
  })
})
