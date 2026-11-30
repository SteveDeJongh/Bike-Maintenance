import '@mantine/charts/styles.css'
import { useCallback, useEffect, useState } from 'react'
import { LineChart } from '@mantine/charts'
import { Box, Paper, Text } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import { ReferenceArea, ReferenceDot } from 'recharts'
import { timeTicks } from '../../charts/timeAxis'
import { SERVICE_STATUS_COLORS } from '../../../constants'
import { formatDate } from '../../../utils/datetime'
import {
  formatAmount,
  formatAxisValue,
  markerTooltip,
  type ChartDatum,
  type ChartMarker,
  type ChartWindow,
} from './serviceChartModel'
import type { RequirementDimension } from '../../../types/models'

// The service chart's plot (docs/service-requirements.md, "Service chart"),
// lazy-loaded through lazyChart so Recharts stays out of the main bundle.
// Mantine's LineChart draws the line and the stepped, dashed guide; the
// pieces it has no series for are Recharts reference elements passed as
// children: the warning band per cycle (ReferenceArea), off-bike stretches
// (ReferenceArea), service markers and the current point (ReferenceDot
// with a custom shape). Colours are theme variables only.

export const Y_AXIS_WIDTH = 44
const MARGIN = { top: 8, right: 12, bottom: 0, left: 0 }
const STRIP_HEIGHT = 18
const MARKER_SIZE = 6

export interface ServiceChartProps {
  height: number
  data: ChartDatum[]
  window: ChartWindow
  dimension: RequirementDimension
  yMax: number
  bands: { x1: number; x2: number; y1: number; y2: number }[]
  offBike?: { x1: number; x2: number }[]
  // Lifetime only: one band per installation, in a strip above the plot.
  strip?: { id: number; x1: number; x2: number; label: string }[]
  markers: ChartMarker[]
  current: { x: number; y: number; label: string; color: string }
  // The hovered (tapped, focused) event, shared with Maintenance history:
  // set from a marker here or from a list row there.
  activeEventId: number | null
  onActiveEventChange: (eventId: number | null) => void
}

type MarkerAnchor = { eventId: number; cx: number; cy: number }

const PRIMARY = 'var(--mantine-primary-color-filled)'
const color = (name: string, shade: 'filled' | 'text' = 'filled') => `var(--mantine-color-${name}-${shade})`

export default function ServiceChart({
  height,
  data,
  window,
  dimension,
  yMax,
  bands,
  offBike = [],
  strip = [],
  markers,
  current,
  activeEventId,
  onActiveEventChange,
}: ServiceChartProps) {
  const { ref, width } = useElementSize()
  // Where the active marker sits, reported by the marker itself once it's
  // drawn -- so a hover from the list can place the tooltip too.
  const [anchor, setAnchor] = useState<MarkerAnchor | null>(null)
  const reportAnchor = useCallback((eventId: number, cx: number, cy: number) => {
    setAnchor((shown) => (shown?.eventId === eventId && shown.cx === cx && shown.cy === cy ? shown : { eventId, cx, cy }))
  }, [])
  // An event outside the window has no marker: nothing happens.
  const activeMarker = markers.find((marker) => marker.eventId === activeEventId) ?? null
  const plotWidth = Math.max(width - Y_AXIS_WIDTH - MARGIN.left - MARGIN.right, 120)
  const { ticks, format } = timeTicks(window.from, window.to, plotWidth)
  // The strip's bands use the plot's own x-scale.
  const toPx = (x: number) => Y_AXIS_WIDTH + MARGIN.left + ((x - window.from) / Math.max(window.to - window.from, 1)) * plotWidth


  return (
    <Box ref={ref} pos="relative">
      {strip.length > 0 && (
        <Box pos="relative" h={STRIP_HEIGHT} mb={2} aria-label="Installations">
          {strip.map((band) => (
            <Box
              key={band.id}
              title={band.label}
              style={{
                position: 'absolute',
                left: toPx(band.x1),
                width: Math.max(toPx(band.x2) - toPx(band.x1) - 2, 2),
                top: 0,
                bottom: 0,
                borderRadius: 'var(--mantine-radius-xs)',
                background: 'var(--mantine-color-default)',
                border: '1px solid var(--mantine-color-default-border)',
                overflow: 'hidden',
                paddingInline: 4,
              }}
            >
              <Text size="10px" lh={`${STRIP_HEIGHT - 2}px`} c="dimmed" truncate>
                {band.label}
              </Text>
            </Box>
          ))}
        </Box>
      )}
      <LineChart
        h={height}
        data={data}
        dataKey="x"
        curveType="linear"
        withDots={false}
        strokeWidth={2}
        gridAxis="y"
        tickLine="none"
        series={[
          { name: 'allowance', label: 'Due at', color: color(SERVICE_STATUS_COLORS.due), curveType: 'stepAfter', strokeDasharray: '4 4' },
          { name: 'used', label: 'Used', color: PRIMARY },
        ]}
        lineProps={{ isAnimationActive: false }}
        lineChartProps={{ margin: MARGIN }}
        xAxisProps={{
          type: 'number',
          scale: 'time',
          domain: [window.from, window.to],
          allowDataOverflow: true,
          ticks,
          tickFormatter: format,
        }}
        yAxisProps={{ width: Y_AXIS_WIDTH, domain: [0, yMax], tickFormatter: (value: number) => formatAxisValue(value, dimension) }}
        tooltipAnimationDuration={0}
        tooltipProps={{
          content: ({ active: hovering, payload, label }) => {
            const used = payload?.find((item) => item.dataKey === 'used')?.value
            if (!hovering || typeof used !== 'number' || typeof label !== 'number') return null
            return (
              <Paper withBorder shadow="xs" px="xs" py={4} radius="sm">
                <Text size="xs">
                  {formatDate(new Date(label).toISOString())} · {formatAmount(used, dimension)}
                </Text>
              </Paper>
            )
          },
        }}
      >
        {offBike.map((stretch) => (
          <ReferenceArea
            key={`off-${stretch.x1}`}
            x1={stretch.x1}
            x2={stretch.x2}
            ifOverflow="hidden"
            fill="var(--mantine-color-dimmed)"
            fillOpacity={0.1}
            stroke="none"
          />
        ))}
        {bands.map((band) => (
          <ReferenceArea
            key={`band-${band.x1}`}
            {...band}
            ifOverflow="hidden"
            fill={color(SERVICE_STATUS_COLORS.warning)}
            fillOpacity={0.18}
            stroke="none"
          />
        ))}
        {markers.map((marker) => (
          <ReferenceDot
            key={marker.eventId}
            x={marker.x}
            y={0}
            ifOverflow="visible"
            shape={(props: { cx?: number; cy?: number }) => (
              <MarkerShape
                cx={props.cx ?? 0}
                cy={props.cy ?? 0}
                marker={marker}
                dimension={dimension}
                active={marker.eventId === activeEventId}
                onActiveChange={onActiveEventChange}
                onAnchor={reportAnchor}
              />
            )}
          />
        ))}
        <ReferenceDot
          x={current.x}
          y={current.y}
          ifOverflow="visible"
          shape={(props: { cx?: number; cy?: number }) => (
            <g>
              <circle cx={props.cx} cy={props.cy} r={4} fill={PRIMARY} stroke="var(--mantine-color-body)" strokeWidth={2} />
              <text
                x={(props.cx ?? 0) - 8}
                y={(props.cy ?? 0) - 8}
                textAnchor="end"
                fontSize={12}
                fontWeight={600}
                fill={color(current.color, 'text')}
              >
                {current.label}
              </text>
            </g>
          )}
        />
      </LineChart>
      {activeMarker && anchor?.eventId === activeMarker.eventId && (
        <MarkerTooltip
          marker={activeMarker}
          cx={anchor.cx}
          cy={anchor.cy + (strip.length > 0 ? STRIP_HEIGHT + 2 : 0)}
          dimension={dimension}
          width={width}
        />
      )}
    </Box>
  )
}

