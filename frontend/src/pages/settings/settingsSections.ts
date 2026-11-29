import {
  IconBell,
  IconBike,
  IconBrandStrava,
  IconCategory,
  IconCircleHalf2,
  IconTool,
  IconUser,
} from '@tabler/icons-react'
import type { NavBadge, NavIcon } from '../../components/navDestinations'

export type SettingsGroupKey = 'sync' | 'tracking' | 'you'

export type SettingsSectionKey =
  | 'strava'
  | 'component-categories'
  | 'service-types'
  | 'bike-types'
  | 'service-alerts'
  | 'appearance'
  | 'account'

export interface SettingsSection {
  key: SettingsSectionKey
  path: string
  label: string
  icon: NavIcon
  group: SettingsGroupKey
  // A nav badge key (navBadgeCount), the same source as the main nav's
  // Settings badge -- hidden at 0.
  badge?: NavBadge
  // The dimmed line under the section's header (SettingsPageHeader).
  description: string
}

export const SETTINGS_TAGLINE = 'Strava, how parts are tracked, and your account'

export const SETTINGS_GROUPS: { key: SettingsGroupKey; label: string }[] = [
  { key: 'sync', label: 'Sync' },
  { key: 'tracking', label: 'Tracking' },
  { key: 'you', label: 'You' },
]

// The one place Settings' sections are defined (like navDestinations.ts for
// the main nav): the desktop section menu, the phone section list and each
// page's header all read it, in this order. The first is where /settings
// lands on desktop.
export const SETTINGS_SECTIONS: SettingsSection[] = [
  {
    key: 'strava',
    path: '/settings/strava',
    label: 'Strava',
    icon: IconBrandStrava,
    group: 'sync',
    badge: 'stravaAttention',
    description: 'The connection, syncing, and which Strava bike is which bike here',
  },
  {
    key: 'component-categories',
    path: '/settings/component-categories',
    label: 'Component categories',
    icon: IconCategory,
    group: 'tracking',
    description: 'What gets tracked on a bike, and the service each kind of part needs',
  },
  {
    key: 'service-types',
    path: '/settings/service-types',
    label: 'Service types',
    icon: IconTool,
    group: 'tracking',
    description: 'The kinds of service you log. Tag one with categories to show it only on those parts.',
  },
  {
    key: 'bike-types',
    path: '/settings/bike-types',
    label: 'Bike types',
    icon: IconBike,
    group: 'tracking',
    description: 'Presets that pre-check the right parts when you set up a new bike',
  },
  {
    key: 'service-alerts',
    path: '/settings/service-alerts',
    label: 'Service alerts',
    icon: IconBell,
    group: 'tracking',
    description: "When a part's service is due or nearly due, an alert shows on that bike's and part's page",
  },
  {
    key: 'appearance',
    path: '/settings/appearance',
    label: 'Appearance',
    icon: IconCircleHalf2,
    group: 'you',
    description: 'How the app looks on this device',
  },
  {
    key: 'account',
    path: '/settings/account',
    label: 'Account',
    icon: IconUser,
    group: 'you',
    description: 'Your profile, password and the ways you sign in',
  },
]

export function settingsSection(key: SettingsSectionKey): SettingsSection {
  return SETTINGS_SECTIONS.find((section) => section.key === key)!
}

// Each group with its sections, in config order; empty groups dropped.
export function settingsSectionsByGroup(
  sections: SettingsSection[] = SETTINGS_SECTIONS,
): { key: SettingsGroupKey; label: string; sections: SettingsSection[] }[] {
  return SETTINGS_GROUPS.map((group) => ({ ...group, sections: sections.filter((section) => section.group === group.key) })).filter(
    (group) => group.sections.length > 0,
  )
}

// The phone's back link above a section. Bike types' editor
// (/settings/bike-types?type=<id>) is a second screen, so it goes back to
// the list; everything else goes back to the section list at /settings.
export function settingsBackLink(pathname: string, search: string): { to: string; label: string } {
  const bikeTypes = settingsSection('bike-types').path
  if (pathname.replace(/\/$/, '') === bikeTypes && new URLSearchParams(search).has('type')) return { to: bikeTypes, label: 'Bike types' }
  return { to: '/settings', label: 'Settings' }
}
