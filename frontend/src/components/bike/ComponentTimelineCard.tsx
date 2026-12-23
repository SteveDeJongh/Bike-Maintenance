import { useMemo, useState, type CSSProperties } from 'react'
import { Box, Button, Group, Paper, SegmentedControl, Stack, Text, UnstyledButton } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { useBikeTimelineServices, useComponentCategorySettings } from '../../api/queries'
import { useAllCategories } from '../../hooks/useAllCategories'
import { writeDeviceChoice } from '../../utils/deviceChoice'
import { formatDistance } from '../../utils/distance'
import { formatShortDate } from '../../utils/datetime'
import { timeTicks } from '../charts/timeAxis'
import { BIKE_TIMELINE_STORAGE_KEYS } from './bikeSectionsModel'
import {
  barAriaLabel,
  barContent,
  barDetail,
  buildTimeline,
  defaultDetailBar,
  findBar,
  legendItems,
  readTimelineView,
  serviceMarkers,
  servicesByAssignment,
  TIMELINE_RANGE_LABELS,
  TIMELINE_RANGES,
  timelineSummary,
  unchangedLead,
  type ServiceMarker,
  type TimelineBar,
  type TimelineRange,
  type TimelineRow,
} from './componentTimelineModel'
import { swatchVars } from './timelineColors'
import classes from './ComponentTimelineCard.module.css'
import type { BikeDetail, ComponentAssignmentWithStats } from '../../types/models'

const NAME_WIDTH = 120
const ROW_HEIGHT = 32
const UNCHANGED_ROW_HEIGHT = 24
const MARKER_SIZE = 7
const MIN_BAR_PX = 4
const BAR_FONT_SIZE = 12

// Text widths at the bars' font, for barContent. One canvas, made once.
let measureContext: CanvasRenderingContext2D | null | undefined
function measureText(text: string): number {
  if (measureContext === undefined) {
    measureContext = typeof document === 'undefined' ? null : document.createElement('canvas').getContext('2d')
    if (measureContext) measureContext.font = `500 ${BAR_FONT_SIZE}px ${getComputedStyle(document.body).fontFamily}`
  }
  return measureContext ? measureContext.measureText(text).width : text.length * BAR_FONT_SIZE * 0.6
}

