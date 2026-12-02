import { SegmentedControl, Tooltip } from '@mantine/core'
import {
  ACTIVITY_CHART_MEASURES,
  BUCKET_LABELS,
  CHART_BUCKET_UNITS,
  MAX_CHART_BUCKETS,
  MEASURES,
  type ActivityChartMeasure,
} from './activityChartModel'
import type { ActivityChartSplit, ChartBucketUnit } from '../../../types/models'

const SPLIT_LABELS: Record<ActivityChartSplit, string> = { bike: 'Bike', indoor: 'Indoor–Outdoor' }

// The Activity chart's Measure, Split and Bars switches (also the home
// weekly chart's, without Bars and with Indoor–Outdoor first). A bucket
// that would make more than MAX_CHART_BUCKETS bars for the range is
// disabled, with a tooltip saying why. On a phone each switch takes a
// full line.
export default function ActivityChartControls({
  measure,
  split,
  splitOrder = ['bike', 'indoor'],
  bucket = null,
  disabled = [],
  onMeasure,
  onSplit,
  onBucket,
  fullWidth,
}: {
  measure: ActivityChartMeasure
  split: ActivityChartSplit
  splitOrder?: ActivityChartSplit[]
  // The bucket the chart shows (the pick, or the auto one); null before
  // the first load.
  bucket?: ChartBucketUnit | null
  disabled?: ChartBucketUnit[]
  onMeasure: (value: ActivityChartMeasure) => void
  onSplit: (value: ActivityChartSplit) => void
  // Without it there's no Bars switch.
  onBucket?: (value: ChartBucketUnit) => void
  fullWidth: boolean
}) {
  return (
    <>
      <SegmentedControl
        size="xs"
        fullWidth={fullWidth}
        w={fullWidth ? '100%' : undefined}
        aria-label="Measure"
        value={measure}
        onChange={(value) => onMeasure(value as ActivityChartMeasure)}
        data={ACTIVITY_CHART_MEASURES.map((value) => ({ value, label: MEASURES[value].label }))}
      />
      <SegmentedControl
        size="xs"
        fullWidth={fullWidth}
        w={fullWidth ? '100%' : undefined}
        aria-label="Split"
        value={split}
        onChange={(value) => onSplit(value as ActivityChartSplit)}
        data={splitOrder.map((value) => ({ value, label: SPLIT_LABELS[value] }))}
      />
      {onBucket && (
        <SegmentedControl
          size="xs"
          fullWidth={fullWidth}
          w={fullWidth ? '100%' : undefined}
          aria-label="Bars"
          value={bucket ?? ''}
          onChange={(value) => onBucket(value as ChartBucketUnit)}
          data={CHART_BUCKET_UNITS.map((unit) => {
            const off = disabled.includes(unit)
            return {
              value: unit,
              disabled: off,
              label: off ? (
                <Tooltip label={`Too many bars for this range (over ${MAX_CHART_BUCKETS})`} withArrow>
                  <span>{BUCKET_LABELS[unit]}</span>
                </Tooltip>
              ) : (
                BUCKET_LABELS[unit]
              ),
            }
          })}
        />
      )}
    </>
  )
}
