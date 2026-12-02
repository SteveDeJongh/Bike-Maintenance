import { useState } from 'react'
import { Anchor, Box, Button, ColorSwatch, Group, Paper, Stack, Text } from '@mantine/core'
import { IconChartBar } from '@tabler/icons-react'
import { useActivityChart } from '../../../api/queries'
import { useCollapsed } from '../../../hooks/useCollapsed'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { MOBILE_TAP_TARGET_STYLE } from '../../../utils/touchTarget'
import ChartPlaceholder from '../../charts/ChartPlaceholder'
import { lazyChart } from '../../charts/lazyChart'
import { useBikeColor } from '../../charts/useBikeColor'
import { ACTIVITY_SECTION_STORAGE_KEYS } from '../activitySections'
import ActivityChartControls from './ActivityChartControls'
import {
  chartSubtitle,
  chartTitle,
  disabledBuckets,
  effectiveBucket,
  legendItems,
  type ActivityChartMeasure,
  type BucketChoice,
} from './activityChartModel'
import type { ActivityChartSplit } from '../../../types/models'

const ActivityChart = lazyChart(() => import('./ActivityChart'))

export interface ActivityChartFilters {
  bikeId?: number
  componentId?: number
  q?: string
  from?: string
  to?: string
  tz: string
}

// The Activity page's chart card (docs/rides-and-activity.md, "Activity
// chart"), between the toolbar and the list: the same rides as the summary
// tiles, per day, week or month, stacked by bike or indoor/outdoor. "Hide"
// folds it to a one-line bar, remembered per device; the chart is fetched
// only while it shows. Clicking a bike in the legend sets the page's Bike
// filter. The measure and split are saved (useActivityFilters); the
// bucket starts on the server's auto pick and goes back to it when the
// date filter changes.
export default function ActivityChartCard({
  filters,
  measure,
  split,
  onMeasure,
  onSplit,
  onBikeFilter,
}: {
  filters: ActivityChartFilters
  measure: ActivityChartMeasure
  split: ActivityChartSplit
  onMeasure: (value: ActivityChartMeasure) => void
  onSplit: (value: ActivityChartSplit) => void
  onBikeFilter: (bikeId: number | undefined) => void
}) {
  const [bucketChoice, setBucketChoice] = useState<BucketChoice | null>(null)
  const bucket = effectiveBucket(bucketChoice, filters.from, filters.to)
  const [hidden, toggleHidden] = useCollapsed(ACTIVITY_SECTION_STORAGE_KEYS.chart)
  const isMobile = useIsMobile()
  const colorOf = useBikeColor()
  const height = isMobile ? 160 : 220
  const { data, isPending, isError, isPlaceholderData, refetch } = useActivityChart(
    { ...filters, bucket, split },
    { enabled: !hidden },
  )

  if (hidden) {
    return (
      <Paper withBorder radius="md" px="md" py={6}>
        <Group justify="space-between">
          <Text size="xs" c="dimmed">
            {chartTitle(measure, split)}: chart hidden
          </Text>
          <Button
            size="compact-xs"
            variant="subtle"
            leftSection={<IconChartBar size={14} />}
            onClick={toggleHidden}
            style={isMobile ? MOBILE_TAP_TARGET_STYLE : undefined}
          >
            Show chart
          </Button>
        </Group>
      </Paper>
    )
  }

  const legend = data ? legendItems(data.series, split, filters.bikeId, colorOf) : null
  const tap = isMobile ? MOBILE_TAP_TARGET_STYLE : undefined
  const controls = (
    <ActivityChartControls
      measure={measure}
      split={split}
      bucket={data?.bucket ?? null}
      disabled={data ? disabledBuckets(data.from, data.to) : []}
      onMeasure={onMeasure}
      onSplit={onSplit}
      onBucket={(unit) => setBucketChoice({ unit, from: filters.from, to: filters.to })}
      fullWidth={isMobile}
    />
  )
  const hideButton = (
    <Button size="compact-xs" variant="subtle" color="gray" onClick={toggleHidden} style={tap}>
      Hide
    </Button>
  )

  return (
    <Paper withBorder radius="md" px={isMobile ? 'sm' : 'md'} py="sm">
      <Stack gap="xs">
        {/* On a phone, Hide sits beside the title and the switches take
            a full line each underneath; from sm up they share one row. */}
        <Group justify="space-between" align="flex-start" gap="xs" wrap={isMobile ? 'nowrap' : 'wrap'}>
          <Box miw={0}>
            <Text fw={600} size="sm">
              {chartTitle(measure, split)}
            </Text>
            <Text size="xs" c="dimmed">
              {data ? chartSubtitle(data, measure) : '\u00a0'}
            </Text>
          </Box>
          {isMobile ? (
            hideButton
          ) : (
            <Group gap="xs" wrap="wrap">
              {controls}
              {hideButton}
            </Group>
          )}
        </Group>
        {isMobile && <Stack gap={6}>{controls}</Stack>}

        {data ? (
          <Box style={{ opacity: isPlaceholderData ? 0.6 : 1, transition: 'opacity 150ms' }}>
            {data.totals.ride_count === 0 ? (
              <Box h={height} style={{ display: 'grid', placeItems: 'center' }}>
                <Text size="sm" c="dimmed">
                  No rides in this range
                </Text>
              </Box>
            ) : (
              <ActivityChart height={height} data={data} measure={measure} colorOf={colorOf} />
            )}
          </Box>
        ) : isPending ? (
          <ChartPlaceholder height={height} />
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

        {legend && (legend.items.length > 0 || legend.showAllBikes) && (
          <Group gap="xs" wrap="wrap" aria-label="Chart legend">
            {legend.items.map((item) => {
              const swatch = <ColorSwatch color={item.color} size={10} withShadow={false} />
              return item.filterBikeId != null ? (
                <Button
                  key={item.key}
                  size="compact-xs"
                  variant="subtle"
                  color="gray"
                  c="var(--mantine-color-text)"
                  fw={400}
                  leftSection={swatch}
                  onClick={() => onBikeFilter(item.filterBikeId ?? undefined)}
                  title={`Show only ${item.label}`}
                  style={tap}
                >
                  {item.label}
                </Button>
              ) : (
                <Group key={item.key} gap={6} wrap="nowrap" px={6}>
                  {swatch}
                  <Text size="xs">{item.label}</Text>
                </Group>
              )
            })}
            {legend.showAllBikes && (
              <Button size="compact-xs" variant="subtle" onClick={() => onBikeFilter(undefined)} style={tap}>
                Show all bikes
              </Button>
            )}
          </Group>
        )}
      </Stack>
    </Paper>
  )
}
