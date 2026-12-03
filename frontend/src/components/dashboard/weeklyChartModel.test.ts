import { describe, expect, it } from 'vitest'
import { readWeeklyChartView, weeklyCardMaxHeight, weeklyChartRange, weeklyChartSubtitle, weeklyChartTitle, weeklyPlotHeight } from './weeklyChartModel'
import { DASHBOARD_STORAGE_KEYS } from './dashboardSections'
import { writeDeviceChoice } from '../../utils/deviceChoice'
import type { CollapseStorage } from '../../utils/collapseState'
import type { ActivityChartBucket, ActivityChartResponse } from '../../types/models'

function memoryStorage(entries: Record<string, string> = {}): CollapseStorage {
  const store = new Map(Object.entries(entries))
  return {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => void store.set(key, value),
  }
}

const throwing: CollapseStorage = {
  getItem: () => {
    throw new Error('blocked')
  },
  setItem: () => {
    throw new Error('blocked')
  },
}

describe('readWeeklyChartView', () => {
  it('reads a valid stored measure and split', () => {
    const storage = memoryStorage({
      [DASHBOARD_STORAGE_KEYS.weeklyChartMeasure]: 'climbing',
      [DASHBOARD_STORAGE_KEYS.weeklyChartSplit]: 'bike',
    })
    expect(readWeeklyChartView(storage)).toEqual({ measure: 'climbing', split: 'bike' })
  })

  it('falls back to Distance, Indoor–Outdoor when missing', () => {
    expect(readWeeklyChartView(memoryStorage())).toEqual({ measure: 'distance', split: 'indoor' })
    expect(readWeeklyChartView(null)).toEqual({ measure: 'distance', split: 'indoor' })
  })

  it('falls back on a value that is not a choice, one key at a time', () => {
    const storage = memoryStorage({
      [DASHBOARD_STORAGE_KEYS.weeklyChartMeasure]: 'watts',
      [DASHBOARD_STORAGE_KEYS.weeklyChartSplit]: 'bike',
    })
    expect(readWeeklyChartView(storage)).toEqual({ measure: 'distance', split: 'bike' })
  })

  it('falls back when storage throws, and writing then is harmless', () => {
    expect(readWeeklyChartView(throwing)).toEqual({ measure: 'distance', split: 'indoor' })
    expect(() => writeDeviceChoice(DASHBOARD_STORAGE_KEYS.weeklyChartSplit, 'bike', throwing)).not.toThrow()
  })

  it('reads back what was written', () => {
    const storage = memoryStorage()
    writeDeviceChoice(DASHBOARD_STORAGE_KEYS.weeklyChartMeasure, 'rides', storage)
    expect(readWeeklyChartView(storage).measure).toBe('rides')
  })
})

describe('weeklyChartRange', () => {
  it('is 12 weeks, Monday to today', () => {
    expect(weeklyChartRange(new Date(2026, 11, 2))).toEqual({ from: '2026-09-14', to: '2026-12-02' })
  })
})

describe('header', () => {
  it('titles by measure', () => {
    expect(weeklyChartTitle('distance')).toBe('Weekly distance')
    expect(weeklyChartTitle('time')).toBe('Weekly time')
    expect(weeklyChartTitle('climbing')).toBe('Weekly climbing')
    expect(weeklyChartTitle('rides')).toBe('Weekly rides')
  })

  it('averages over the 11 full weeks, leaving out the partial current one', () => {
    const week = (i: number, km: number, partial = false): ActivityChartBucket => ({
      start: `2026-W${i}`,
      end: '',
      partial,
      values: km > 0 ? { outdoor: { distance_meters: km * 1000, moving_time_seconds: 3600, elevation_gain_meters: 0, ride_count: 2 } } : {},
    })
    const buckets = [...Array.from({ length: 11 }, (_, i) => week(i, i === 4 ? 0 : 214 * (11 / 10))), week(11, 5, true)]
    const data: ActivityChartResponse = {
      bucket: 'week',
      auto_bucket: 'month',
      split: 'indoor',
      from: '2026-09-14',
      to: '2026-12-02',
      range_source: 'explicit',
      series: [
        { key: 'outdoor', label: 'Outdoor', bike_id: null, retired: false },
        { key: 'indoor', label: 'Indoor', bike_id: null, retired: false },
      ],
      buckets,
      totals: { distance_meters: 2_354_000 + 5_000, moving_time_seconds: 0, elevation_gain_meters: 0, ride_count: 21 },
    }
    // 10 weeks of 235.4 km and one empty week: 2,354 km / 11 = 214 km.
    expect(weeklyChartSubtitle(data, 'distance')).toBe('Last 12 weeks · avg 214 km/wk')
    expect(weeklyChartSubtitle(data, 'rides')).toBe('Last 12 weeks · avg 1.8 rides/wk')
  })
})

describe('plot height', () => {
  it('is 220 before the box is measured', () => {
    expect(weeklyPlotHeight(0)).toBe(220)
    expect(weeklyPlotHeight(Number.NaN)).toBe(220)
  })

  it('follows the box between 220 and 420', () => {
    expect(weeklyPlotHeight(180)).toBe(220)
    expect(weeklyPlotHeight(310.4)).toBe(310)
    expect(weeklyPlotHeight(600)).toBe(420)
  })

  it("caps the card at its chrome plus a 420px plot", () => {
    // 330px card with a 220px plot: 110px of header, legend and padding.
    expect(weeklyCardMaxHeight(330, 220)).toBe(530)
    expect(weeklyCardMaxHeight(0, 220)).toBeUndefined()
    expect(weeklyCardMaxHeight(330, 0)).toBeUndefined()
  })
})