// A diamond on the x-axis: filled when the service moved the due point,
// hollow when it didn't. Hover, tap or keyboard focus makes it the active
// event (highlighting its Maintenance history row); active, it's larger
// and ringed, and its tooltip shows.
function MarkerShape({
  cx,
  cy,
  marker,
  dimension,
  active,
  onActiveChange,
  onAnchor,
}: {
  cx: number
  cy: number
  marker: ChartMarker
  dimension: RequirementDimension
  active: boolean
  onActiveChange: (eventId: number | null) => void
  onAnchor: (eventId: number, cx: number, cy: number) => void
}) {
  useEffect(() => {
    if (active) onAnchor(marker.eventId, cx, cy)
  }, [active, cx, cy, marker.eventId, onAnchor])

  const tooltip = markerTooltip(marker, dimension)
  const s = active ? MARKER_SIZE + 2 : MARKER_SIZE
  return (
    <g
      tabIndex={0}
      role="img"
      aria-label={[tooltip.title, ...tooltip.lines].join(', ')}
      style={{ cursor: 'pointer', outline: 'none' }}
      onMouseEnter={() => onActiveChange(marker.eventId)}
      onMouseLeave={() => onActiveChange(null)}
      onFocus={() => onActiveChange(marker.eventId)}
      onBlur={() => onActiveChange(null)}
      onClick={() => onActiveChange(active ? null : marker.eventId)}
    >
      {/* A larger invisible target, for fingers. */}
      <rect x={cx - 11} y={cy - 11} width={22} height={22} fill="transparent" />
      {active && <circle cx={cx} cy={cy} r={s + 5} fill="none" stroke={PRIMARY} strokeWidth={1.5} strokeOpacity={0.5} />}
      <path
        d={`M ${cx} ${cy - s} L ${cx + s} ${cy} L ${cx} ${cy + s} L ${cx - s} ${cy} Z`}
        fill={marker.reset ? PRIMARY : 'var(--mantine-color-body)'}
        stroke={PRIMARY}
        strokeWidth={1.5}
      />
    </g>
  )
}

function MarkerTooltip({
  marker,
  cx,
  cy,
  dimension,
  width,
}: {
  marker: ChartMarker
  cx: number
  cy: number
  dimension: RequirementDimension
  width: number
}) {
  const tooltip = markerTooltip(marker, dimension)
  // Keep it inside the chart near the edges.
  const anchor = cx < 90 ? '0%' : cx > width - 90 ? '-100%' : '-50%'
  return (
    <Paper
      withBorder
      shadow="sm"
      px="xs"
      py={6}
      radius="sm"
      style={{
        position: 'absolute',
        left: cx,
        top: cy - 16,
        transform: `translate(${anchor}, -100%)`,
        pointerEvents: 'none',
        zIndex: 2,
        whiteSpace: 'nowrap',
      }}
    >
      <Text size="xs" fw={600}>
        {tooltip.title}
      </Text>
      {tooltip.lines.map((line) => (
        <Text key={line} size="xs" c={line.startsWith("Didn't") ? 'dimmed' : undefined}>
          {line}
        </Text>
      ))}
    </Paper>
  )
}
