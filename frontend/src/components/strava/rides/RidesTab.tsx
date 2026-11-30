import { useMemo, useState } from 'react'
import { Alert, Button, Checkbox, Stack, Text } from '@mantine/core'
import DataList from '../../datalist/DataList'
import { dataListMinWidth, dataListTemplate, fieldMinWidth } from '../../datalist/dataListModel'
import RideDetailModal from '../../ride/RideDetailModal'
import { useBikes, useStravaRides, useTableViewPreference } from '../../../api/queries'
import { useIgnoreRides, useResyncRides, useUnignoreRides } from '../../../api/mutations'
import type { useStravaSyncRunner } from '../../../hooks/useStravaSyncRunner'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { useTableViewPreferences } from '../../../hooks/useTableViewPreferences'
import { DEFAULT_STRAVA_RIDE_COLUMNS, STRAVA_RIDE_COLUMNS, STRAVA_RIDE_COLUMN_LABELS, type StravaRideColumn } from '../../../constants'
import { formatDateTime } from '../../../utils/datetime'
import RideRow from './RideRow'
import RidesSelectionBar from './RidesSelectionBar'
import RidesToolbar from './RidesToolbar'
import RidesViewSheet from './RidesViewSheet'
import { rideFieldAlign } from './stravaRideFields'
import {
  canResyncSelected,
  emptyStateText,
  listFooter,
  resyncThreshold,
  rowSelectable,
  selectAllMatchingLabel,
  selectionText,
  showCheckboxes,
  showSelectAllMatching,
  type RideOrder,
  type RideSort,
  type RideStatusFilter,
} from './ridesTabModel'
import type { TableViewPreferenceData } from '../../../types/models'
import PageLoader from '../../PageLoader'

type FullSyncControls = ReturnType<typeof useStravaSyncRunner>

const DATE_WIDTH = 56
const CHECKBOX_WIDTH = 28
const ACTIONS_WIDTH = 160
const MAIN_WIDTH = 220

// Gates the tab on the strava_rides preference resolving first --
// useTableViewPreferences seeds its state once, on mount. fullSync is the
// page's own useStravaSyncRunner({ full: true }), lifted down rather than
// a second poller for the same action.
export default function RidesTab({ fullSync }: { fullSync: FullSyncControls }) {
  const { data: preferenceData, isPending } = useTableViewPreference('strava_rides')
  if (isPending || !preferenceData) return <PageLoader />
  return <RidesTabInner initialData={preferenceData.data} fullSync={fullSync} />
}

