import "@mantine/charts/styles.css";
import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { BarChart } from "@mantine/charts";
import { Rectangle, useActiveTooltipLabel, type LabelProps, type RectangleProps } from "recharts";
import { Box, ColorSwatch, Group, Paper, Stack, Text } from "@mantine/core";
import { useElementSize } from "@mantine/hooks";
import {
  axisLabel,
  barValueLabel,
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
  valueLabelsFit,
  type ActivityChartMeasure,
} from "./activityChartModel";
import type { BikeColorOf } from "../../charts/bikeColor";
import type {
  ActivityChartBucket,
  ActivityChartResponse,
} from "../../../types/models";

// The Activity chart's plot (docs/rides-and-activity.md, "Activity chart"):
// GET /activity/chart's buckets as stacked bars, one segment per series.
// Lazy-loaded through lazyChart so Recharts stays out of the main bundle.
// It takes the endpoint's payload as is, so any page showing riding over
// time (the bike page, a home card) can render it. Colours come from
// bikeColor and the theme only.

const Y_AXIS_WIDTH = 64;
const MARGIN = { top: 8, right: 8, bottom: 0, left: 0 };
// Room above the tallest bar for its value, and to the right of the plot
// for the average's "avg 520 km", so neither sits on the bars.
const VALUE_LABEL_TOP = 22;
const AVERAGE_LABEL_WIDTH = 88;
// The current partial bucket's bar, when dimPartial is set.
const PARTIAL_OPACITY = 0.45;
// Text over the plot gets a halo in the page's colour, so a value or the
// average's label stays readable where it crosses the dashed line.
const HALO = {
  stroke: "var(--mantine-color-body)",
  strokeWidth: 3,
  strokeLinejoin: "round" as const,
  paintOrder: "stroke",
};

export interface ActivityChartProps {
  height: number;
  data: ActivityChartResponse;
  measure: ActivityChartMeasure;
  // A bike's colour: useBikeColor().
  colorOf: BikeColorOf;
  // Clicking a bar (or pressing Enter on the focused chart) calls this with
  // its bucket and the clicked segment's series key (null when the click
  // or key wasn't on a segment). Without it, bars aren't clickable.
  onBucketClick?: (
    bucket: ActivityChartBucket,
    seriesKey: string | null,
  ) => void;
  // The rest are optional and for a single-series chart (the bike page's);
  // Activity and Home pass none of them.
  // A dashed, dimmed line at this value, with "avg 520 km" at its right end.
  average?: number | null;
  // Draws partial buckets (the current month) lighter.
  dimPartial?: boolean;
  // Each bar's value above it ("780") in place of the y-axis, when the bars
  // are wide enough for it (valueLabelsFit); otherwise the y-axis as usual.
  valueLabels?: boolean;
  // false leaves the series rows out of the tooltip (one series would only
  // repeat the total).
  tooltipSeriesRows?: boolean;
}