// The bike page's component timeline (docs/frontend-ui.md, "Bike page"):
// one row per slot with a bar per installation over the chosen range (6 mo,
// 1 yr, All, remembered on this device), changed rows first. Positioned
// elements, not Recharts, so it stays out of the chart bundle. Clicking a
// bar opens its installation (AssignmentDetailModal, through the section's
// onOpenAssignment). The section leaves it out on a phone and for a bike
// with no installations.
export default function ComponentTimelineCard({
  bike,
  onOpenAssignment,
}: {
  bike: Pick<BikeDetail, 'id' | 'component_assignments' | 'bike_component_slots' | 'retired_on'>
  onOpenAssignment: (assignment: ComponentAssignmentWithStats) => void
}) {
  const [view, setView] = useState(() => readTimelineView())
  const [now] = useState(() => new Date())
  const categoryOrder = useAllCategories()
  const { data: settings } = useComponentCategorySettings()
  const rotatingCategories = useMemo(() => new Set((settings ?? []).filter((s) => s.rotates).map((s) => s.category)), [settings])
  const timeline = useMemo(
    () =>
      buildTimeline(
        {
          assignments: bike.component_assignments,
          slots: bike.bike_component_slots,
          categoryOrder,
          rotatingCategories,
          retiredOn: bike.retired_on,
        },
        view.range,
        now,
      ),
    [bike.component_assignments, bike.bike_component_slots, bike.retired_on, categoryOrder, rotatingCategories, view.range, now],
  )
  const { ref: trackRef, width: trackWidth } = useElementSize()
  const assignmentsById = useMemo(() => new Map(bike.component_assignments.map((a) => [a.id, a])), [bike.component_assignments])
  // Services for the markers and the detail strip's count. The card only
  // mounts with the section open, on a tablet or wider.
  const { data: services } = useBikeTimelineServices(bike.id)
  const markers = useMemo(() => serviceMarkers(services ?? [], timeline), [services, timeline])
  const serviceCounts = useMemo(() => servicesByAssignment(services ?? []), [services])
  // Starts folded on every visit: not remembered.
  const [unchangedOpen, setUnchangedOpen] = useState(false)
  // The bar the detail strip describes: the last one pointed at or
  // focused, kept after the pointer leaves; the top row's latest
  // installation until then (or when the range drops the one picked).
  const [pointedId, setPointedId] = useState<number | null>(null)
  const detailBar = (pointedId !== null ? findBar(timeline, pointedId) : null) ?? defaultDetailBar(timeline)

  const visibleRows = unchangedOpen ? [...timeline.changed, ...timeline.unchanged] : timeline.changed
  const legend = legendItems(visibleRows)
  const markerCount = visibleRows.reduce((sum, row) => sum + (markers.get(row.key)?.length ?? 0), 0)
  const rowMarkers = (row: TimelineRow) => (view.services ? markers.get(row.key) ?? [] : [])

  function setServices(on: boolean) {
    setView((current) => ({ ...current, services: on }))
    writeDeviceChoice(BIKE_TIMELINE_STORAGE_KEYS.services, on ? 'on' : 'off')
  }

  function setRange(range: TimelineRange) {
    setView((current) => ({ ...current, range }))
    writeDeviceChoice(BIKE_TIMELINE_STORAGE_KEYS.range, range)
  }

  function open(bar: TimelineBar) {
    const assignment = assignmentsById.get(bar.assignmentId)
    if (assignment) onOpenAssignment(assignment)
  }

  return (
    <Paper withBorder radius="md" p="md">
      <Group justify="space-between" align="flex-start" gap="xs" wrap="wrap" mb="sm">
        <Box miw={0}>
          <Text fw={600} size="sm">
            Component timeline
          </Text>
          <Text size="xs" c="dimmed">
            {timelineSummary(timeline)}
          </Text>
        </Box>
        <Group gap="xs" wrap="wrap">
          <Button
            size="compact-xs"
            radius="xl"
            variant={view.services ? 'light' : 'default'}
            aria-pressed={view.services}
            onClick={() => setServices(!view.services)}
          >
            {view.services ? `Services · ${markerCount.toLocaleString()}` : 'Show services'}
          </Button>
          <SegmentedControl
            size="xs"
            aria-label="Timeline range"
            value={view.range}
            onChange={(value) => setRange(value as TimelineRange)}
            data={TIMELINE_RANGES.map((value) => ({ value, label: TIMELINE_RANGE_LABELS[value] }))}
          />
        </Group>
      </Group>

      <Stack gap={6}>
        {timeline.changed.length === 0 && (
          <Text size="sm" c="dimmed">
            No component changes in this range
          </Text>
        )}
        {timeline.changed.map((row) => (
          <TimelineRowView
            key={row.key}
            row={row}
            trackWidth={trackWidth}
            now={now}
            markers={rowMarkers(row)}
            onOpen={open}
            onPoint={setPointedId}
          />
        ))}

        {timeline.unchanged.length > 0 && (
          <UnstyledButton
            aria-expanded={unchangedOpen}
            onClick={() => setUnchangedOpen((open) => !open)}
            py={4}
            style={{ display: 'flex', gap: 'var(--mantine-spacing-sm)', alignItems: 'baseline', minWidth: 0 }}
          >
            <Text size="sm" fw={500} style={{ flex: 'none' }}>
              {unchangedLead(timeline.unchanged)}
            </Text>
            <Text size="xs" c="dimmed" truncate="end" style={{ flex: 1, minWidth: 0 }}>
              {timeline.unchanged.map((row) => row.title).join(', ')}
            </Text>
            <Text size="sm" c="var(--mantine-primary-color-filled)" style={{ flex: 'none' }}>
              {unchangedOpen ? 'Hide' : 'Show all'}
            </Text>
          </UnstyledButton>
        )}
        {unchangedOpen &&
          timeline.unchanged.map((row) => (
            <TimelineRowView
              key={row.key}
              row={row}
              trackWidth={trackWidth}
              now={now}
              markers={rowMarkers(row)}
              compact
              onOpen={open}
              onPoint={setPointedId}
            />
          ))}

        {/* The axis row: its track is measured, and every row's track has the same width. */}
        <Group gap="sm" wrap="nowrap" align="flex-start">
          <Box w={NAME_WIDTH} style={{ flex: 'none' }} />
          <Box ref={trackRef} style={{ flex: 1, minWidth: 0 }}>
            <TimeAxis from={timeline.from} to={timeline.to} width={trackWidth} retiredOn={bike.retired_on} now={now} />
          </Box>
        </Group>
      </Stack>

      {/* The detail strip: a fixed place, so nothing moves or gets covered.
          It's how a bar too narrow for its label is read. */}
      <Text size="xs" c="dimmed" mt="sm" mih={18} truncate="end">
        {detailBar ? barDetail(detailBar, serviceCounts.get(detailBar.assignmentId) ?? 0, now) : '\u00a0'}
      </Text>

      {legend.length > 0 && (
        <Group gap="md" wrap="wrap" mt="sm" aria-label="Timeline legend">
          {legend.map((item) => (
            <Group key={item.componentId} gap={6} wrap="nowrap">
              <Swatch style={swatchVars(item.colorIndex)} />
              <Text size="xs">{item.label}</Text>
            </Group>
          ))}
          <Group gap={6} wrap="nowrap">
            <Swatch className={classes.grey} />
            <Text size="xs">Everything else</Text>
          </Group>
        </Group>
      )}
    </Paper>
  )
}

