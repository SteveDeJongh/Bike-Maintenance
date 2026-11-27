import { describe, expect, it } from 'vitest'
import {
  canResyncSelected,
  emptyStateText,
  listFooter,
  resyncThreshold,
  rideActions,
  rowSelectable,
  selectAllMatchingLabel,
  selectionText,
  showSelectAllMatching,
  sortLabel,
  whyBadge,
} from './ridesTabModel'

const gear = { strava_gear_id: 'b1', name: 'Commuter' }

describe("a ride's actions", () => {
  it('resolves unmapped gear or ignores; ignores a ride with no gear', () => {
    expect(rideActions({ attribution: 'needs_attention', reason: 'unmapped_gear', gear })).toEqual([{ kind: 'resolve_gear', gearId: 'b1' }, { kind: 'ignore' }])
    expect(rideActions({ attribution: 'needs_attention', reason: 'no_gear', gear: null })).toEqual([{ kind: 'ignore' }])
  })

  it('un-ignores a ride-level ignore, and points a gear-level one at its gear', () => {
    expect(rideActions({ attribution: 'ignored', reason: 'ride', gear: null })).toEqual([{ kind: 'unignore' }])
    expect(rideActions({ attribution: 'ignored', reason: 'gear', gear })).toEqual([{ kind: 'gear_ignored', gearId: 'b1' }])
  })

  it('has none for an attributed ride', () => {
    expect(rideActions({ attribution: 'attributed', reason: null, gear })).toEqual([])
  })

  it('badges why: orange for attention, grey for set aside', () => {
    expect(whyBadge({ reason: 'unmapped_gear' })).toEqual({ label: 'Unmapped gear', color: 'orange' })
    expect(whyBadge({ reason: 'no_gear' })).toEqual({ label: 'No gear on Strava', color: 'orange' })
    expect(whyBadge({ reason: 'ride' })).toEqual({ label: 'Ignored', color: 'gray' })
    expect(whyBadge({ reason: 'gear' })).toEqual({ label: 'Gear ignored', color: 'gray' })
  })
})

describe('selection', () => {
  it('selects every row needing attention, and only ride-level ignores on Ignored', () => {
    expect(rowSelectable('attention', { reason: 'no_gear' })).toBe(true)
    expect(rowSelectable('ignored', { reason: 'ride' })).toBe(true)
    expect(rowSelectable('ignored', { reason: 'gear' })).toBe(false)
    expect(rowSelectable('all', { reason: 'no_gear' })).toBe(false)
  })

  it('reads the bar, and offers select-all once every loaded row is selected and more exist', () => {
    expect(selectionText({ selectAllMatching: false, selectedCount: 2, totalCount: 7 })).toBe('2 selected')
    expect(selectionText({ selectAllMatching: true, selectedCount: 2, totalCount: 7 })).toBe('All 7 that need attention selected')
    expect(selectAllMatchingLabel(7)).toBe('Select all 7 that need attention')

    const base = { status: 'attention' as const, selectAllMatching: false, allLoadedSelected: true, totalCount: 7, loadedCount: 5 }
    expect(showSelectAllMatching(base)).toBe(true)
    expect(showSelectAllMatching({ ...base, allLoadedSelected: false })).toBe(false)
    expect(showSelectAllMatching({ ...base, loadedCount: 7 })).toBe(false)
    expect(showSelectAllMatching({ ...base, selectAllMatching: true })).toBe(false)
    expect(showSelectAllMatching({ ...base, status: 'ignored' })).toBe(false)
  })

  it('resyncs a small selection, and routes a large one or select-all to a full refresh', () => {
    const threshold = resyncThreshold({ max_bulk_resync: 25, full_sync_request_estimate: 10 })
    expect(threshold).toBe(10)
    expect(resyncThreshold({ max_bulk_resync: 25, full_sync_request_estimate: null })).toBe(25)
    expect(canResyncSelected({ selectAllMatching: false, selectedCount: 10, threshold })).toBe(true)
    expect(canResyncSelected({ selectAllMatching: false, selectedCount: 11, threshold })).toBe(false)
    expect(canResyncSelected({ selectAllMatching: true, selectedCount: 2, threshold })).toBe(false)
  })
})

describe('the list', () => {
  it('reads the footer, the sort and the empty states', () => {
    expect(listFooter({ loadedCount: 7, totalCount: 7, totalMeters: 186_000 })).toBe('Showing 7 of 7 · 186 km')
    expect(sortLabel('date', 'desc')).toBe('Date ↓')
    expect(sortLabel('distance', 'asc')).toBe('Distance ↑')
    expect(emptyStateText('attention')).toBe('Every ride is attributed to a bike')
    expect(emptyStateText('ignored')).toBe('No ignored rides.')
  })
})
