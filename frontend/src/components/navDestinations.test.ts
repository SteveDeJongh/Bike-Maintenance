import { describe, expect, it } from 'vitest'
import {
  MORE_DESTINATIONS,
  NAV_DESTINATIONS,
  isDestinationActive,
  moreTabBadgeCount,
  navBadgeCount,
  navBadgeSources,
} from './navDestinations'

const settings = NAV_DESTINATIONS.find((d) => d.path === '/settings')!

describe('the nav config', () => {
  it('has no Strava entry: it lives in Settings, which carries its badge', () => {
    expect(NAV_DESTINATIONS.some((d) => d.path === '/strava' || d.label === 'Strava')).toBe(false)
    expect(MORE_DESTINATIONS.map((d) => d.label)).toEqual(['Maintenance', 'Settings'])
    expect(settings.badge).toBe('stravaAttention')
    expect(NAV_DESTINATIONS.filter((d) => d.badge).map((d) => d.path)).toEqual(['/settings'])
    expect(isDestinationActive(settings, '/settings/strava')).toBe(true)
  })
})

describe('nav badges', () => {
  it('shows the count above 0 and nothing at 0, only on badged destinations', () => {
    expect(navBadgeCount(settings, { stravaAttention: 3 })).toBe(3)
    expect(navBadgeCount(settings, { stravaAttention: 0 })).toBeNull()
    expect(navBadgeCount(NAV_DESTINATIONS[0], { stravaAttention: 3 })).toBeNull()
  })

  it('sums what is behind the More tab (sidebar, More sheet and More tab agree)', () => {
    expect(moreTabBadgeCount({ stravaAttention: 4 })).toBe(4)
    expect(moreTabBadgeCount({ stravaAttention: 0 })).toBeNull()
  })

  it('takes the count from the Strava status, and none when not connected or not loaded', () => {
    expect(navBadgeSources({ connected: true, attention_count: 2 })).toEqual({ stravaAttention: 2 })
    expect(navBadgeSources({ connected: false, attention_count: 2 })).toEqual({ stravaAttention: 0 })
    expect(navBadgeSources(undefined)).toEqual({ stravaAttention: 0 })
    expect(navBadgeCount({ badge: 'stravaAttention' }, navBadgeSources({ connected: false, attention_count: 5 }))).toBeNull()
  })
})
