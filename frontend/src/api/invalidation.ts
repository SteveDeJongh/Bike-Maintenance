import type { QueryClient, QueryKey } from '@tanstack/react-query'

// The single map of "what cached data can a write change". Every mutation's
// onSuccess goes through invalidate() with the groups it touches, instead of
// hand-listing query keys -- hand-listed sets drifted apart over time (e.g.
// deleting a maintenance event used to skip the components/alerts/dashboard
// refresh its create/update did).
//
// Groups are deliberately coarse. invalidateQueries only refetches queries
// that are currently mounted (everything else is just marked stale), so
// over-invalidating costs at most a refetch or two at this data scale, while
// under-invalidating shows stale data until a reload. When in doubt, add the
// group.
//
// Keys are prefixes: ['bikes'] covers ['bikes', id], ['strava'] covers
// ['strava', 'status'] / ['strava', 'unmapped_gear'] / etc.
export const INVALIDATION_GROUPS = {
  // Anything that shows a component's computed interval status, distance, or
  // mounted state -- i.e. everything Maintenance::IntervalStatus feeds.
  // Changes whenever rides, events, assignments, or intervals change.
  // The component page's service chart (['service_requirement_history', id])
  // is computed from the same inputs.
  serviceStatus: [['components'], ['bikes'], ['serviceable_components'], ['maintenance_alerts'], ['dashboard'], ['ride_detail'], ['service_requirement_history']],
  // Logged history: the activity feed, the Maintenance page's log, and
  // service session detail views -- plus service types, whose event_count
  // (Settings -> Service types) changes with every logged event.
  // The bike page's component timeline services (['bike_timeline_services', id])
  // are logged history too.
  history: [['activity'], ['maintenance_events'], ['service_sessions'], ['service_types'], ['ride_detail'], ['bike_timeline_services']],
  // Which component is on which bike, and when -- which also decides which
  // installation a timeline service sits on.
  setup: [['component_assignments'], ['bike_timeline_services']],
  // Strava gear lists and status (unmapped/mapped/ignored gear, sync status).
  gear: [['strava']],
  // Ride lists -- the Strava Rides tab, and the activity feed behind the
  // Activity page and each bike's Rides section -- and the ride details
  // modal (GET /strava/rides/:id), which also reads wear (serviceStatus).
  // ['activity'] also covers the Activity chart (['activity', 'chart', ...])
  // and the last-ride lookup, so this group and history refresh them too.
  rides: [['strava_rides'], ['activity'], ['ride_detail']],
  // Category templates and per-component service requirement config --
  // plus service types: adding/switching a satisfier can auto-tag its type
  // with the requirement's category, and changes requirement_count -- and
  // the Maintenance page's log, whose "↺ <requirement>" chips name the
  // requirements each service resets.
  // Requirement and satisfier edits change the service chart's allowances.
  intervals: [['category_service_requirements'], ['component_service_requirements'], ['service_types'], ['maintenance_events'], ['service_requirement_history']],
  // Per-category settings, including brands remembered from component saves
  // (Component#remember_brand).
  // The service chart's warning band uses the category's threshold.
  categorySettings: [['component_category_settings'], ['service_requirement_history']],
  serviceTypes: [['service_types']],
  bikeTypes: [['bike_types']],
  // Alert banners/dashboard flags also depend on these two (see
  // Dashboard::Summary -- dismissed / notifications-off are shown as flags).
  alertVisibility: [['maintenance_alerts'], ['dashboard']],
  notificationSettings: [['notification_settings'], ['service_requirement_history']],
} as const satisfies Record<string, readonly QueryKey[]>

export type InvalidationGroup = keyof typeof INVALIDATION_GROUPS

export function invalidate(queryClient: QueryClient, ...groups: InvalidationGroup[]) {
  const seen = new Set<string>()
  for (const group of groups) {
    for (const key of INVALIDATION_GROUPS[group]) {
      const id = JSON.stringify(key)
      if (seen.has(id)) continue
      seen.add(id)
      queryClient.invalidateQueries({ queryKey: key })
    }
  }
}

// Shared by anything that can move rides between bikes or change ride
// mileage: a completed Strava sync (useStravaSyncRunner) and single/bulk
// ride resync. Moving mileage changes service status everywhere.
export const RIDE_DATA_GROUPS: InvalidationGroup[] = ['gear', 'rides', 'serviceStatus', 'history']

// Bikes own rides (attribution via strava_gear_id), assignments, and service
// sessions (dependent: :destroy) -- creating, editing, or deleting one can
// change nearly everything user-facing.
export const BIKE_CHANGE_GROUPS: InvalidationGroup[] = [...RIDE_DATA_GROUPS, 'setup']
