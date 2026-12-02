import '@mantine/charts/styles.css'
import { useMemo } from 'react'
import { BarChart } from '@mantine/charts'
import { Box, ColorSwatch, Group, Paper, Stack, Text } from '@mantine/core'
import { useElementSize } from '@mantine/hooks'
import {
  axisLabel,
  bucketTotal,
  chartRows,
  MEASURES,
  partialLabel,
  seriesColor,
  seriesLabel,
  spansYears,
  thinTicks,
  tooltipRows,
  tooltipTitle,
  type ActivityChartMeasure,
} from './activityChartModel'
import type { BikeColorOf } from '../../charts/bikeColor'
import type { ActivityChartResponse } from '../../../types/models'

// The Activity chart's plot (docs/rides-and-activity.md, "Activity chart"):
// GET /activity/chart's buckets as stacked bars, one segment per series.
// Lazy-loaded through lazyChart so Recharts stays out of the main bundle.
// It takes the endpoint's payload as is, so any page showing riding over
// time (the bike page, a home card) can render it. Colours come from
// bikeColor and the theme only.

const Y_AXIS_WIDTH = 64
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 }

export interface ActivityChartProps {
  height: number
  data: ActivityChartResponse
  measure: ActivityChartMeasure
  // A bike's colour: useBikeColor().
  colorOf: BikeColorOf
}

export default function ActivityChart({ height, data, measure, colorOf }: ActivityChartProps) {
  const { ref, width } = useElementSize()
  const plotWidth = Math.max(width - Y_AXIS_WIDTH - MARGIN.left - MARGIN.right, 120)
  const rows = useMemo(() => chartRows(data, measure), [data, measure])
  const ticks = thinTicks(data.buckets.length, plotWidth).map((i) => data.buckets[i].start)
  const firstTick = ticks[0]
  const acrossYears = spansYears(data)
  const bucketsByStart = useMemo(() => new Map(data.buckets.map((bucket) => [bucket.start, bucket])), [data])
  const { axis } = MEASURES[measure]

  return (
    <Box ref={ref}>
      <BarChart
        h={height}
        data={rows}
        dataKey="start"
        type="stacked"
        withLegend={false}
        gridAxis="y"
        tickLine="none"
        maxBarWidth={48}
        series={data.series.map((s) => ({ name: s.key, label: seriesLabel(s), color: seriesColor(s, colorOf) }))}
        barProps={{ isAnimationActive: false }}
        barChartProps={{ margin: MARGIN }}
        xAxisProps={{
          ticks,
          interval: 0,
          tickFormatter: (start: string) => axisLabel(start, data.bucket, { withYear: acrossYears && start === firstTick }),
        }}
        yAxisProps={{ width: Y_AXIS_WIDTH, allowDecimals: measure !== 'rides', tickFormatter: (value: number) => axis(value) }}
        tooltipAnimationDuration={0}
        tooltipProps={{
          cursor: { fill: 'var(--mantine-color-default-hover)' },
          content: ({ active, label }) => {
            const bucket = active && typeof label === 'string' ? bucketsByStart.get(label) : undefined
            return bucket ? <BucketTooltip data={data} bucket={bucket} measure={measure} colorOf={colorOf} /> : null
          },
        }}
      />
    </Box>
  )
}

function BucketTooltip({
  data,
  bucket,
  measure,
  colorOf,
}: {
  data: ActivityChartResponse
  bucket: ActivityChartResponse['buckets'][number]
  measure: ActivityChartMeasure
  colorOf: BikeColorOf
}) {
  const rows = tooltipRows(bucket, data.series, measure, colorOf)
  const partial = partialLabel(bucket, data.bucket)
  const { format } = MEASURES[measure]

  return (
    <Paper withBorder shadow="xs" px="sm" py={6} radius="sm" miw={180}>
      <Group justify="space-between" gap="md" wrap="nowrap">
        <Text size="xs" fw={600}>
          {tooltipTitle(bucket, data.bucket)}
          {partial && (
            <Text span size="xs" c="dimmed" fw={400}>
              {' '}
              · {partial}
            </Text>
          )}
        </Text>
        <Text size="xs" fw={600}>
          {format(bucketTotal(bucket, data.series, measure))}
        </Text>
      </Group>
      {rows.length > 0 && (
        <Stack gap={2} mt={4}>
          {rows.map((row) => (
            <Group key={row.key} justify="space-between" gap="md" wrap="nowrap">
              <Group gap={6} wrap="nowrap">
                <ColorSwatch color={row.color} size={10} withShadow={false} />
                <Text size="xs">{row.label}</Text>
              </Group>
              <Text size="xs" c="dimmed">
                {row.formatted}
              </Text>
            </Group>
          ))}
        </Stack>
      )}
    </Paper>
  )
}
