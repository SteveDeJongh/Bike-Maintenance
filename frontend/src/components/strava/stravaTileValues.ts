import type { StravaStatus } from '../../types/models'

export interface StravaTile {
  key: 'linked' | 'decision' | 'not_tracked' | 'review'
  label: string
  // null while its query loads.
  value: number | null
  secondary: string | null
  // An issue: the orange value and border.
  issue: boolean
}

function rides(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'ride' : 'rides'}`
}

// Settings → Strava's four tiles. The gear counts are the Gear tab's own
// lists (so the tiles and bands agree); the ride counts are /strava/status'
// needs-attention split. Rides on unmapped gear are tile 2's sub-line, so
// tile 4 counts only rides with no gear on Strava -- the two add up to the
// Rides tab's needs-attention count, never counting a ride twice.
export function stravaTileValues({
  mappedCount,
  unmappedCount,
  ignoredCount,
  status,
}: {
  mappedCount: number | undefined
  unmappedCount: number | undefined
  ignoredCount: number | undefined
  status: Pick<StravaStatus, 'attention_with_gear_count' | 'attention_no_gear_count'> | undefined
}): StravaTile[] {
  const gearLoaded = mappedCount != null && unmappedCount != null && ignoredCount != null
  const totalGear = gearLoaded ? mappedCount + unmappedCount + ignoredCount : null

  return [
    {
      key: 'linked',
      label: 'Linked gear',
      value: mappedCount ?? null,
      secondary: totalGear == null ? null : `of ${totalGear} Strava ${totalGear === 1 ? 'bike' : 'bikes'}`,
      issue: false,
    },
    {
      key: 'decision',
      label: 'Needs a decision',
      value: unmappedCount ?? null,
      secondary: status ? `${rides(status.attention_with_gear_count)} not counted` : null,
      issue: (unmappedCount ?? 0) > 0,
    },
    { key: 'not_tracked', label: 'Not tracked', value: ignoredCount ?? null, secondary: 'by your choice', issue: false },
    {
      key: 'review',
      label: 'Rides to review',
      value: status?.attention_no_gear_count ?? null,
      secondary: 'no bike set on Strava',
      issue: (status?.attention_no_gear_count ?? 0) > 0,
    },
  ]
}
