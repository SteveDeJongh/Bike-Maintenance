import { useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Anchor, Box, ColorSwatch, Group, Paper, Text } from '@mantine/core'
import { useElementSize, useMergedRef } from '@mantine/hooks'
import { useNavigate } from 'react-router-dom'
import { useActivityChart } from '../../api/queries'
import { useIsMobile } from '../../hooks/useIsMobile'
import { writeDeviceChoice } from '../../utils/deviceChoice'
import ChartPlaceholder from '../charts/ChartPlaceholder'
import { lazyChart } from '../charts/lazyChart'
import { useBikeColor } from '../charts/useBikeColor'
import ActivityChartControls from '../activity/chart/ActivityChartControls'
import { bucketActivityUrl, legendItems, type ActivityChartMeasure } from '../activity/chart/activityChartModel'
import { DASHBOARD_STORAGE_KEYS } from './dashboardSections'
import {
  readWeeklyChartView,
  WEEKLY_SPLIT_ORDER,
  weeklyCardMaxHeight,
  WEEKLY_CHART_MIN_HEIGHT,
  weeklyChartRange,
  weeklyChartSubtitle,
  weeklyChartTitle,
  weeklyPlotHeight,
} from './weeklyChartModel'
import type { ActivityChartSplit } from '../../types/models'

const ActivityChart = lazyChart(() => import('../activity/chart/ActivityChart'))

// Home's "Weekly distance" card (docs/dashboard.md, "Weekly chart"): the
// last 12 weeks of rides as stacked bars, through the Activity chart's
// endpoint and plot with no filters. Clicking a week opens Activity on
// that week's rides (and the bike, when the click was on a bike). Measure
// and split are remembered on this device. Not on a phone (below sm): it
// renders nothing and fetches nothing there, for now.
//
// Height: a flex column (header, plot box, legend) whose plot box takes
// any extra height the row gives it -- beside a taller Up next -- from
// 220px up to 420px. The box is measured and the chart, placeholder and
// empty/error states all get that number (BarChart needs real pixels).
// The card's max-height (everything but the plot, plus 420px) stops it
// stretching further.
export default function WeeklyChartCard({ style }: { style?: CSSProperties }) {
  const [{ measure, split }, setView] = useState(() => readWeeklyChartView())
  const isMobile = useIsMobile()
  const navigate = useNavigate()
  const colorOf = useBikeColor()
  const tz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])
  const { from, to } = weeklyChartRange()
  const { data, isPending, isError, isPlaceholderData, refetch } = useActivityChart(
    { from, to, tz, bucket: 'week', split },
    { enabled: !isMobile },
  )

  const plotEl = useRef<HTMLDivElement>(null)
  const cardEl = useRef<HTMLDivElement>(null)
  const { ref: plotSizeRef, height: plotBoxHeight } = useElementSize<HTMLDivElement>()
  const { ref: cardSizeRef, height: cardContentHeight } = useElementSize<HTMLDivElement>()
  const plotRef = useMergedRef(plotEl, plotSizeRef)
  const cardRef = useMergedRef(cardEl, cardSizeRef)
  const [maxHeight, setMaxHeight] = useState<number | undefined>(undefined)
  // Card minus plot box, by their border-box heights, re-read whenever
  // either resizes (the header wrapping, the legend arriving).
  useLayoutEffect(() => {
    if (!cardEl.current || !plotEl.current) return
    setMaxHeight(weeklyCardMaxHeight(cardEl.current.offsetHeight, plotEl.current.offsetHeight))
  }, [cardContentHeight, plotBoxHeight])
  const height = weeklyPlotHeight(plotBoxHeight)

  if (isMobile) return null

  function setMeasure(value: ActivityChartMeasure) {
    setView((view) => ({ ...view, measure: value }))
    writeDeviceChoice(DASHBOARD_STORAGE_KEYS.weeklyChartMeasure, value)
  }

  function setSplit(value: ActivityChartSplit) {
    setView((view) => ({ ...view, split: value }))
    writeDeviceChoice(DASHBOARD_STORAGE_KEYS.weeklyChartSplit, value)
  }

  const legend = data ? legendItems(data.series, split, undefined, colorOf).items : []

  let plot: ReactNode = null
  if (data) {
    plot = (
      <Box h={height} style={{ opacity: isPlaceholderData ? 0.6 : 1, transition: 'opacity 150ms' }}>
        {data.totals.ride_count === 0 ? (
          <Centered>
            <Text size="sm" c="dimmed">
              No rides in the last {data.buckets.length} weeks
            </Text>
          </Centered>
        ) : (
          <ActivityChart
            height={height}
            data={data}
            measure={measure}
            colorOf={colorOf}
            onBucketClick={(bucket, seriesKey) => navigate(bucketActivityUrl(bucket, seriesKey, data))}
          />
        )}
      </Box>
    )
  } else if (isPending) {
    plot = <ChartPlaceholder height={height} />
  } else if (isError) {
    plot = (
      <Centered>
        <Text size="sm" c="dimmed">
          Couldn't load the chart.{' '}
          <Anchor component="button" size="sm" onClick={() => refetch()}>
            Retry
          </Anchor>
        </Text>
      </Centered>
    )
  }

  return (
    <Paper
      ref={cardRef}
      withBorder
      radius="md"
      p="md"
      style={{ ...style, display: 'flex', flexDirection: 'column', gap: 'var(--mantine-spacing-xs)', maxHeight }}
    >
      {/* Controls on the right, wrapping under the title when narrow. */}
      <Group justify="space-between" align="flex-start" gap="xs" wrap="wrap">
        <Box miw={0}>
          <Text fw={600} size="sm">
            {weeklyChartTitle(measure)}
          </Text>
          <Text size="xs" c="dimmed">
            {data ? weeklyChartSubtitle(data, measure) : '\u00a0'}
          </Text>
        </Box>
        <Group gap="xs" wrap="wrap">
          <ActivityChartControls
            measure={measure}
            split={split}
            splitOrder={WEEKLY_SPLIT_ORDER}
            onMeasure={setMeasure}
            onSplit={setSplit}
            fullWidth={false}
          />
        </Group>
      </Group>

      {/* The plot box: at least 220px, growing with the row. Its content
          is absolutely placed, so the chart never props the box open --
          only the row's height and the minimum size it. No max-height of
          its own: the card's max-height caps it at 420px (a capped box
          would leave a gap inside the card that read as header). */}
      <Box ref={plotRef} style={{ flex: '1 1 0', minHeight: WEEKLY_CHART_MIN_HEIGHT, position: 'relative' }}>
        <Box style={{ position: 'absolute', inset: 0 }}>{plot}</Box>
      </Box>

      {/* Plain swatches: home has no Bike filter for a legend click to set. */}
      {legend.length > 0 && (
        <Group gap="sm" wrap="wrap" aria-label="Chart legend">
          {legend.map((item) => (
            <Group key={item.key} gap={6} wrap="nowrap">
              <ColorSwatch color={item.color} size={10} withShadow={false} />
              <Text size="xs">{item.label}</Text>
            </Group>
          ))}
        </Group>
      )}
    </Paper>
  )
}

function Centered({ children }: { children: ReactNode }) {
  return <Box style={{ height: '100%', display: 'grid', placeItems: 'center' }}>{children}</Box>
}
