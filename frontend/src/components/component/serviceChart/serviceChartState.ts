import { createContext, useContext } from 'react'
import type { RequirementDimension, ServiceRequirementHistory } from '../../../types/models'

// The component page's shared chart state (docs/service-requirements.md,
// "Service chart"): which requirement the chart shows, its dimension, the
// Maintenance history filter, and the event hovered on either side. Lives
// on ComponentDetail (a reducer, provided through ServiceChartContext) and
// never in React Query.

export type HistoryFilter = number | 'all'

export interface ServiceChartState {
  // The requirement picked by clicking a row (null: the default, the worst).
  pickedRequirementId: number | null
  // The chart's Distance / Hours / Days choice for that requirement (null:
  // its driving dimension).
  dimensionChoice: RequirementDimension | null
  // The list's filter, picked by hand; null follows the chart's selection.
  filterChoice: HistoryFilter | null
  // Hovered (or tapped, or focused) on the chart or in the list.
  hoveredEventId: number | null
}

export type ServiceChartAction =
  | { type: 'select'; requirementId: number }
  | { type: 'dimension'; dimension: RequirementDimension }
  | { type: 'filter'; filter: HistoryFilter }
  | { type: 'hover'; eventId: number | null }

export const initialServiceChartState: ServiceChartState = {
  pickedRequirementId: null,
  dimensionChoice: null,
  filterChoice: null,
  hoveredEventId: null,
}

// Selecting a row moves the chart and makes the list follow it again;
// picking a filter by hand changes only the list.
export function serviceChartReducer(state: ServiceChartState, action: ServiceChartAction): ServiceChartState {
  switch (action.type) {
    case 'select':
      return { ...state, pickedRequirementId: action.requirementId, dimensionChoice: null, filterChoice: null }
    case 'dimension':
      return { ...state, dimensionChoice: action.dimension }
    case 'filter':
      return { ...state, filterChoice: action.filter }
    case 'hover':
      return state.hoveredEventId === action.eventId ? state : { ...state, hoveredEventId: action.eventId }
  }
}

// The list's filter in force: the hand-picked one while it's still an
// enabled requirement (or All), else the chart's selection (or All when
// nothing is charted).
export function effectiveFilter(
  filterChoice: HistoryFilter | null,
  selectedRequirementId: number | null,
  enabledRequirementIds: readonly number[],
): HistoryFilter {
  if (filterChoice === 'all') return 'all'
  if (filterChoice != null && enabledRequirementIds.includes(filterChoice)) return filterChoice
  return selectedRequirementId ?? 'all'
}

// The events a requirement filter shows: exactly its history payload's
// events (those whose service type is one of its effective satisfiers).
// null while that history loads, meaning show everything.
export function matchingEventIds(history: ServiceRequirementHistory | undefined): Set<number> | null {
  return history ? new Set(history.events.map((event) => event.event_id)) : null
}

export function filterEvents<T extends { id: number }>(events: readonly T[], matching: Set<number> | null): T[] {
  return matching ? events.filter((event) => matching.has(event.id)) : [...events]
}

// A ?event=<id> deep link whose event the current filter hides switches
// the list to All, so the row can be scrolled to and highlighted.
export function deepLinkForcesAll(filter: HistoryFilter, linkedId: number | null, matching: Set<number> | null): boolean {
  return filter !== 'all' && linkedId != null && matching != null && !matching.has(linkedId)
}

export interface ServiceChartContextValue {
  selectedRequirementId: number | null
  filter: HistoryFilter
  dimensionChoice: RequirementDimension | null
  hoveredEventId: number | null
  dispatch: (action: ServiceChartAction) => void
}

export const ServiceChartContext = createContext<ServiceChartContextValue>({
  selectedRequirementId: null,
  filter: 'all',
  dimensionChoice: null,
  hoveredEventId: null,
  dispatch: () => {},
})

export function useServiceChart() {
  return useContext(ServiceChartContext)
}
