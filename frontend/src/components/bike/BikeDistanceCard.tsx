import { useMemo, useState, type ReactNode } from 'react'
import { Anchor, Box, Group, Paper, SegmentedControl, Text } from '@mantine/core'
import { useNavigate } from 'react-router-dom'
import { useActivityChart } from '../../api/queries'
import { useIsMobile } from '../../hooks/useIsMobile'
import { writeDeviceChoice } from '../../utils/deviceChoice'
import ChartPlaceholder from '../charts/ChartPlaceholder'
import { lazyChart } from '../charts/lazyChart'
import { PRIMARY_COLOR } from '../charts/bikeColor'
import { MEASURES } from '../activity/chart/activityChartModel'
import { BIKE_CHART_STORAGE_KEYS } from './bikeSectionsModel'
import {
  BIKE_CHART_MEASURES,
  BIKE_CHART_RANGE_LABELS,
  BIKE_CHART_RANGES,
  bikeBucketUrl,
  bikeChartAverage,
  bikeChartEmptyMessage,
  bikeChartRequest,
  bikeChartSubtitle,
  bikeChartTitle,
  rangeOfResponse,
  readBikeChartView,
  type BikeChartMeasure,
  type BikeChartRange,
} from './bikeDistanceChartModel'
import type { BikeDetail } from '../../types/models'

const ActivityChart = lazyChart(() => import('../activity/chart/ActivityChart'))

// The plot: 220px, 160px on a phone (Activity's sizes).
const PLOT_HEIGHT = 220
const PHONE_PLOT_HEIGHT = 160

// One bike: there's nothing for useBikeColor to tell apart.
const primaryColor = () => PRIMARY_COLOR

// The bike page's distance chart (docs/frontend-ui.md, "Bike page"): this
// bike's riding over time through the Activity chart's endpoint and plot,
// with Measure (Distance / Time / Rides) and Date range (Week / Month /
// Year / All) switches remembered on this device. Clicking a bar opens
// Activity on that day's or month's rides on this bike. The page leaves it
// out for a bike with no rides, so it never fetches for one.
export default function BikeDistanceCard({ bike }: { bike: Pick<BikeDetail, 'id' | 'first_ride_on'> }) {
  const [{ measure, range }, setView] = useState(() => readBikeChartView())
  const navigate = useNavigate()
  const isMobile = useIsMobile()
  const height = isMobile ? PHONE_PLOT_HEIGHT : PLOT_HEIGHT
  const tz = useMemo(() => Intl.DateTimeFormat().resolvedOptions().timeZone, [])
  const now = new Date()
  const { from, to, bucket } = bikeChartRequest(range, bike.first_ride_on, now)
  const { data, isPending, isError, isPlaceholderData, refetch } = useActivityChart({ bikeId: bike.id, from, to, tz, bucket, split: 'bike' })

  function setMeasure(value: BikeChartMeasure) {
    setView((view) => ({ ...view, measure: value }))
    writeDeviceChoice(BIKE_CHART_STORAGE_KEYS.measure, value)
  }

  function setRange(value: BikeChartRange) {
    setView((view) => ({ ...view, range: value }))
    writeDeviceChoice(BIKE_CHART_STORAGE_KEYS.range, value)
  }

  // While a new range loads, the previous chart stays (dimmed), so the
  // title, subtitle and empty text all describe the data shown, not the
  // switch.
  const shownBucket = data?.bucket ?? bucket
  const shownRange = data ? rangeOfResponse(data, bike.first_ride_on, now) : range

  let plot: ReactNode = null
  if (data) {
    plot = (
      <Box h={height} style={{ opacity: isPlaceholderData ? 0.6 : 1, transition: 'opacity 150ms' }}>
        {data.totals.ride_count === 0 ? (
          <Centered>
            <Text size="sm" c="dimmed">
              {bikeChartEmptyMessage(shownRange)}
            </Text>
          </Centered>
        ) : (
          <ActivityChart
            height={height}
            data={data}
            measure={measure}
            colorOf={primaryColor}
            average={bikeChartAverage(data, measure)}
            dimPartial
            valueLabels
            tooltipSeriesRows={false}
            onBucketClick={(clicked) => navigate(bikeBucketUrl(clicked, bike.id, data))}
          />
        )}
      </Box>
    )
  } else if (isPending) {
    plot = <ChartPlaceholder height={height} />
  } else if (isError) {
    plot = (
      <Text size="sm" c="dimmed">
        Couldn't load the chart.{' '}
        <Anchor component="button" size="sm" onClick={() => refetch()}>
          Retry
        </Anchor>
      </Text>
    )
  }

  return (
    <Paper withBorder radius="md" p="md">
      {/* Controls on the right, wrapping under the title when narrow; on a
          phone each switch takes a full line under the title. */}
      <Group justify="space-between" align="flex-start" gap="xs" wrap="wrap" mb="xs">
        <Box miw={0}>
          <Text fw={600} size="sm">
            {bikeChartTitle(measure, shownBucket)}
          </Text>
          <Text size="xs" c="dimmed">
            {data ? bikeChartSubtitle(data, measure, now) : ' '}
          </Text>
        </Box>
        <Group gap="xs" wrap="wrap" w={isMobile ? '100%' : undefined}>
          <SegmentedControl
            size="xs"
            fullWidth={isMobile}
            w={isMobile ? '100%' : undefined}
            aria-label="Measure"
            value={measure}
            onChange={(value) => setMeasure(value as BikeChartMeasure)}
            data={BIKE_CHART_MEASURES.map((value) => ({ value, label: MEASURES[value].label }))}
          />
          <SegmentedControl
            size="xs"
            fullWidth={isMobile}
            w={isMobile ? '100%' : undefined}
            aria-label="Date range"
            value={range}
            onChange={(value) => setRange(value as BikeChartRange)}
            data={BIKE_CHART_RANGES.map((value) => ({ value, label: BIKE_CHART_RANGE_LABELS[value] }))}
          />
        </Group>
      </Group>
      {plot}
    </Paper>
  )
}

function Centered({ children }: { children: ReactNode }) {
  return <Box style={{ height: '100%', display: 'grid', placeItems: 'center' }}>{children}</Box>
}
