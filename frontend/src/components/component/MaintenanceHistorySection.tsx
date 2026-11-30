import { useEffect, useRef, useState } from 'react'
import { Box, Button, Group, Paper, SegmentedControl, Stack, Text, Tooltip } from '@mantine/core'
import { IconTool } from '@tabler/icons-react'
import { useSearchParams } from 'react-router-dom'
import { useServiceRequirementHistory } from '../../api/queries'
import { useIsMobile } from '../../hooks/useIsMobile'
import PageSection from '../PageSection'
import DataList from '../datalist/DataList'
import DataListRow from '../datalist/DataListRow'
import { dataListMinWidth, dataListTemplate } from '../datalist/dataListModel'
import MaintenanceEventFormModal from '../forms/MaintenanceEventFormModal'
import ServiceSessionViewModal from '../forms/ServiceSessionViewModal'
import { formatShortDate } from '../../utils/datetime'
import { formatDistance } from '../../utils/distance'
import { eventNoteLine, maintenanceFilterSummary, orderRequirements } from './componentPageModel'
import { COMPONENT_SECTION_STORAGE_KEYS } from './componentSections'
import { gapDimension, gapText } from './serviceChart/serviceChartModel'
import { deepLinkForcesAll, filterEvents, matchingEventIds, useServiceChart } from './serviceChart/serviceChartState'
import type { ComponentMaintenanceEvent, ComponentServiceRequirementWithStatus } from '../../types/models'

const SHOWN = 10
const HIGHLIGHT_MS = 2500
// Longer than PageSection's 200ms unfold.
const SCROLL_DELAY_MS = 250

const rowId = (eventId: number) => `maintenance-event-${eventId}`

