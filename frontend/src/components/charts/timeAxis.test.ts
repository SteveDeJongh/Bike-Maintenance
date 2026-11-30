import { describe, expect, it } from 'vitest'
import { timeTicks } from './timeAxis'

const at = (y: number, m: number, d: number) => new Date(y, m - 1, d).getTime()

describe('timeTicks', () => {
  it('uses day steps on local midnights for a short span', () => {
    const { ticks } = timeTicks(at(2026, 3, 1) + 3600_000, at(2026, 3, 6), 600)
    expect(ticks).toEqual([at(2026, 3, 2), at(2026, 3, 3), at(2026, 3, 4), at(2026, 3, 5), at(2026, 3, 6)])
  })

  it('never fits more ticks than the width allows', () => {
    const { ticks } = timeTicks(at(2025, 1, 1), at(2026, 11, 30), 300)
    expect(ticks.length).toBeLessThanOrEqual(Math.floor(300 / 72))
    expect(ticks.length).toBeGreaterThan(0)
  })

  it('aligns month steps to month starts divisible by the step', () => {
    const { ticks } = timeTicks(at(2025, 2, 10), at(2026, 2, 1), 360)
    for (const tick of ticks) {
      const date = new Date(tick)
      expect(date.getDate()).toBe(1)
      expect(date.getMonth() % 3).toBe(0)
    }
  })

  it('labels years on a multi-year span', () => {
    const { ticks, format } = timeTicks(at(2020, 6, 1), at(2026, 6, 1), 300)
    expect(ticks.map(format)).toEqual(ticks.map((t) => String(new Date(t).getFullYear())))
  })
})
