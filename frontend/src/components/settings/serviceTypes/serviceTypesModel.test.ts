import { describe, expect, it } from 'vitest'
import { filterServiceTypes, typeCountLabel, usedByLines } from './serviceTypesModel'
import type { ServiceType } from '../../../types/models'

const type = (id: number, name: string, categories: string[] = [], counts: Partial<ServiceType> = {}): ServiceType => ({
  id,
  name,
  categories,
  requirement_count: 0,
  event_count: 0,
  ...counts,
})

const types = [type(1, 'Wax', ['chain']), type(2, 'Sealant top-up', ['tire_rear', 'tire_front']), type(3, 'Clean'), type(4, 'Bleed', ['brake_pads_front'])]

describe('the Service types filter', () => {
  it('lists every type alphabetically with no filter', () => {
    expect(filterServiceTypes(types, { q: '', category: null }).map((t) => t.name)).toEqual(['Bleed', 'Clean', 'Sealant top-up', 'Wax'])
  })

  it('keeps the types tagged for a category plus universal ones, as the pickers do', () => {
    expect(filterServiceTypes(types, { q: '', category: 'chain' }).map((t) => t.name)).toEqual(['Clean', 'Wax'])
  })

  it('searches the name and the tag labels', () => {
    expect(filterServiceTypes(types, { q: 'seal', category: null }).map((t) => t.name)).toEqual(['Sealant top-up'])
    expect(filterServiceTypes(types, { q: 'chain', category: null }).map((t) => t.name)).toEqual(['Wax'])
    expect(filterServiceTypes(types, { q: 'wax', category: 'tire_rear' })).toEqual([])
  })
})

describe('Used by', () => {
  it('reads events over requirements, or not used', () => {
    expect(usedByLines(type(1, 'Wax', [], { event_count: 28, requirement_count: 1 }))).toEqual({ primary: '28 logged', secondary: 'resets 1 requirement' })
    expect(usedByLines(type(1, 'Wax', [], { event_count: 3 }))).toEqual({ primary: '3 logged', secondary: null })
    expect(usedByLines(type(1, 'Wax', [], { requirement_count: 2 }))).toEqual({ primary: 'resets 2 requirements', secondary: null })
    expect(usedByLines(type(1, 'Wax'))).toBeNull()
    expect(typeCountLabel(14)).toBe('14 types')
    expect(typeCountLabel(1)).toBe('1 type')
  })
})
