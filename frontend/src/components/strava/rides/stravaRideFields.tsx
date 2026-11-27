import type { ReactNode } from 'react'
import { Anchor, Badge, Text } from '@mantine/core'
import { Link } from 'react-router-dom'
import { SHARED_RIDE_COLUMN_RENDERERS } from '../../ride/rideColumnRenderers'
import { STRAVA_RIDE_COLUMNS, STRAVA_RIDE_COLUMN_LABELS, type StravaRideColumn } from '../../../constants'
import { formatDateTime } from '../../../utils/datetime'
import { formatDistance } from '../../../utils/distance'
import { whyBadge } from './ridesTabModel'
import type { StravaRide } from '../../../types/models'

// The Rides tab's Fields: the strava_rides columns, the same keys a saved
// preference holds (Date and Ride are always shown and aren't fields).
// Defaults: Why, Strava gear, Distance.
export const RIDE_FIELD_OPTIONS = STRAVA_RIDE_COLUMNS.map((column) => ({ key: column, label: STRAVA_RIDE_COLUMN_LABELS[column] }))

// Text columns sit left; the metrics right, like Activity's fields.
const LEFT_ALIGNED: StravaRideColumn[] = ['status', 'gear', 'bike', 'ride_kind', 'activity_type', 'commute', 'counted_toward', 'ignored_at']

export function rideFieldAlign(column: StravaRideColumn): 'left' | 'right' {
  return LEFT_ALIGNED.includes(column) ? 'left' : 'right'
}

const none = (
  <Text size="sm" c="dimmed">
    None
  </Text>
)

export const RIDE_FIELD_RENDERERS: Record<StravaRideColumn, (ride: StravaRide) => ReactNode> = {
  ...SHARED_RIDE_COLUMN_RENDERERS,
  status: (ride) => {
    const badge = whyBadge(ride)
    return (
      <Badge variant="light" color={badge.color} tt="none" size="sm">
        {badge.label}
      </Badge>
    )
  },
  gear: (ride) =>
    ride.gear ? (
      <Text size="sm" truncate>
        {ride.gear.name ?? ride.gear.strava_gear_id}
      </Text>
    ) : (
      none
    ),
  bike: (ride) =>
    ride.bike ? (
      <Anchor component={Link} to={`/bikes/${ride.bike.id}`} size="sm" onClick={(event) => event.stopPropagation()}>
        {ride.bike.name}
      </Anchor>
    ) : (
      none
    ),
  distance_meters: (ride) => (
    <Text size="sm" fw={700}>
      {formatDistance(ride.distance_meters)}
    </Text>
  ),
  ignored_at: (ride) => (ride.ignored_at ? formatDateTime(ride.ignored_at) : '—'),
}
