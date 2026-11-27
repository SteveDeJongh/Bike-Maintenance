import { describe, expect, it } from 'vitest'
import { sectionValue, stravaConnectionLine, stravaIssueLine } from './settingsSectionList'

describe('the phone section list values', () => {
  const loaded = {
    categoryCount: 14,
    serviceTypeCount: 6,
    bikeTypeCount: 3,
    alerts: { notifications_enabled: true, warning_threshold_percent: 5 },
    colorScheme: 'auto' as const,
    email: 'rider@example.com',
  }

  it('shows the counts, the alerts setting, the theme and the email', () => {
    expect(sectionValue('component-categories', loaded)).toBe('14')
    expect(sectionValue('service-types', loaded)).toBe('6')
    expect(sectionValue('bike-types', loaded)).toBe('3')
    expect(sectionValue('service-alerts', loaded)).toBe('On · 5%')
    expect(sectionValue('appearance', loaded)).toBe('System')
    expect(sectionValue('account', loaded)).toBe('rider@example.com')
  })

  it('reads Off, Light and Dark, and a count of 0', () => {
    expect(sectionValue('service-alerts', { alerts: { notifications_enabled: false, warning_threshold_percent: 5 } })).toBe('Off')
    expect(sectionValue('appearance', { colorScheme: 'light' })).toBe('Light')
    expect(sectionValue('appearance', { colorScheme: 'dark' })).toBe('Dark')
    expect(sectionValue('bike-types', { bikeTypeCount: 0 })).toBe('0')
  })

  it('leaves a value out while its query loads, with no email, and on Strava (the card)', () => {
    for (const key of ['component-categories', 'service-types', 'bike-types', 'service-alerts', 'appearance', 'account'] as const) {
      expect(sectionValue(key, {})).toBeNull()
    }
    expect(sectionValue('account', { email: null })).toBeNull()
    expect(sectionValue('strava', loaded)).toBeNull()
  })
})

describe('the Strava card', () => {
  const now = new Date('2026-11-27T12:00:00Z')
  const status = (changes = {}) => ({
    connected: true,
    last_synced_at: '2026-11-27T11:48:00Z',
    attention_count: 0,
    unmapped_gear_count: 0,
    ...changes,
  })

  it('reads the connection', () => {
    expect(stravaConnectionLine(status(), now)).toBe('Connected · synced 12 min ago')
    expect(stravaConnectionLine(status({ last_synced_at: null }), now)).toBe('Connected · not synced yet')
    expect(stravaConnectionLine(status({ connected: false }), now)).toBe('Not connected')
    expect(stravaConnectionLine(undefined, now)).toBeNull()
  })

  it('has an issue line for gear, rides, or both, and none otherwise or when not connected', () => {
    expect(stravaIssueLine(status())).toBeNull()
    expect(stravaIssueLine(status({ unmapped_gear_count: 2 }))).toBe('2 gear need a decision')
    expect(stravaIssueLine(status({ unmapped_gear_count: 1 }))).toBe('1 gear needs a decision')
    expect(stravaIssueLine(status({ attention_count: 7 }))).toBe('7 rides to review')
    expect(stravaIssueLine(status({ attention_count: 1 }))).toBe('1 ride to review')
    expect(stravaIssueLine(status({ unmapped_gear_count: 2, attention_count: 7 }))).toBe('2 gear need a decision · 7 rides to review')
    expect(stravaIssueLine(status({ connected: false, unmapped_gear_count: 2, attention_count: 7 }))).toBeNull()
    expect(stravaIssueLine(undefined)).toBeNull()
  })
})
