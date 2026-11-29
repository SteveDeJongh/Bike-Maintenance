import { describe, expect, it } from 'vitest'
import { SETTINGS_SECTIONS, settingsBackLink, settingsSection, settingsSectionsByGroup } from './settingsSections'
import { navBadgeCount, navBadgeSources } from '../../components/navDestinations'

describe('the settings sections', () => {
  it('lists every section in order, grouped Sync, Tracking, You', () => {
    expect(settingsSectionsByGroup().map((group) => [group.label, group.sections.map((section) => section.label)])).toEqual([
      ['Sync', ['Strava']],
      ['Tracking', ['Component categories', 'Service types', 'Bike types', 'Service alerts']],
      ['You', ['Appearance', 'Account']],
    ])
    expect(SETTINGS_SECTIONS[0].path).toBe('/settings/strava')
  })

  it('calls the alerts page Service alerts, at /settings/service-alerts', () => {
    expect(settingsSection('service-alerts')).toMatchObject({ label: 'Service alerts', path: '/settings/service-alerts' })
    expect(SETTINGS_SECTIONS.some((section) => /notification/i.test(section.label + section.path))).toBe(false)
  })

  it('gives every section a path under /settings and a description', () => {
    for (const section of SETTINGS_SECTIONS) {
      expect(section.path).toBe(`/settings/${section.key}`)
      expect(section.description.length).toBeGreaterThan(0)
    }
  })

  it("badges only Strava, with the nav's needs-attention count, hidden at 0 and when not connected", () => {
    expect(SETTINGS_SECTIONS.filter((section) => section.badge).map((section) => section.key)).toEqual(['strava'])
    const strava = settingsSection('strava')
    expect(navBadgeCount(strava, navBadgeSources({ connected: true, attention_count: 4 }))).toBe(4)
    expect(navBadgeCount(strava, navBadgeSources({ connected: true, attention_count: 0 }))).toBeNull()
    expect(navBadgeCount(strava, navBadgeSources({ connected: false, attention_count: 4 }))).toBeNull()
  })
})

describe("a phone section's back link", () => {
  it("goes back to the Bike types list from a type's editor", () => {
    expect(settingsBackLink('/settings/bike-types', '?type=4')).toEqual({ to: '/settings/bike-types', label: 'Bike types' })
  })

  it('goes back to Settings from everywhere else', () => {
    expect(settingsBackLink('/settings/bike-types', '')).toEqual({ to: '/settings', label: 'Settings' })
    expect(settingsBackLink('/settings/component-categories', '?type=4')).toEqual({ to: '/settings', label: 'Settings' })
  })
})
