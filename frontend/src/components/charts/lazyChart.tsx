import { lazy, Suspense, type ComponentType } from 'react'
import ChartPlaceholder from './ChartPlaceholder'

// The app's charts (docs/frontend-ui.md, "Charts"): @mantine/charts over
// Recharts, always lazy-loaded so Recharts stays out of the main bundle.
// Wrap a chart module's default export with this and render the result
// with the chart's `height`; the placeholder holds that height meanwhile.
// A chart module imports '@mantine/charts/styles.css' itself, so the
// stylesheet ships with the chart's chunk too.
export function lazyChart<P extends { height: number }>(load: () => Promise<{ default: ComponentType<P> }>) {
  const Chart = lazy(load)
  return function LazyChart(props: P) {
    return (
      <Suspense fallback={<ChartPlaceholder height={props.height} />}>
        <Chart {...props} />
      </Suspense>
    )
  }
}