function RidesTabInner({ initialData, fullSync }: { initialData: TableViewPreferenceData; fullSync: FullSyncControls }) {
  const phone = useIsMobile()
  const { sync: triggerFullRefresh, syncing: fullRefreshSyncing, status: stravaStatus } = fullSync
  const [status, setStatus] = useState<RideStatusFilter>('attention')
  const [bikeId, setBikeId] = useState<number | undefined>(undefined)
  const [sort, setSort] = useState<RideSort>('date')
  const [order, setOrder] = useState<RideOrder>('desc')
  const [selectedIds, setSelectedIds] = useState<Set<number>>(new Set())
  const [selectAllMatching, setSelectAllMatching] = useState(false)
  const [rideId, setRideId] = useState<number | null>(null)
  const [viewOpened, setViewOpened] = useState(false)

  // Filters and sort are view parameters, not saved. Changing any clears
  // the selection -- adjusted during render (React's "resetting state when
  // a prop changes" pattern; setState in an effect is a lint error).
  const [prevFilters, setPrevFilters] = useState({ status, bikeId, sort, order })
  if (prevFilters.status !== status || prevFilters.bikeId !== bikeId || prevFilters.sort !== sort || prevFilters.order !== order) {
    setPrevFilters({ status, bikeId, sort, order })
    setSelectedIds(new Set())
    setSelectAllMatching(false)
  }

  // Same strava_rides preference and column keys as the old table, so a
  // saved list carries over; Date and Ride are always shown.
  const { orderedColumns: fields, toggleColumn, reorderColumn, saveError, clearSaveError } = useTableViewPreferences<StravaRideColumn, 'date'>({
    tableKey: 'strava_rides',
    initialData,
    allColumns: STRAVA_RIDE_COLUMNS,
    defaultColumns: DEFAULT_STRAVA_RIDE_COLUMNS,
    sortColumns: ['date'] as const,
    defaultSort: { column: 'date', direction: 'desc' },
  })

  const { data, isPending, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useStravaRides({ status, bikeId, sort, order })
  const { data: bikes } = useBikes()
  const rides = useMemo(() => data?.pages.flatMap((page) => page.rides) ?? [], [data])
  const meta = data?.pages[data.pages.length - 1]?.meta

  const ignoreRides = useIgnoreRides()
  const unignoreRides = useUnignoreRides()
  const resyncRides = useResyncRides()

  const checkboxes = showCheckboxes(status)
  const selectableRides = rides.filter((ride) => rowSelectable(status, ride))
  const allLoadedSelected = selectableRides.length > 0 && selectableRides.every((ride) => selectedIds.has(ride.id))
  const totalCount = meta?.total_count ?? 0
  const threshold = resyncThreshold(stravaStatus)
  const canResync = canResyncSelected({ selectAllMatching, selectedCount: selectedIds.size, threshold })
  const selectionSize = selectAllMatching ? totalCount : selectedIds.size

  function clearSelection() {
    setSelectedIds(new Set())
    setSelectAllMatching(false)
  }

  function toggleAll() {
    if (allLoadedSelected || selectAllMatching) clearSelection()
    else setSelectedIds(new Set(selectableRides.map((ride) => ride.id)))
  }

  function toggleOne(id: number) {
    setSelectAllMatching(false)
    setSelectedIds((prev) => {
      const next = new Set(prev)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  function handleSort(nextSort: RideSort, nextOrder: RideOrder) {
    setSort(nextSort)
    setOrder(nextOrder)
  }

  const fieldWidths = fields.map((field) => fieldMinWidth(STRAVA_RIDE_COLUMN_LABELS[field], field === 'status' ? 130 : 84))
  const leading = checkboxes ? [`${CHECKBOX_WIDTH}px`, `${DATE_WIDTH}px`] : [`${DATE_WIDTH}px`]
  const template = `${dataListTemplate({ leading, main: `minmax(${MAIN_WIDTH}px, 1fr)`, fields: fieldWidths.map((min) => `minmax(${min}px, auto)`) })} minmax(${ACTIONS_WIDTH}px, auto)`
  const minWidth = dataListMinWidth({ leading: checkboxes ? [CHECKBOX_WIDTH, DATE_WIDTH] : [DATE_WIDTH], main: MAIN_WIDTH, fields: [...fieldWidths, ACTIONS_WIDTH] })

  const selecting = selectedIds.size > 0 || selectAllMatching

  const selectionBar = selecting ? (
    <RidesSelectionBar
      status={status}
      text={selectionText({ selectAllMatching, selectedCount: selectedIds.size, totalCount })}
      selectAllLabel={
        showSelectAllMatching({ status, selectAllMatching, allLoadedSelected, totalCount, loadedCount: rides.length }) ? selectAllMatchingLabel(totalCount) : null
      }
      onSelectAll={() => setSelectAllMatching(true)}
      canResync={canResync}
      onResync={() => resyncRides.mutate({ activity_ids: Array.from(selectedIds) }, { onSuccess: clearSelection })}
      resyncing={resyncRides.isPending}
      onFullRefresh={() => {
        clearSelection()
        triggerFullRefresh()
      }}
      fullRefreshing={fullRefreshSyncing}
      stravaStatus={stravaStatus}
      costNote={
        status === 'attention' && !canResync
          ? `Re-syncing ${selectionSize} rides one by one would use ${selectionSize} Strava requests; a full refresh uses about ${stravaStatus?.full_sync_request_estimate ?? '?'} and also picks up any other changes.`
          : null
      }
      onIgnore={() =>
        ignoreRides.mutate(selectAllMatching ? ({ all_matching: true, status: 'attention' } as const) : { activity_ids: Array.from(selectedIds) }, {
          onSuccess: clearSelection,
        })
      }
      ignoring={ignoreRides.isPending}
      onUnignore={() => unignoreRides.mutate({ activity_ids: Array.from(selectedIds) }, { onSuccess: clearSelection })}
      unignoring={unignoreRides.isPending}
      onClear={clearSelection}
      phone={phone}
    />
  ) : null

  return (
    <Stack>
      <RidesToolbar
        status={status}
        onStatus={setStatus}
        counts={meta?.status_counts}
        sort={sort}
        order={order}
        onSort={handleSort}
        fields={fields}
        onToggleField={toggleColumn}
        onReorderField={reorderColumn}
        bikeId={bikeId}
        onBike={setBikeId}
        bikes={bikes}
        phone={phone}
        onOpenView={() => setViewOpened(true)}
      />

      {saveError && (
        <Alert color="red" withCloseButton onClose={clearSaveError}>
          {saveError}
        </Alert>
      )}

      {Boolean(resyncRides.data?.not_attempted_count) && (
        <Alert color="orange" title="Rate limited">
          <Text size="sm">
            {resyncRides.data!.not_attempted_count} ride(s) weren&apos;t attempted
            {resyncRides.data!.retry_at && ` -- try again after ${formatDateTime(resyncRides.data!.retry_at)}`}.
          </Text>
        </Alert>
      )}

      {!phone && selectionBar}

      {isPending && <PageLoader />}
      {isError && (
        <Alert color="red" title="Failed to load rides">
          {error.message}
        </Alert>
      )}

      {!isPending && !isError && rides.length === 0 && (
        <Stack align="center" gap="sm" py="md">
          <Text c="dimmed">{emptyStateText(status)}</Text>
        </Stack>
      )}

      {!isPending && rides.length > 0 && (
        <>
          <DataList template={template} minWidth={minWidth} stacked={phone}>
            {!phone && (
              <div
                style={{
                  gridColumn: '1 / -1',
                  display: 'grid',
                  gridTemplateColumns: 'subgrid',
                  alignItems: 'center',
                  padding: '6px 12px',
                  background: 'var(--mantine-color-default-hover)',
                }}
              >
                {checkboxes && (
                  <Checkbox
                    size="xs"
                    checked={allLoadedSelected || selectAllMatching}
                    indeterminate={!allLoadedSelected && !selectAllMatching && selectedIds.size > 0}
                    onChange={toggleAll}
                    disabled={selectableRides.length === 0}
                    aria-label="Select all loaded rides"
                  />
                )}
                <HeaderLabel>Date</HeaderLabel>
                <HeaderLabel>Ride</HeaderLabel>
                {fields.map((field) => (
                  <HeaderLabel key={field} align={rideFieldAlign(field)}>
                    {STRAVA_RIDE_COLUMN_LABELS[field]}
                  </HeaderLabel>
                ))}
                <span />
              </div>
            )}
            {rides.map((ride) => (
              <RideRow
                key={ride.id}
                ride={ride}
                fields={fields}
                checkbox={checkboxes ? rowSelectable(status, ride) : undefined}
                selected={selectAllMatching || selectedIds.has(ride.id)}
                onToggle={() => toggleOne(ride.id)}
                onOpen={() => setRideId(ride.id)}
                phone={phone}
              />
            ))}
          </DataList>

          <Stack align="center" gap={6}>
            {hasNextPage && (
              <Button variant="default" onClick={() => fetchNextPage()} loading={isFetchingNextPage}>
                Load more
              </Button>
            )}
            {meta && (
              <Text size="sm" c="dimmed">
                {listFooter({ loadedCount: rides.length, totalCount: meta.total_count, totalMeters: meta.total_distance_meters })}
              </Text>
            )}
          </Stack>
        </>
      )}

      {phone && selectionBar}

      <RidesViewSheet opened={viewOpened} onClose={() => setViewOpened(false)} sort={sort} order={order} onSort={handleSort} />
      <RideDetailModal opened={rideId !== null} onClose={() => setRideId(null)} rideId={rideId} />
    </Stack>
  )
}

function HeaderLabel({ children, align = 'left' }: { children: string; align?: 'left' | 'right' }) {
  return (
    <Text size="xs" fw={600} c="dimmed" ta={align} truncate>
      {children}
    </Text>
  )
}
