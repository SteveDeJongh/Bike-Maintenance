import { describe, expect, it } from 'vitest'
import { stravaTileValues } from './stravaTileValues'

describe('the Strava tiles', () => {
  const status = { attention_with_gear_count: 226, attention_no_gear_count: 7 }

  it('counts linked gear of every Strava bike, gear to decide, gear not tracked and rides to review', () => {
    expect(stravaTileValues({ mappedCount: 5, unmappedCount: 2, ignoredCount: 2, status }).map((t) => [t.label, t.value, t.secondary, t.issue])).toEqual([
      ['Linked gear', 5, 'of 9 Strava bikes', false],
      ['Needs a decision', 2, '226 rides not counted', true],
      ['Not tracked', 2, 'by your choice', false],
      ['Rides to review', 7, 'no bike set on Strava', true],
    ])
  })

  it("doesn't count rides on unmapped gear again in Rides to review", () => {
    const [, decision, , review] = stravaTileValues({ mappedCount: 1, unmappedCount: 1, ignoredCount: 0, status: { attention_with_gear_count: 3, attention_no_gear_count: 0 } })
    expect(decision.secondary).toBe('3 rides not counted')
    expect(review).toMatchObject({ value: 0, issue: false })
  })

  it('flags no issue at 0, and leaves values out while loading', () => {
    const tiles = stravaTileValues({ mappedCount: 1, unmappedCount: 0, ignoredCount: 0, status: { attention_with_gear_count: 1, attention_no_gear_count: 0 } })
    expect(tiles.map((t) => t.issue)).toEqual([false, false, false, false])
    expect(tiles[0].secondary).toBe('of 1 Strava bike')
    expect(tiles[1].secondary).toBe('1 ride not counted')

    const loading = stravaTileValues({ mappedCount: undefined, unmappedCount: undefined, ignoredCount: undefined, status: undefined })
    expect(loading.map((t) => t.value)).toEqual([null, null, null, null])
    expect(loading[0].secondary).toBeNull()
  })
})
