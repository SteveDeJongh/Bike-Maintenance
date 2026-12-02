import { describe, expect, it } from 'vitest'
import { BIKE_PALETTE, bikeColor, NO_BIKE_COLOR, OTHER_BIKES_COLOR } from './bikeColor'

// Ids like a real account's: global ids, several landing on the same
// slot of 8 (6, 14 and 30).
const bikeIds = [30, 6, 14, 29, 34, 33]

describe('bikeColor', () => {
  it("gives each of a user's bikes its own colour, by its place among them", () => {
    const colours = bikeIds.map((id) => bikeColor(id, bikeIds))
    expect(new Set(colours).size).toBe(bikeIds.length)
    expect(bikeColor(6, bikeIds)).toBe(BIKE_PALETTE[0])
    expect(bikeColor(14, bikeIds)).toBe(BIKE_PALETTE[1])
  })

  it('gives a bike the same colour whatever else is in range or filtered out', () => {
    const before = bikeColor(29, bikeIds)
    expect(bikeColor(29, [...bikeIds].reverse())).toBe(before)
    expect(bikeColor(29, bikeIds)).toBe(before)
  })

  it("doesn't move existing colours when a bike is added", () => {
    const withNew = [...bikeIds, 51]
    for (const id of bikeIds) expect(bikeColor(id, withNew)).toBe(bikeColor(id, bikeIds))
  })

  it('falls back to the id before the bike list is known', () => {
    expect(bikeColor(42)).toBe(BIKE_PALETTE[42 % BIKE_PALETTE.length])
    expect(bikeColor(42, [1, 2])).toBe(BIKE_PALETTE[42 % BIKE_PALETTE.length])
  })

  it('only uses theme variables, never grey or the accent greens', () => {
    for (const colour of BIKE_PALETTE) {
      expect(colour).toMatch(/^var\(--mantine-color-[a-z]+-\d\)$/)
      expect(colour).not.toMatch(/gray|green|lime|teal|radar/)
    }
    expect(BIKE_PALETTE).not.toContain(NO_BIKE_COLOR)
    expect(BIKE_PALETTE).not.toContain(OTHER_BIKES_COLOR)
  })
})
