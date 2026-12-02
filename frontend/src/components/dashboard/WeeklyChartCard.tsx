import { useMemo, useState, type CSSProperties } from 'react'
import { Anchor, Box, ColorSwatch, Group, Paper, Stack, Text } from '@mantine/core'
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
  weeklyChartRange,
  weeklyChartSubtitle,
  weeklyChartTitle,
} from './weeklyChartModel'
import type { ActivityChartSplit } from '../../types/models'

const ActivityChart = lazyChart(() => import('../activity/chart/ActivityChart'))

const HEIGHT = 220

// Home's "Weekly distance" card (docs/dashboard.md, "Weekly chart"): the
// last 12 weeks of rides as stacked bars, through the Activity chart's
// endpoint and plot with no filters. Clicking a week opens Activity on
// that week's rides (and the bike, when the click was on a bike). Measure
// and split are remembered on this device. Not on a phone (below sm): it
// renders nothing and fetches nothing there, for now.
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

  return (
    <Paper withBorder radius="md" p="md" style={style}>
      <Stack gap="xs">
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

        {data ? (
          <Box style={{ opacity: isPlaceholderData ? 0.6 : 1, transition: 'opacity 150ms' }}>
            {data.totals.ride_count === 0 ? (
              <Box h={HEIGHT} style={{ display: 'grid', placeItems: 'center' }}>
                <Text size="sm" c="dimmed">
                  No rides in the last {data.buckets.length} weeks
                </Text>
              </Box>
            ) : (
              <ActivityChart
                height={HEIGHT}
                data={data}
                measure={measure}
                colorOf={colorOf}
                onBucketClick={(bucket, seriesKey) => navigate(bucketActivityUrl(bucket, seriesKey, data))}
              />
            )}
          </Box>
        ) : isPending ? (
          <ChartPlaceholder height={HEIGHT} />
        ) : (
          isError && (
            <Text size="sm" c="dimmed">
              Couldn't load the chart.{' '}
              <Anchor component="button" size="sm" onClick={() => refetch()}>
                Retry
              </Anchor>
            </Text>
          )
        )}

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
      </Stack>
    </Paper>
  )
}
