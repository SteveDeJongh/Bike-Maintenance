import { Box } from '@mantine/core'

// What a lazy chart shows while its module (and Recharts) loads: an empty
// block the chart's own height, so nothing below it jumps.
export default function ChartPlaceholder({ height }: { height: number }) {
  return <Box h={height} aria-hidden style={{ borderRadius: 'var(--mantine-radius-sm)' }} />
}