function Swatch({ style, className }: { style?: CSSProperties; className?: string }) {
  return <Box component="span" className={className} style={{ ...style, width: 10, height: 10, borderRadius: 2, flex: 'none' }} />
}

// A changed row (32px) or, compact, an unchanged one: 24px and quieter.
function TimelineRowView({
  row,
  trackWidth,
  now,
  markers,
  compact = false,
  onOpen,
  onPoint,
}: {
  row: TimelineRow
  trackWidth: number
  now: Date
  markers: ServiceMarker[]
  compact?: boolean
  onOpen: (bar: TimelineBar) => void
  onPoint: (assignmentId: number) => void
}) {
  return (
    <Group gap="sm" wrap="nowrap" align="center">
      <Text
        size={compact ? 'xs' : 'sm'}
        c={compact ? 'dimmed' : undefined}
        w={NAME_WIDTH}
        truncate="end"
        style={{ flex: 'none' }}
        title={row.title}
      >
        {row.title}
      </Text>
      <Box className={classes.track} h={compact ? UNCHANGED_ROW_HEIGHT : ROW_HEIGHT} style={{ flex: 1, minWidth: 0 }}>
        {row.bars.map((bar) => (
          <TimelineBarButton
            key={bar.assignmentId}
            row={row}
            bar={bar}
            trackWidth={trackWidth}
            now={now}
            onOpen={onOpen}
            onPoint={onPoint}
          />
        ))}
        {/* Decorative: no clicks, hidden from screen readers (the detail
            strip and the component page carry the services). Clusters may
            overlap. */}
        {markers.map((marker) => (
          <Box
            key={marker.id}
            aria-hidden
            pos="absolute"
            style={{
              top: -MARKER_SIZE / 2,
              left: `${marker.leftPct}%`,
              width: MARKER_SIZE,
              height: MARKER_SIZE,
              transform: 'translateX(-50%) rotate(45deg)',
              background: 'var(--mantine-color-text)',
              border: '1px solid var(--mantine-color-body)',
              pointerEvents: 'none',
              zIndex: 2,
            }}
          />
        ))}
      </Box>
    </Group>
  )
}

function TimelineBarButton({
  row,
  bar,
  trackWidth,
  now,
  onOpen,
  onPoint,
}: {
  row: TimelineRow
  bar: TimelineBar
  trackWidth: number
  now: Date
  onOpen: (bar: TimelineBar) => void
  onPoint: (assignmentId: number) => void
}) {
  const px = Math.max((bar.widthPct / 100) * trackWidth, MIN_BAR_PX)
  const distance = formatDistance(bar.distanceMeters)
  const content = trackWidth > 0 ? barContent(px, bar.label, distance, measureText) : 'none'
  const colors = bar.colorIndex === null ? undefined : swatchVars(bar.colorIndex)

  return (
    <button
      type="button"
      className={`${classes.bar} ${bar.colorIndex === null ? classes.grey : ''}`}
      style={{
        ...colors,
        left: `${bar.leftPct}%`,
        width: `max(${bar.widthPct}%, ${MIN_BAR_PX}px)`,
        padding: content === 'none' ? 0 : undefined,
      }}
      aria-label={barAriaLabel(row, bar, now)}
      onClick={() => onOpen(bar)}
      onPointerEnter={() => onPoint(bar.assignmentId)}
      onFocus={() => onPoint(bar.assignmentId)}
    >
      {content !== 'none' && <span>{bar.label}</span>}
      {content === 'both' && <span className={classes.distance}>{distance}</span>}
    </button>
  )
}

// The time axis under the last row: timeTicks' calendar-aligned labels, and
// "Today" (or the retirement date) at the right edge, with any tick too
// close to it dropped.
function TimeAxis({ from, to, width, retiredOn, now }: { from: number; to: number; width: number; retiredOn: string | null; now: Date }) {
  if (width <= 0) return <Box h={18} />
  const { ticks, format } = timeTicks(from, to, width)
  const span = Math.max(to - from, 1)
  const edgeLabel = retiredOn ? formatShortDate(retiredOn, now) : 'Today'
  const shown = ticks.filter((tick) => ((to - tick) / span) * width > 64)

  return (
    <Box pos="relative" h={18} aria-hidden>
      {shown.map((tick) => (
        <Text
          key={tick}
          size="xs"
          c="dimmed"
          pos="absolute"
          top={0}
          style={{ left: `${((tick - from) / span) * 100}%`, transform: 'translateX(-50%)', whiteSpace: 'nowrap' }}
        >
          {format(tick)}
        </Text>
      ))}
      <Text size="xs" c="dimmed" pos="absolute" top={0} right={0} style={{ whiteSpace: 'nowrap' }}>
        {edgeLabel}
      </Text>
    </Box>
  )
}
