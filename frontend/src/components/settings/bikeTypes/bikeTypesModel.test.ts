import { describe, expect, it } from 'vitest'
import { bikeTypeUsedBy, orderedCategories, preChecksLabel } from './bikeTypesModel'

const bike = (name: string, bike_type_id: number | null, retired_on: string | null = null) => ({ name, bike_type_id, retired_on })

describe("a bike type's Used by", () => {
  it('names one or two bikes, counts three or more, and says when there are none', () => {
    expect(bikeTypeUsedBy([bike('Juan Solo', 1)], 1)).toBe('Used by Juan Solo')
    expect(bikeTypeUsedBy([bike('Juan Solo', 1), bike('Libre', 1)], 1)).toBe('Used by Juan Solo and Libre')
    expect(bikeTypeUsedBy([bike('A', 1), bike('B', 1), bike('C', 1)], 1)).toBe('Used by 3 bikes')
    expect(bikeTypeUsedBy([bike('Juan Solo', 2)], 1)).toBe('No bikes yet')
  })

  it("doesn't count retired bikes", () => {
    expect(bikeTypeUsedBy([bike('Old MTB', 1, '2025-01-01'), bike('Libre', 1)], 1)).toBe('Used by Libre')
    expect(bikeTypeUsedBy([bike('Old MTB', 1, '2025-01-01')], 1)).toBe('No bikes yet')
  })
})

describe('the pre-checked categories', () => {
  it('follow the app order, custom ones last, and are counted', () => {
    expect(orderedCategories(['tire_rear', 'dropper', 'chain'], ['chain', 'cassette', 'tire_rear'])).toEqual(['chain', 'tire_rear', 'dropper'])
    expect(preChecksLabel(8)).toBe('Pre-checks 8 categories')
    expect(preChecksLabel(1)).toBe('Pre-checks 1 category')
  })
})