export default function ActivityChart({
  height,
  data,
  measure,
  colorOf,
  onBucketClick,
  average = null,
  dimPartial = false,
  valueLabels = false,
  tooltipSeriesRows = true,
}: ActivityChartProps) {
  const { ref, width } = useElementSize();
  const marginRight = average != null ? AVERAGE_LABEL_WIDTH : MARGIN.right;
  const innerWidth = width - MARGIN.left - marginRight;
  const labelsShown =
    valueLabels && valueLabelsFit(innerWidth, data.buckets.length);
  const margin = {
    ...MARGIN,
    right: marginRight,
    top: labelsShown ? VALUE_LABEL_TOP : MARGIN.top,
  };
  const plotWidth = Math.max(
    innerWidth - (labelsShown ? 0 : Y_AXIS_WIDTH),
    120,
  );
  const rows = useMemo(() => chartRows(data, measure), [data, measure]);
  const ticks = thinTicks(data.buckets.length, plotWidth).map(
    (i) => data.buckets[i].start,
  );
  const firstTick = ticks[0];
  const acrossYears = spansYears(data);
  const bucketsByStart = useMemo(
    () => new Map(data.buckets.map((bucket) => [bucket.start, bucket])),
    [data],
  );
  const { axis, format } = MEASURES[measure];

  function renderValueLabel({ x, y, width: barWidth, value }: LabelProps) {
    const text = barValueLabel(Number(value), measure, data.bucket);
    if (!text) return null;
    return (
      <text
        x={Number(x) + Number(barWidth) / 2}
        y={Number(y) - 6}
        textAnchor="middle"
        fontSize={11}
        fill="var(--mantine-color-dimmed)"
        {...HALO}
      >
        {text}
      </text>
    );
  }

  function renderBar(shapeProps: RectangleProps & { payload?: { start?: string } }) {
    const start = shapeProps.payload?.start;
    const partial = start ? bucketsByStart.get(start)?.partial : false;
    return (
      <Rectangle
        {...shapeProps}
        fillOpacity={partial ? PARTIAL_OPACITY : shapeProps.fillOpacity}
      />
    );
  }

  // Which bucket the tooltip is on (hover or the arrow keys), and which
  // segment a click landed on: a Bar's onClick runs before the click
  // bubbles to the Box, which then has both.
  const activeStart = useRef<string | null>(null);
  const clickedSeries = useRef<string | null>(null);
  const activeBucket = () =>
    activeStart.current ? bucketsByStart.get(activeStart.current) : undefined;

  function onClick() {
    const bucket = activeBucket();
    const seriesKey = clickedSeries.current;
    clickedSeries.current = null;
    if (bucket && onBucketClick) onBucketClick(bucket, seriesKey);
  }

  // Recharts' accessibility layer (on by default in Mantine) makes the
  // plot focusable and moves the tooltip with the arrow keys; Enter then
  // opens the bucket it's on.
  function onKeyDown(event: KeyboardEvent) {
    const bucket = activeBucket();
    if (event.key === "Enter" && bucket && onBucketClick)
      onBucketClick(bucket, null);
  }

  return (
    <Box
      ref={ref}
      onClick={onBucketClick ? onClick : undefined}
      onKeyDown={onBucketClick ? onKeyDown : undefined}
      style={onBucketClick ? { cursor: "pointer" } : undefined}
    >
      <BarChart
        h={height}
        data={rows}
        dataKey="start"
        type="stacked"
        withLegend={false}
        withYAxis={!labelsShown}
        gridAxis={labelsShown ? "none" : "y"}
        tickLine="none"
        maxBarWidth={48}
        series={data.series.map((s) => ({
          name: s.key,
          label: seriesLabel(s),
          color: seriesColor(s, colorOf),
        }))}
        barProps={(s) => ({
          isAnimationActive: false,
          shape: dimPartial ? renderBar : undefined,
          onClick: onBucketClick
            ? () => {
                clickedSeries.current = s.name;
              }
            : undefined,
        })}
        barChartProps={{ margin }}
        withBarValueLabel={labelsShown}
        valueLabelProps={{ content: renderValueLabel }}
        referenceLines={
          average != null
            ? [
                {
                  y: average,
                  stroke: "var(--mantine-color-dimmed)",
                  strokeDasharray: "4 4",
                  label: {
                    value: `avg ${format(average)}`,
                    position: "right",
                    fontSize: 11,
                    fill: "var(--mantine-color-dimmed)",
                    ...HALO,
                  },
                },
              ]
            : undefined
        }
        xAxisProps={{
          ticks,
          interval: 0,
          tickFormatter: (start: string) =>
            axisLabel(start, data.bucket, {
              withYear: acrossYears && start === firstTick,
            }),
        }}
        yAxisProps={{
          width: Y_AXIS_WIDTH,
          allowDecimals: measure !== "rides",
          tickFormatter: (value: number) => axis(value),
        }}
        tooltipAnimationDuration={0}
        tooltipProps={{
          cursor: { fill: "var(--mantine-color-default-hover)" },
          content: ({ active, label }) => {
            const bucket =
              active && typeof label === "string"
                ? bucketsByStart.get(label)
                : undefined;
            return bucket ? (
              <BucketTooltip
                data={data}
                bucket={bucket}
                measure={measure}
                colorOf={colorOf}
                clickable={Boolean(onBucketClick)}
                withSeries={tooltipSeriesRows}
              />
            ) : null;
          },
        }}
      >
        <ActiveLabel
          onChange={(label) => {
            activeStart.current = typeof label === "string" ? label : null;
          }}
        />
      </BarChart>
    </Box>
  );
}

// Reports the bucket the tooltip is on; renders nothing. Recharts' hooks
// only work inside the chart.
function ActiveLabel({ onChange }: { onChange: (label: unknown) => void }) {
  const label = useActiveTooltipLabel();
  useEffect(() => {
    onChange(label);
  }, [label, onChange]);
  return null;
}

function BucketTooltip({
  data,
  bucket,
  measure,
  colorOf,
  clickable,
  withSeries,
}: {
  data: ActivityChartResponse;
  bucket: ActivityChartBucket;
  measure: ActivityChartMeasure;
  colorOf: BikeColorOf;
  clickable: boolean;
  withSeries: boolean;
}) {
  const rows = withSeries
    ? tooltipRows(bucket, data.series, measure, colorOf)
    : [];
  const partial = partialLabel(bucket, data.bucket);
  const { format } = MEASURES[measure];

  return (
    <Paper withBorder shadow="xs" px="sm" py={6} radius="sm" miw={180}>
      <Group justify="space-between" gap="md" wrap="nowrap">
        <Text size="xs" fw={600}>
          {tooltipTitle(bucket, data.bucket)}
          {partial && (
            <Text span size="xs" c="dimmed" fw={400}>
              {" "}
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
      {clickable && (
        <Text size="xs" c="dimmed" mt={4}>
          Click to see these rides
        </Text>
      )}
    </Paper>
  );
}
