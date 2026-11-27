import { formatDistance } from '../../../utils/distance'
import { formatShortDate } from '../../../utils/datetime'
import type { StravaGear, StravaIgnoredGear, StravaMappedBike } from '../../../types/models'

type GearRowLike = Pick<StravaGear, 'brand_name' | 'model_name' | 'retired' | 'activity_count' | 'distance_meters' | 'last_activity_on'>

export interface GearChip {
  label: string
  // 'outline' for the Strava state, 'issue' (orange) for resurfaced gear.
  tone: 'outline' | 'issue'
}

export interface GearBands {
  decision: { count: number; rows: StravaGear[] }
  linked: { count: number; rows: StravaMappedBike[] }
  // null hides the band (nothing ignored).
  notTracked: { count: number; rows: StravaIgnoredGear[]; summary: string } | null
}

function rides(count: number): string {
  return `${count.toLocaleString()} ${count === 1 ? 'ride' : 'rides'}`
}

// The Gear tab's three bands, from its three lists: Needs a decision (shown
// even when empty, with its "nothing to decide" line), Linked to a bike,
// and Not tracked -- hidden entirely at 0, with what it leaves out.
export function buildGearBands({
  unmapped,
  mapped,
  ignored,
}: {
  unmapped: StravaGear[]
  mapped: StravaMappedBike[]
  ignored: StravaIgnoredGear[]
}): GearBands {
  const leftOutRides = ignored.reduce((sum, gear) => sum + gear.activity_count, 0)
  const leftOutMeters = ignored.reduce((sum, gear) => sum + gear.distance_meters, 0)

  return {
    decision: { count: unmapped.length, rows: unmapped },
    linked: { count: mapped.length, rows: mapped },
    notTracked:
      ignored.length === 0
        ? null
        : { count: ignored.length, rows: ignored, summary: `${rides(leftOutRides)} · ${formatDistance(leftOutMeters)} left out` },
  }
}

export const NOTHING_TO_DECIDE = 'Nothing to decide. Every Strava bike is linked or set aside.'

// A gear row's chips: its state on Strava, and "New rides since ignored"
// for gear that came back after being set aside.
export function gearChips(gear: Pick<StravaGear, 'retired'> & { resurfaced?: boolean }): GearChip[] {
  const chips: GearChip[] = [{ label: gear.retired ? 'Retired on Strava' : 'Active on Strava', tone: 'outline' }]
  if (gear.resurfaced) chips.push({ label: 'New rides since ignored', tone: 'issue' })
  return chips
}

// "Trek FX 3 · 214 rides · 3,480 km · last ride Nov 24": brand and model
// when Strava has them, the rides and distance, the latest ride.
export function gearLine(gear: GearRowLike, now: Date = new Date()): string {
  const brandModel = [gear.brand_name, gear.model_name].filter(Boolean).join(' ')
  return [
    brandModel || null,
    rides(gear.activity_count),
    formatDistance(gear.distance_meters),
    gear.last_activity_on ? `last ride ${formatShortDate(gear.last_activity_on, now)}` : null,
  ]
    .filter(Boolean)
    .join(' · ')
}

export function notTrackedSince(gear: Pick<StravaIgnoredGear, 'ignored_at'>, now: Date = new Date()): string {
  return `Not tracked since ${formatShortDate(gear.ignored_at, now)}`
}

// Retired gear leads with its two buttons (tracking it as a retired bike is
// the likely answer); active gear leads with the bike select and tucks the
// other two into a ⋯ menu. On a phone every gear shows the buttons.
export function gearActionsLayout(gear: Pick<StravaGear, 'retired'>, phone = false): 'buttons' | 'menu' {
  return gear.retired || phone ? 'buttons' : 'menu'
}

export function linkedRideLine(bike: Pick<StravaMappedBike, 'activity_count' | 'distance_meters'>): string {
  return `${rides(bike.activity_count)} · ${formatDistance(bike.distance_meters)}`
}

// The DOM id of a gear needing a decision, for ?gear=<id>'s scroll.
export function gearRowId(gearId: string): string {
  return `strava-gear-${gearId}`
}
