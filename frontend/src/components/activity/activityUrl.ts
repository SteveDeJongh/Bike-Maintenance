import { ACTIVITY_UI_KINDS } from '../../constants'
import type { ActivityUiKind } from '../../types/models'

// Activity's link-in filters: /activity?bike_id=12&kinds=ride&from=2026-11-23&to=2026-11-29.
// The page reads them once, on mount, as starting values (a link's kinds
// aren't saved to the preference unless a pill is then toggled; from/to
// start a custom date range).
export interface ActivityUrlFilters {
  bikeId?: number
  kinds?: ActivityUiKind[]
  // Local dates, YYYY-MM-DD, inclusive. Both or neither.
  from?: string
  to?: string
}

export function activityUrl({ bikeId, kinds, from, to }: ActivityUrlFilters): string {
  const params = new URLSearchParams()
  if (bikeId != null) params.set('bike_id', String(bikeId))
  if (kinds && kinds.length > 0) params.set('kinds', kinds.join(','))
  if (from && to) {
    params.set('from', from)
    params.set('to', to)
  }
  const query = params.toString()
  return query ? `/activity?${query}` : '/activity'
}

// A real calendar date written YYYY-MM-DD (2026-02-30 isn't).
export function isIsoDate(value: string | null | undefined): value is string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false
  const [year, month, day] = value.split('-').map(Number)
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

// The reverse, ignoring anything malformed (a non-numeric bike id, unknown
// kinds); no usable kinds means "use the saved ones". A date range needs
// both ends, each a real date, from on or before to; otherwise it's
// dropped (no date filter).
export function parseActivityUrl(params: URLSearchParams): ActivityUrlFilters {
  const bikeId = Number(params.get('bike_id'))
  const kinds = (params.get('kinds') ?? '')
    .split(',')
    .filter((kind): kind is ActivityUiKind => (ACTIVITY_UI_KINDS as readonly string[]).includes(kind))
  const from = params.get('from')
  const to = params.get('to')
  const range = isIsoDate(from) && isIsoDate(to) && from <= to ? { from, to } : {}

  return {
    bikeId: Number.isInteger(bikeId) && bikeId > 0 ? bikeId : undefined,
    kinds: kinds.length > 0 ? [...new Set(kinds)] : undefined,
    ...range,
  }
}
