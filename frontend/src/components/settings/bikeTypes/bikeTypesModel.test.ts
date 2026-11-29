import { describe, expect, it } from 'vitest'
import {
  NAME_REQUIRED,
  NAME_TAKEN,
  checkAll,
  checkedCount,
  clearAll,
  deleteMessage,
  listSubline,
  nameKeyAction,
  orderedCategories,
  preCheckLabel,
  resolveNameCommit,
  selectBikeType,
  selectionAfterDelete,
  sortBikeTypes,
  toggleCategory,
  trackableCategories,
  uniqueNewName,
  usedBy,
  usedByText,
  validateBikeTypeName,
} from './bikeTypesModel'

let nextId = 1
const bike = (name: string, bike_type_id: number | null, retired_on: string | null = null) => ({ id: nextId++, name, bike_type_id, retired_on })

describe("a bike type's Used by", () => {
  it('names one or two bikes, counts three or more, and says when there are none', () => {
    expect(usedByText(usedBy([bike('Libre CR/DL', 1)], 1))).toBe('Used by Libre CR/DL')
    expect(usedByText(usedBy([bike('Juan Solo', 1), bike('Libre', 1)], 1))).toBe('Used by Juan Solo and Libre')
    expect(usedByText(usedBy([bike('A', 1), bike('B', 1), bike('C', 1)], 1))).toBe('Used by 3 bikes')
    expect(usedByText(usedBy([bike('Juan Solo', 2)], 1))).toBe('No bikes use this type yet')
  })

  it('gives the named bikes so the editor can link them', () => {
    const libre = bike('Libre', 1)
    expect(usedBy([libre, bike('Other', 2)], 1)).toEqual({ kind: 'named', bikes: [libre] })
  })

  it("doesn't count retired bikes", () => {
    expect(usedByText(usedBy([bike('Old MTB', 1, '2025-01-01'), bike('Libre', 1)], 1))).toBe('Used by Libre')
    expect(usedByText(usedBy([bike('Old MTB', 1, '2025-01-01')], 1))).toBe('No bikes use this type yet')
  })
})

describe("the list row's dimmed line", () => {
  it('counts parts, then names one bike, counts several, or says none', () => {
    expect(listSubline(7, [bike('Libre CR/DL', 1)], 1)).toBe('7 parts · Libre CR/DL')
    expect(listSubline(3, [bike('A', 1), bike('B', 1)], 1)).toBe('3 parts · 2 bikes')
    expect(listSubline(9, [], 1)).toBe('9 parts · no bikes yet')
    expect(listSubline(1, [bike('Old', 1, '2025-01-01')], 1)).toBe('1 part · no bikes yet')
  })
})

describe('the category grid', () => {
  const all = ['chain', 'cassette', 'tire_front', 'tire_rear', 'dropper']
  const settings = [
    { category: 'cassette', trackable: false },
    { category: 'dropper', trackable: true },
  ]

  it('shows trackable categories only, in category order', () => {
    expect(trackableCategories(all, settings)).toEqual(['chain', 'tire_front', 'tire_rear', 'dropper'])
  })

  it('counts only the trackable checked ones', () => {
    const trackable = trackableCategories(all, settings)
    expect(checkedCount(['dropper', 'cassette', 'chain'], trackable)).toBe(2)
    expect(preCheckLabel(7, 12)).toBe('Pre-check on setup · 7 of 12')
  })

  it('orders a preset by the app order, unknown ones last', () => {
    expect(orderedCategories(['tire_rear', 'dropper', 'chain'], ['chain', 'cassette', 'tire_rear'])).toEqual(['chain', 'tire_rear', 'dropper'])
  })
})

describe('the list order and the selection', () => {
  const types = sortBikeTypes([
    { id: 3, name: 'road' },
    { id: 1, name: 'Gravel' },
    { id: 2, name: 'Mountain' },
  ])

  it('sorts alphabetically, ignoring case', () => {
    expect(types.map((type) => type.name)).toEqual(['Gravel', 'Mountain', 'road'])
  })

  it('selects the type named by ?type=', () => {
    expect(selectBikeType(types, '2', false)?.id).toBe(2)
    expect(selectBikeType(types, '2', true)?.id).toBe(2)
  })

  it('defaults to the first type on desktop and to none (the list) on a phone', () => {
    expect(selectBikeType(types, null, false)?.id).toBe(1)
    expect(selectBikeType(types, '99', false)?.id).toBe(1)
    expect(selectBikeType(types, null, true)).toBeUndefined()
    expect(selectBikeType(types, '99', true)).toBeUndefined()
    expect(selectBikeType([], null, false)).toBeUndefined()
  })
})

