import { RIDE_STATUS_BADGE } from '../../../constants'
import { formatDistance } from '../../../utils/distance'
import type { StravaRide, StravaStatus } from '../../../types/models'

export type RideStatusFilter = 'attention' | 'ignored' | 'all'
export type RideSort = 'date' | 'distance'
export type RideOrder = 'asc' | 'desc'

type RideLike = Pick<StravaRide, 'attribution' | 'reason' | 'gear'>

// The row's cleanup actions (this page's own -- Log service, Re-sync and
// View on Strava live in RideDetailModal, opened from the row):
// - unmapped gear: Resolve gear › (the Gear tab, that gear highlighted), Ignore;
// - no gear on Strava: Ignore;
// - ride ignored: Un-ignore;
// - gear ignored: "Gear ignored ›", to that gear on the Gear tab.
export type RideAction =
  | { kind: 'resolve_gear'; gearId: string }
  | { kind: 'ignore' }
  | { kind: 'unignore' }
  | { kind: 'gear_ignored'; gearId: string | null }

export function rideActions(ride: RideLike): RideAction[] {
  if (ride.attribution === 'needs_attention') {
    return ride.reason === 'unmapped_gear' && ride.gear
      ? [{ kind: 'resolve_gear', gearId: ride.gear.strava_gear_id }, { kind: 'ignore' }]
      : [{ kind: 'ignore' }]
  }
  if (ride.attribution === 'ignored') {
    return ride.reason === 'ride' ? [{ kind: 'unignore' }] : [{ kind: 'gear_ignored', gearId: ride.gear?.strava_gear_id ?? null }]
  }
  return []
}

// The Why badge: orange for what needs attention, grey for what's set
// aside, teal for an attributed ride (All rides only).
export function whyBadge(ride: Pick<StravaRide, 'reason'>): { label: string; color: string } {
  return RIDE_STATUS_BADGE[ride.reason ?? 'attributed']
}

// Checkboxes on Needs attention (every row) and Ignored (ride-level ignores
// only -- a gear-ignored ride comes back by un-ignoring its gear).
export function showCheckboxes(status: RideStatusFilter): boolean {
  return status !== 'all'
}

export function rowSelectable(status: RideStatusFilter, ride: Pick<StravaRide, 'reason'>): boolean {
  if (status === 'attention') return true
  if (status === 'ignored') return ride.reason === 'ride'
  return false
}

// "Select all 7 that need attention": once every loaded row is selected and
// more exist -- the all_matching path, which is Needs attention's only
// (bulk ignore takes all_matching; un-ignore takes ids).
export function showSelectAllMatching({
  status,
  selectAllMatching,
  allLoadedSelected,
  totalCount,
  loadedCount,
}: {
  status: RideStatusFilter
  selectAllMatching: boolean
  allLoadedSelected: boolean
  totalCount: number
  loadedCount: number
}): boolean {
  return status === 'attention' && !selectAllMatching && allLoadedSelected && totalCount > loadedCount
}

export function selectAllMatchingLabel(totalCount: number): string {
  return `Select all ${totalCount.toLocaleString()} that need attention`
}

export function selectionText({ selectAllMatching, selectedCount, totalCount }: { selectAllMatching: boolean; selectedCount: number; totalCount: number }): string {
  return selectAllMatching ? `All ${totalCount.toLocaleString()} that need attention selected` : `${selectedCount.toLocaleString()} selected`
}

// Resyncing k rides one by one costs k Strava calls; a full refresh costs
// about full_sync_request_estimate whatever k is. Past whichever is smaller
// (MAX_BULK_RESYNC caps it server-side), the bar offers Refresh all rides
// instead of "Resync selected" -- and always for "select all matching",
// which has no bounded id list.
export function resyncThreshold(status: Pick<StravaStatus, 'max_bulk_resync' | 'full_sync_request_estimate'> | undefined): number {
  return status ? Math.min(status.max_bulk_resync, status.full_sync_request_estimate ?? Infinity) : Infinity
}

export function canResyncSelected({ selectAllMatching, selectedCount, threshold }: { selectAllMatching: boolean; selectedCount: number; threshold: number }): boolean {
  return !selectAllMatching && selectedCount > 0 && selectedCount <= threshold
}

// "Showing 7 of 7 · 186 km" -- the distance is every matching ride's.
export function listFooter({ loadedCount, totalCount, totalMeters }: { loadedCount: number; totalCount: number; totalMeters: number }): string {
  return `Showing ${loadedCount.toLocaleString()} of ${totalCount.toLocaleString()} · ${formatDistance(totalMeters)}`
}

export const SORT_OPTIONS: { sort: RideSort; order: RideOrder; label: string }[] = [
  { sort: 'date', order: 'desc', label: 'Date ↓' },
  { sort: 'date', order: 'asc', label: 'Date ↑' },
  { sort: 'distance', order: 'desc', label: 'Distance ↓' },
  { sort: 'distance', order: 'asc', label: 'Distance ↑' },
]

export function sortLabel(sort: RideSort, order: RideOrder): string {
  return SORT_OPTIONS.find((option) => option.sort === sort && option.order === order)!.label
}

export function emptyStateText(status: RideStatusFilter): string {
  if (status === 'attention') return 'Every ride is attributed to a bike'
  if (status === 'ignored') return 'No ignored rides.'
  return 'No rides yet. Use "Sync now" or "Refresh all rides" above.'
}