// The component page's maintenance history (a PageSection): newest first,
// the first ten then "Show all". Each row is the date, a wrench, the
// service with a note line, and "at 1,160 km" -- the component's lifetime
// distance when it was done. A row opens the event: its service session's
// view for a batch service, else the event's edit form. The Activity log
// and the bike page link here as ?event=<id>: that row is shown, scrolled
// to, highlighted briefly and opened, once.
//
// The header's filter (All, or one enabled requirement) follows the
// service chart's selection; picking it by hand changes only the list
// (serviceChartState.ts). A requirement shows the events in its history
// payload -- those whose type is one of its effective satisfiers -- and
// "Show all" applies after filtering.
export default function MaintenanceHistorySection({
  componentId,
  events,
  requirements,
}: {
  componentId: number
  events: ComponentMaintenanceEvent[]
  requirements: ComponentServiceRequirementWithStatus[]
}) {
  const [searchParams] = useSearchParams()
  const linkedId = searchParams.get('event') ? Number(searchParams.get('event')) : null
  const linkedIndex = events.findIndex((event) => event.id === linkedId)

  const { filter, dispatch, selectedRequirementId, dimensionChoice, hoveredEventId } = useServiceChart()
  const isMobile = useIsMobile()
  const enabled = orderRequirements(requirements).filter((requirement) => requirement.enabled)
  const filterRequirement = filter === 'all' ? null : (enabled.find((requirement) => requirement.id === filter) ?? null)
  // The same query (and cache) as the chart; a second requirement costs one
  // more GET. Until it loads, everything shows.
  const { data: filterHistory, isError } = useServiceRequirementHistory(filterRequirement?.id ?? null)
  const matching = filterRequirement ? matchingEventIds(filterHistory) : null
  const visible = filterEvents(events, matching)
  // The gap column, under a requirement filter once its history is in.
  const gapEvents = filterHistory ? new Map(filterHistory.events.map((event) => [event.event_id, event])) : null
  const gapDim = filterHistory ? gapDimension(filterHistory, selectedRequirementId, dimensionChoice) : null
  const showGap = filterRequirement != null && gapEvents != null && gapDim != null

  // The deep link, once its filter's history is known: switch to All if
  // the filter hides the linked event. Runs before the scroll below fires.
  const deepLinkSettled = useRef(linkedIndex < 0)
  useEffect(() => {
    if (deepLinkSettled.current) return
    if (filter === 'all' || filterHistory) deepLinkSettled.current = true
    if (deepLinkForcesAll(filter, linkedId, matching)) dispatch({ type: 'filter', filter: 'all' })
    // matching is derived from filterHistory.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, filterHistory, linkedId, dispatch])

  // Seeded once: a deep-linked event past the first ten opens the full list.
  const [showAll, setShowAll] = useState(() => linkedIndex >= SHOWN)
  const [highlightedId, setHighlightedId] = useState<number | null>(() => (linkedIndex >= 0 ? linkedId : null))
  // The deep-linked event opens with the page, seeded once like the above.
  const [editing, setEditing] = useState<ComponentMaintenanceEvent | null>(() => {
    const linked = events[linkedIndex]
    return linked && linked.service_session_id == null ? linked : null
  })
  const [sessionId, setSessionId] = useState<number | null>(() => events[linkedIndex]?.service_session_id ?? null)

  function open(event: ComponentMaintenanceEvent) {
    if (event.service_session_id != null) setSessionId(event.service_session_id)
    else setEditing(event)
  }

  useEffect(() => {
    if (highlightedId == null) return
    // After PageSection's unfold (openOnMount) has rendered the row.
    const scroll = setTimeout(
      () => document.getElementById(rowId(highlightedId))?.scrollIntoView({ behavior: 'smooth', block: 'center' }),
      SCROLL_DELAY_MS,
    )
    const unhighlight = setTimeout(() => setHighlightedId(null), HIGHLIGHT_MS)
    return () => {
      clearTimeout(scroll)
      clearTimeout(unhighlight)
    }
    // Once, for the link the page opened with (StrictMode's rerun sets the
    // timers again after its cleanup).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const shown = showAll ? visible : visible.slice(0, SHOWN)
  const summary = maintenanceFilterSummary(
    visible.length,
    events.length,
    filterRequirement?.requirement_name ?? null,
    filterRequirement != null && !filterHistory && !isError,
  )
  // On a phone the gap shares the "at …" line, so that column is wider.
  const fieldWidth = showGap && isMobile ? 150 : 84
  const template = dataListTemplate({ leading: ['minmax(64px, auto)', '20px'], main: 'minmax(140px, 1fr)', fields: [`minmax(${fieldWidth}px, auto)`] })
  const minWidth = dataListMinWidth({ leading: [64, 20], main: 140, fields: [fieldWidth] })

  return (
    <PageSection
      id="component-maintenance"
      title="Maintenance history"
      summary={summary}
      foldedSummary={summary}
      actions={
        enabled.length > 1 && events.length > 0 ? (
          <Box maw="100%" style={{ overflowX: 'auto' }}>
            <SegmentedControl
              size="xs"
              aria-label="Show events for"
              data={[
                { value: 'all', label: 'All' },
                ...enabled.map((requirement) => ({ value: String(requirement.id), label: requirement.requirement_name })),
              ]}
              value={String(filter)}
              onChange={(value) => dispatch({ type: 'filter', filter: value === 'all' ? 'all' : Number(value) })}
            />
          </Box>
        ) : undefined
      }
      storageKey={COMPONENT_SECTION_STORAGE_KEYS.maintenance}
      openOnMount={linkedIndex >= 0}
    >
      {visible.length === 0 ? (
        <Paper withBorder radius="md" p="lg">
          <Text c="dimmed" ta="center" size="sm">
            {events.length === 0 ? 'No maintenance logged yet' : `No ${filterRequirement?.requirement_name} logged yet`}
          </Text>
        </Paper>
      ) : (
        <Stack gap="xs">
          <DataList template={template} minWidth={minWidth}>
            {shown.map((event) => {
              const note = eventNoteLine(event)
              return (
                <DataListRow
                  key={event.id}
                  id={rowId(event.id)}
                  ariaLabel={`${event.service_type_name}, ${formatShortDate(event.performed_at)}, open`}
                  onOpen={() => open(event)}
                  // The deep link's brief highlight, or the chart marker
                  // hovered right now (no scroll, no timeout).
                  tone={event.id === highlightedId || event.id === hoveredEventId ? 'highlight' : undefined}
                  onHoverChange={(hovered) =>
                    dispatch({ type: 'hover', eventId: hovered ? event.id : null })
                  }
                >
                  <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
                    {formatShortDate(event.performed_at)}
                  </Text>
                  <IconTool size={16} color="var(--mantine-color-teal-6)" aria-hidden />
                  <Stack gap={0} style={{ minWidth: 0 }}>
                    <Text size="sm" fw={500} truncate>
                      {event.service_type_name}
                    </Text>
                    {note && (
                      <Text size="xs" c="dimmed" truncate>
                        {note}
                      </Text>
                    )}
                  </Stack>
                  <DistanceCell
                    at={`at ${formatDistance(event.component_distance_at_event_meters)}`}
                    gap={showGap ? gapText(gapEvents.get(event.id), gapDim) : null}
                    inline={isMobile}
                  />
                </DataListRow>
              )
            })}
          </DataList>
          {!showAll && visible.length > SHOWN && (
            <Group>
              <Button size="xs" radius="xl" variant="default" onClick={() => setShowAll(true)}>
                Show all ({visible.length})
              </Button>
            </Group>
          )}
        </Stack>
      )}

      <MaintenanceEventFormModal
        opened={editing !== null}
        onClose={() => setEditing(null)}
        event={editing ?? undefined}
        defaultComponentId={componentId}
      />
      {sessionId !== null && <ServiceSessionViewModal opened onClose={() => setSessionId(null)} sessionId={sessionId} />}
    </PageSection>
  )
}

// "at 1,160 km", and under a requirement filter the gap since the previous
// one ("+200 km", "first") in the primary colour -- dimmed, with a
// tooltip, for a service that didn't move the due point. A phone puts both
// on one line.
function DistanceCell({ at, gap, inline }: { at: string; gap: { text: string; reset: boolean } | null; inline: boolean }) {
  const gapLine = gap && (
    <Tooltip label="Didn't extend the due point" disabled={gap.reset} withArrow>
      <Text size="xs" fw={500} c={gap.reset ? 'var(--mantine-primary-color-filled)' : 'dimmed'} style={{ whiteSpace: 'nowrap' }}>
        {gap.text}
      </Text>
    </Tooltip>
  )
  const atLine = (
    <Text size="sm" c="dimmed" style={{ whiteSpace: 'nowrap' }}>
      {at}
    </Text>
  )
  if (inline) {
    return (
      <Group gap={6} wrap="nowrap" justify="flex-end">
        {atLine}
        {gapLine}
      </Group>
    )
  }
  return (
    <Stack gap={0} align="flex-end">
      {atLine}
      {gapLine}
    </Stack>
  )
}
