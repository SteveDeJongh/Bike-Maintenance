import { formatRelativeTimeShort } from '../../utils/datetime'
import type { SettingsSectionKey } from './settingsSections'

// What the phone Settings list shows on each row's right. Each source is
// undefined until its query has loaded (the row then shows no value), and
// every one is already cached or a small per-user list (docs/frontend-ui.md,
// "Layout and navigation").
export interface SectionValueSources {
  categoryCount?: number
  serviceTypeCount?: number
  bikeTypeCount?: number
  alerts?: { notifications_enabled: boolean; warning_threshold_percent: number }
  colorScheme?: 'light' | 'dark' | 'auto'
  email?: string | null
}

const COLOR_SCHEME_LABELS = { auto: 'System', light: 'Light', dark: 'Dark' } as const

// A row's value, or null for none. Strava has no row value: it's the
// featured card, with its own connection and issue lines.
export function sectionValue(key: SettingsSectionKey, sources: SectionValueSources): string | null {
  switch (key) {
    case 'component-categories':
      return countValue(sources.categoryCount)
    case 'service-types':
      return countValue(sources.serviceTypeCount)
    case 'bike-types':
      return countValue(sources.bikeTypeCount)
    case 'service-alerts':
      if (!sources.alerts) return null
      return sources.alerts.notifications_enabled ? `On · ${sources.alerts.warning_threshold_percent}%` : 'Off'
    case 'appearance':
      return sources.colorScheme ? COLOR_SCHEME_LABELS[sources.colorScheme] : null
    case 'account':
      return sources.email || null
    case 'strava':
      return null
  }
}

function countValue(count: number | undefined): string | null {
  return count == null ? null : String(count)
}

interface StravaCardStatus {
  connected: boolean
  last_synced_at: string | null
  attention_count: number
  unmapped_gear_count: number
}

// The Strava card's connection line; null while the status loads.
export function stravaConnectionLine(status: StravaCardStatus | undefined, now: Date = new Date()): string | null {
  if (!status) return null
  if (!status.connected) return 'Not connected'
  return status.last_synced_at ? `Connected · synced ${formatRelativeTimeShort(status.last_synced_at, now)}` : 'Connected · not synced yet'
}

// The Strava card's orange issue line: gear needing a decision and rides to
// review, whichever there are; null with neither, or when not connected.
export function stravaIssueLine(status: StravaCardStatus | undefined): string | null {
  if (!status?.connected) return null
  const parts: string[] = []
  if (status.unmapped_gear_count > 0) parts.push(`${status.unmapped_gear_count} gear need${status.unmapped_gear_count === 1 ? 's' : ''} a decision`)
  if (status.attention_count > 0) parts.push(`${status.attention_count} ride${status.attention_count === 1 ? '' : 's'} to review`)
  return parts.length > 0 ? parts.join(' · ') : null
}