describe("building a PATCH's categories", () => {
  const trackable = ['chain', 'cassette', 'tire_rear']
  // 'dropper' was turned off in Component categories after the preset was made.
  const stored = ['dropper', 'chain']

  it('keeps untracked categories through a toggle', () => {
    expect(toggleCategory(stored, 'cassette')).toEqual(['dropper', 'chain', 'cassette'])
    expect(toggleCategory(stored, 'chain')).toEqual(['dropper'])
  })

  it('Check all adds every trackable one and keeps the untracked ones', () => {
    expect(checkAll(stored, trackable)).toEqual(['dropper', 'chain', 'cassette', 'tire_rear'])
  })

  it('Clear all removes only the trackable ones', () => {
    expect(clearAll(['dropper', 'chain', 'cassette'], trackable)).toEqual(['dropper'])
  })
})

describe('the Name input', () => {
  const types = [
    { id: 1, name: 'Road' },
    { id: 2, name: 'Gravel' },
  ]

  it('needs a name', () => {
    expect(validateBikeTypeName('   ', types, 1)).toBe(NAME_REQUIRED)
  })

  it("rejects another type's name, ignoring case, but allows its own", () => {
    expect(validateBikeTypeName(' gravel ', types, 1)).toBe(NAME_TAKEN)
    expect(validateBikeTypeName('ROAD', types, 1)).toBeNull()
  })

  it('saves a valid, changed, trimmed name on blur or Enter', () => {
    expect(resolveNameCommit(' Endurance ', 'Road', types, 1)).toEqual({ kind: 'save', name: 'Endurance' })
    expect(resolveNameCommit('Road ', 'Road', types, 1)).toEqual({ kind: 'noop' })
    expect(resolveNameCommit('', 'Road', types, 1)).toEqual({ kind: 'invalid', error: NAME_REQUIRED })
    expect(resolveNameCommit('Gravel', 'Road', types, 1)).toEqual({ kind: 'invalid', error: NAME_TAKEN })
  })

  it('commits on Enter and reverts on Escape', () => {
    expect(nameKeyAction('Enter')).toBe('commit')
    expect(nameKeyAction('Escape')).toBe('revert')
    expect(nameKeyAction('a')).toBeNull()
  })
})

describe('adding a type', () => {
  it('picks a placeholder name no other type has, ignoring case', () => {
    expect(uniqueNewName([{ name: 'Road' }])).toBe('New bike type')
    expect(uniqueNewName([{ name: 'new bike type' }, { name: 'New bike type 2' }])).toBe('New bike type 3')
  })
})

describe('deleting a type', () => {
  it('selects the next type, or the previous one when it was last', () => {
    expect(selectionAfterDelete([1, 2, 3], 2)).toBe(3)
    expect(selectionAfterDelete([1, 2, 3], 3)).toBe(2)
    expect(selectionAfterDelete([1, 2, 3], 1)).toBe(2)
    expect(selectionAfterDelete([1], 1)).toBeUndefined()
  })

  it('says which bikes keep their parts and lose the type', () => {
    expect(deleteMessage('Road', [bike('Libre CR/DL', 1)], 1)).toBe('Libre CR/DL uses this type. It keeps its parts and loses the type.')
    expect(deleteMessage('Road', [bike('A', 1), bike('B', 1)], 1)).toBe('A and B use this type. They keep their parts and lose the type.')
    expect(deleteMessage('Road', [bike('A', 1), bike('B', 1), bike('C', 1)], 1)).toBe('3 bikes use this type. They keep their parts and lose the type.')
    expect(deleteMessage('Road', [bike('Old', 1, '2025-01-01')], 1)).toBe('Delete "Road"?')
  })
})
