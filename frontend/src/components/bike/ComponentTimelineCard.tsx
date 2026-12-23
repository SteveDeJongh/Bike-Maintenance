import { useMemo, useState, type CSSProperties } from 'react'
import { Box, Group, Paper, SegmentedControl, Stack, Text } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { useComponentCategorySettings } from '../../api/queries'
import { useAllCategories } from '../../hooks/useAllCategories'
import { writeDeviceChoice } from '../../utils/deviceChoice'
import { formatDistance } from '../../utils/distance'
import { formatShortDate } from '../../utils/datetime'
import { timeTicks } from '../charts/timeAxis'
import { BIKE_TIMELINE_STORAGE_KEYS } from './bikeSectionsModel'
import {
  barAriaLabel,
  barContent,
  buildTimeline,
  legendItems,
  readTimelineView,
  TIMELINE_RANGE_LABELS,
  TIMELINE_RANGES,
  timelineSummary,
  type TimelineBar,
  type TimelineRange,
  type TimelineRow,
} from './componentTimelineModel'
import { swatchVars } from './timelineColors'
import classes from './ComponentTimelineCard.module.css'
import type { BikeDetail, ComponentAssignmentWithStats } from '../../types/models'

const NAME_WIDTH = 120
const ROW_HEIGHT = 32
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
  bike: Pick<BikeDetail, 'component_assignments' | 'bike_component_slots' | 'retired_on'>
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
  const legend = legendItems(timeline.changed)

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
        <SegmentedControl
          size="xs"
          aria-label="Timeline range"
          value={view.range}
          onChange={(value) => setRange(value as TimelineRange)}
          data={TIMELINE_RANGES.map((value) => ({ value, label: TIMELINE_RANGE_LABELS[value] }))}
        />
      </Group>

      <Stack gap={6}>
        {timeline.changed.length === 0 && (
          <Text size="sm" c="dimmed">
            No component changes in this range
          </Text>
        )}
        {timeline.changed.map((row) => (
          <TimelineRowView key={row.key} row={row} trackWidth={trackWidth} now={now} onOpen={open} />
        ))}

        {/* The axis row: its track is measured, and every row's track has the same width. */}
        <Group gap="sm" wrap="nowrap" align="flex-start">
          <Box w={NAME_WIDTH} style={{ flex: 'none' }} />
          <Box ref={trackRef} style={{ flex: 1, minWidth: 0 }}>
            <TimeAxis from={timeline.from} to={timeline.to} width={trackWidth} retiredOn={bike.retired_on} now={now} />
          </Box>
        </Group>
      </Stack>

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

function TimelineRowView({
  row,
  trackWidth,
  now,
  onOpen,
}: {
  row: TimelineRow
  trackWidth: number
  now: Date
  onOpen: (bar: TimelineBar) => void
}) {
  return (
    <Group gap="sm" wrap="nowrap" align="center">
      <Text size="sm" w={NAME_WIDTH} truncate="end" style={{ flex: 'none' }} title={row.title}>
        {row.title}
      </Text>
      <Box className={classes.track} h={ROW_HEIGHT} style={{ flex: 1, minWidth: 0 }}>
        {row.bars.map((bar) => (
          <TimelineBarButton key={bar.assignmentId} row={row} bar={bar} trackWidth={trackWidth} now={now} onOpen={onOpen} />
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
}: {
  row: TimelineRow
  bar: TimelineBar
  trackWidth: number
  now: Date
  onOpen: (bar: TimelineBar) => void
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
