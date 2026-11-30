import { useState, type ReactNode } from 'react'
import { Anchor, Box, Button, Group, SegmentedControl, Stack, Text } from '@mantine/core'
import { IconChartLine } from '@tabler/icons-react'
import { useServiceRequirementHistory } from '../../../api/queries'
import { SERVICE_STATUS_COLORS } from '../../../constants'
import { useCollapsed } from '../../../hooks/useCollapsed'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { componentState } from '../../../utils/componentState'
import ChartPlaceholder from '../../charts/ChartPlaceholder'
import { lazyChart } from '../../charts/lazyChart'
import { useServiceChart } from './serviceChartState'
import { COMPONENT_SECTION_STORAGE_KEYS } from '../componentSections'
import {
  chartMarkers,
  chartTitle,
  chartWindow,
  clipData,
  currentLabel,
  cycleStats,
  cycleSummary,
  dimensionOptions,
  dimensionStatus,
  installationBands,
  offBikeStretches,
  pickDimension,
  seriesData,
  warningBands,
  yMax,
  type ChartView,
} from './serviceChartModel'
import type {
  ComponentDetail,
  ComponentServiceRequirementWithStatus,
  RequirementDimension,
  ServiceRequirementHistory,
} from '../../../types/models'

const ServiceChart = lazyChart(() => import('./ServiceChart'))

const VIEW_OPTIONS = [
  { value: 'installation', label: 'This installation' },
  { value: 'lifetime', label: 'Lifetime' },
]

// The service chart under Service intervals' rows (docs/service-requirements.md,
// "Service chart"): how far the selected requirement got through each
// service cycle. "Hide chart" folds it to a one-line bar, remembered per
// device. The history is fetched only while the chart shows. Keyed by
// requirement (ComponentIntervalsSection), so a new selection starts on its
// own driving dimension and the default view.
export default function ServiceChartPanel({
  component,
  requirement,
}: {
  component: ComponentDetail
  requirement: ComponentServiceRequirementWithStatus
}) {
  const [hidden, toggleHidden] = useCollapsed(COMPONENT_SECTION_STORAGE_KEYS.chart)
  const isMobile = useIsMobile()
  const height = isMobile ? 160 : 180
  const { data: history, isPending, isError, refetch } = useServiceRequirementHistory(requirement.id, !hidden)

  // A spare or retired part has only its lifetime.
  const installed = componentState(component) === 'installed'
  const [viewChoice, setViewChoice] = useState<ChartView>('installation')
  const view: ChartView = installed ? viewChoice : 'lifetime'
  // Shared with Maintenance history's gap column (serviceChartState.ts).
  const { dimensionChoice, dispatch } = useServiceChart()

  const panelStyle = {
    borderTop: '1px solid var(--mantine-color-default-border)',
    background: 'var(--mantine-color-default-hover)',
  }

  if (hidden) {
    return (
      <Group justify="space-between" px="md" py={6} style={panelStyle}>
        <Text size="xs" c="dimmed">
          {requirement.requirement_name} chart hidden
        </Text>
        <Button size="compact-xs" variant="subtle" leftSection={<IconChartLine size={14} />} onClick={toggleHidden}>
          Show chart
        </Button>
      </Group>
    )
  }

  return (
    <Stack gap="xs" px={isMobile ? 'sm' : 'md'} py="sm" style={panelStyle}>
      {history ? (
        <ChartBody
          history={history}
          view={view}
          dimensionChoice={dimensionChoice}
          height={height}
          controls={
            // On a phone the controls take their own full-width line under
            // the title, the switches stretched to share it.
            <Group gap="xs" wrap="wrap" w={isMobile ? '100%' : undefined}>
              {dimensionOptions(history.requirement.dimensions).length > 0 && (
                <SegmentedControl
                  size="xs"
                  style={isMobile ? { flex: 1 } : undefined}
                  data={dimensionOptions(history.requirement.dimensions)}
                  value={pickDimension(history, dimensionChoice)}
                  onChange={(value) => dispatch({ type: 'dimension', dimension: value as RequirementDimension })}
                />
              )}
              {installed && (
                <SegmentedControl size="xs" style={isMobile ? { flex: 1 } : undefined} data={VIEW_OPTIONS} value={view} onChange={(value) => setViewChoice(value as ChartView)} />
              )}
              <Button size="compact-xs" variant="subtle" color="gray" onClick={toggleHidden}>
                Hide chart
              </Button>
            </Group>
          }
        />
      ) : isPending ? (
        <ChartPlaceholder height={height + 44} />
      ) : (
        isError && (
          <Text size="sm" c="dimmed">
            Couldn't load the chart.{' '}
            <Anchor component="button" size="sm" onClick={() => refetch()}>
              Try again
            </Anchor>
          </Text>
        )
      )}
    </Stack>
  )
}

function ChartBody({
  history,
  view,
  dimensionChoice,
  height,
  controls,
}: {
  history: ServiceRequirementHistory
  view: ChartView
  dimensionChoice: RequirementDimension | null
  height: number
  controls: ReactNode
}) {
  const dimension = pickDimension(history, dimensionChoice)
  const { hoveredEventId, dispatch } = useServiceChart()
  const series = history.dimensions[dimension]
  if (!series) return null

  const window = chartWindow(history, view, dimension)
  const data = clipData(seriesData(series), window.from)
  const last = data[data.length - 1]
  const pct = history.requirement.warning_threshold_percent

  return (
    <>
      <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
        <Box style={{ minWidth: 0 }}>
          <Text size="sm" fw={600}>
            {chartTitle(history.requirement.name, dimension)}
          </Text>
          <Text size="xs" c="dimmed">
            {history.events.length === 0
              ? 'No service logged yet'
              : cycleSummary(cycleStats(series.cycles, view, window), dimension)}
          </Text>
        </Box>
        {controls}
      </Group>
      <ServiceChart
        height={height}
        data={data}
        window={window}
        dimension={dimension}
        yMax={yMax(data)}
        bands={warningBands(series, window, pct)}
        offBike={offBikeStretches(history, window)}
        strip={view === 'lifetime' ? installationBands(history, window) : undefined}
        markers={chartMarkers(history, dimension, window)}
        activeEventId={hoveredEventId}
        onActiveEventChange={(eventId) => dispatch({ type: 'hover', eventId })}
        current={{
          x: last?.x ?? window.to,
          y: last?.used ?? 0,
          label: currentLabel(series.current, dimension),
          color: SERVICE_STATUS_COLORS[dimensionStatus(series.current, pct)],
        }}
      />
    </>
  )
}
