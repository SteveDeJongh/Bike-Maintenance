import type { ComponentType } from 'react'
import {
  IconActivity,
  IconBike,
  IconComponents,
  IconHome,
  IconSettings,
  IconTool,
} from '@tabler/icons-react'

// Loose on purpose -- a @tabler/icons-react icon's real type is a specific
// ForwardRefExoticComponent that won't structurally match another icon's,
// so anything that renders an icon coming from this config (or from
// Layout.tsx's own IconDots "More" tab, which isn't a route) types it as
// this instead.
export type NavIcon = ComponentType<{ size?: number | string; stroke?: number }>

export interface NavDestination {
  path: string
  label: string
  icon: NavIcon
  // Also one of the mobile bottom tab bar's fixed slots (see
  // MOBILE_TAB_ORDER below) -- every other destination lives only in the
  // desktop sidebar and the mobile "More" sheet.
  tab?: boolean
  // A count shown beside it wherever it's listed (navBadgeCount), hidden
  // at 0 -- e.g. Settings carries Strava's rides needing attention.
  badge?: NavBadge
}

export type NavBadge = 'stravaAttention'

// What the badges count, from queries already mounted on every page.
export interface NavBadgeSources {
  stravaAttention: number
}

// A destination's badge: its count, or null with no badge or at 0.
export function navBadgeCount(destination: { badge?: NavBadge }, sources: NavBadgeSources): number | null {
  if (!destination.badge) return null
  const count = sources[destination.badge]
  return count > 0 ? count : null
}

// The one place every top-level destination is defined -- the desktop
// sidebar (Layout.tsx) lists all of them in this order; the mobile tab bar
// uses the `tab: true` ones (see MOBILE_TAB_ORDER for its own order); the
// mobile "More" sheet lists the rest. Adding a page later means adding one
// entry here and deciding whether it's a tab or goes in More.
export const NAV_DESTINATIONS: NavDestination[] = [
  { path: '/', label: 'Home', icon: IconHome, tab: true },
  { path: '/activity', label: 'Activity', icon: IconActivity, tab: true },
  { path: '/bikes', label: 'Bikes', icon: IconBike, tab: true },
  { path: '/components', label: 'Components', icon: IconComponents, tab: true },
  { path: '/maintenance-events', label: 'Maintenance', icon: IconTool },
  // Strava lives in Settings now, so its rides needing attention badge here.
  { path: '/settings', label: 'Settings', icon: IconSettings, badge: 'stravaAttention' },
]

// The mobile tab bar's own left-to-right order -- deliberately not the same
// as the sidebar's (Bikes before Activity): the four pages reached for
// most often, ordered for one-handed thumb reach, with "More" as a fixed
// fifth slot that isn't a route.
export const MOBILE_TAB_ORDER = ['/', '/bikes', '/activity', '/components']

export const TAB_DESTINATIONS: NavDestination[] = MOBILE_TAB_ORDER.map(
  (path) => NAV_DESTINATIONS.find((d) => d.path === path)!,
)

export const MORE_DESTINATIONS: NavDestination[] = NAV_DESTINATIONS.filter((d) => !d.tab)

// The mobile More tab's badge: everything badged behind it, summed (an
// app-icon style count, since those items are hidden in the sheet).
export function moreTabBadgeCount(sources: NavBadgeSources): number | null {
  const total = MORE_DESTINATIONS.reduce((sum, destination) => sum + (navBadgeCount(destination, sources) ?? 0), 0)
  return total > 0 ? total : null
}

// The badge sources from the Strava status query (mounted on every page by
// useSyncCompletionWatcher); nothing until it's loaded, and nothing when
// not connected.
export function navBadgeSources(status: { connected: boolean; attention_count?: number } | undefined): NavBadgeSources {
  return { stravaAttention: status?.connected ? (status.attention_count ?? 0) : 0 }
}

// `/` matches only itself; every other destination matches its own path as
// a prefix, so /bikes/:id and /bikes/:id/setup highlight Bikes,
// /components/:id highlights Components, and /settings/* highlights
// Settings -- one rule for every destination, no per-item overrides.
export function isDestinationActive(destination: NavDestination, pathname: string): boolean {
  return destination.path === '/' ? pathname === '/' : pathname.startsWith(destination.path)
}
