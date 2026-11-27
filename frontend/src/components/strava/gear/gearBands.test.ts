import { describe, expect, it } from 'vitest'
import { buildGearBands, gearActionsLayout, gearChips, gearLine, linkedRideLine, notTrackedSince } from './gearBands'
import type { StravaGear, StravaIgnoredGear, StravaMappedBike } from '../../../types/models'

const now = new Date('2026-11-27T12:00:00Z')

const gear = (changes: Partial<StravaGear> = {}): StravaGear => ({
  gear_id: 'b1',
  name: 'Commuter',
  brand_name: 'Trek',
  model_name: 'FX 3',
  retired: false,
  activity_count: 214,
  distance_meters: 3_480_000,
  last_activity_on: '2026-11-24',
  resurfaced: false,
  ...changes,
})

const ignored = (changes: Partial<StravaIgnoredGear> = {}): StravaIgnoredGear => ({
  ...gear(),
  gear_id: 'b9',
  ignored_at: '2026-10-02T10:00:00Z',
  ...changes,
})

const mapped: StravaMappedBike = {
  bike_id: 1,
  bike_name: 'Libre CR/DL',
  gear_id: 'b2',
  name: 'Libre',
  brand_name: null,
  model_name: null,
  retired: false,
  activity_count: 1204,
  distance_meters: 18_420_000,
}

describe('the gear bands', () => {
  it('builds Needs a decision, Linked and Not tracked with what it leaves out', () => {
    const bands = buildGearBands({
      unmapped: [gear()],
      mapped: [mapped],
      ignored: [ignored({ activity_count: 400 }), ignored({ gear_id: 'b10', activity_count: 12, distance_meters: 1_000_000 })],
    })
    expect(bands.decision.count).toBe(1)
    expect(bands.linked.count).toBe(1)
    expect(bands.notTracked).toMatchObject({ count: 2, summary: '412 rides · 4,480 km left out' })
  })

  it('keeps an empty Needs a decision band, and hides Not tracked at 0', () => {
    const bands = buildGearBands({ unmapped: [], mapped: [mapped], ignored: [] })
    expect(bands.decision).toEqual({ count: 0, rows: [] })
    expect(bands.notTracked).toBeNull()
  })

  it('chips the Strava state, and resurfaced gear', () => {
    expect(gearChips(gear())).toEqual([{ label: 'Active on Strava', tone: 'outline' }])
    expect(gearChips(gear({ retired: true, resurfaced: true }))).toEqual([
      { label: 'Retired on Strava', tone: 'outline' },
      { label: 'New rides since ignored', tone: 'issue' },
    ])
  })

  it('reads the gear line, the linked line and the not-tracked date', () => {
    expect(gearLine(gear(), now)).toBe('Trek FX 3 · 214 rides · 3,480 km · last ride Nov 24')
    expect(gearLine(gear({ brand_name: null, model_name: null, activity_count: 1, last_activity_on: null }), now)).toBe('1 ride · 3,480 km')
    expect(linkedRideLine(mapped)).toBe('1,204 rides · 18,420 km')
    expect(notTrackedSince(ignored(), now)).toBe('Not tracked since Oct 2')
  })

  it('leads retired gear with buttons, active gear with a menu, and every gear on a phone with buttons', () => {
    expect(gearActionsLayout(gear({ retired: true }))).toBe('buttons')
    expect(gearActionsLayout(gear())).toBe('menu')
    expect(gearActionsLayout(gear(), true)).toBe('buttons')
  })
})
