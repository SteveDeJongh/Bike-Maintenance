import { describe, expect, it } from 'vitest'
import {
  deepLinkForcesAll,
  effectiveFilter,
  filterEvents,
  initialServiceChartState,
  matchingEventIds,
  serviceChartReducer,
  type ServiceChartAction,
  type ServiceChartState,
} from './serviceChartState'
import type { ServiceRequirementHistory } from '../../../types/models'

const run = (...actions: ServiceChartAction[]): ServiceChartState =>
  actions.reduce(serviceChartReducer, initialServiceChartState)

// The page's filter in force after some actions, with requirements 1, 2
// and 3 enabled and the chart showing `selected`.
const filterAfter = (state: ServiceChartState, selected: number | null = state.pickedRequirementId ?? 1) =>
  effectiveFilter(state.filterChoice, selected, [1, 2, 3])

describe('the filter follows the chart, not the other way round', () => {
  it('starts on the chart selection', () => {
    expect(filterAfter(initialServiceChartState, 1)).toBe(1)
  })

  it('selecting a row sets the filter to that requirement', () => {
    expect(filterAfter(run({ type: 'select', requirementId: 2 }))).toBe(2)
  })

  it('choosing a requirement by hand changes only the list', () => {
    const state = run({ type: 'select', requirementId: 2 }, { type: 'filter', filter: 3 })
    expect(state.pickedRequirementId).toBe(2)
    expect(filterAfter(state)).toBe(3)
  })

  it('choosing All changes only the list', () => {
    const state = run({ type: 'select', requirementId: 2 }, { type: 'filter', filter: 'all' })
    expect(state.pickedRequirementId).toBe(2)
    expect(filterAfter(state)).toBe('all')
  })

  it('selecting a row again makes the filter follow again', () => {
    const state = run({ type: 'filter', filter: 'all' }, { type: 'select', requirementId: 3 })
    expect(filterAfter(state)).toBe(3)
  })

  it('selecting a row resets the dimension, but not the hover', () => {
    const state = run({ type: 'dimension', dimension: 'days' }, { type: 'hover', eventId: 9 }, { type: 'select', requirementId: 2 })
    expect(state.dimensionChoice).toBeNull()
    expect(state.hoveredEventId).toBe(9)
  })

  it('falls back to the selection when the picked filter is no longer enabled', () => {
    expect(effectiveFilter(4, 1, [1, 2, 3])).toBe(1)
    expect(effectiveFilter(null, null, [])).toBe('all')
  })
})

const history = (eventIds: number[]) =>
  ({ events: eventIds.map((id) => ({ event_id: id })) }) as unknown as ServiceRequirementHistory

describe('filter matching', () => {
  const events = [{ id: 1 }, { id: 2 }, { id: 3 }]

  it("shows exactly the events in the requirement's history payload", () => {
    expect(filterEvents(events, matchingEventIds(history([1, 3]))).map((e) => e.id)).toEqual([1, 3])
  })

  it('shows everything while that history loads', () => {
    expect(matchingEventIds(undefined)).toBeNull()
    expect(filterEvents(events, null)).toHaveLength(3)
  })
})

describe('the ?event=<id> deep link', () => {
  const wax = matchingEventIds(history([1, 3]))

  it('forces All when the filter hides the linked event', () => {
    expect(deepLinkForcesAll(7, 2, wax)).toBe(true)
  })

  it('leaves the filter alone when the event shows, under All, or before history loads', () => {
    expect(deepLinkForcesAll(7, 3, wax)).toBe(false)
    expect(deepLinkForcesAll('all', 2, wax)).toBe(false)
    expect(deepLinkForcesAll(7, 2, null)).toBe(false)
    expect(deepLinkForcesAll(7, null, wax)).toBe(false)
  })
})
