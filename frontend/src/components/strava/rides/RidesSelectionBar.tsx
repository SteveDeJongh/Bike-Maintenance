import { Anchor, Button, Group, Paper, Stack, Text, Tooltip } from '@mantine/core'
import { formatDateTime } from '../../../utils/datetime'
import { MOBILE_TAP_TARGET_STYLE } from '../../../utils/touchTarget'
import type { StravaStatus } from '../../../types/models'
import type { RideStatusFilter } from './ridesTabModel'

// The bar over the list while anything is selected: the count, the
// all_matching link, then the bulk actions -- on Needs attention, Resync
// selected (or Refresh all rides when that's cheaper, with the cost note)
// and Ignore selected; on Ignored, Un-ignore selected -- and Clear. On a
// phone it sticks to the bottom of the screen, above the tab bar.
export default function RidesSelectionBar({
  status,
  text,
  selectAllLabel,
  onSelectAll,
  canResync,
  onResync,
  resyncing,
  onFullRefresh,
  fullRefreshing,
  stravaStatus,
  costNote,
  onIgnore,
  ignoring,
  onUnignore,
  unignoring,
  onClear,
  phone,
}: {
  status: RideStatusFilter
  text: string
  selectAllLabel: string | null
  onSelectAll: () => void
  canResync: boolean
  onResync: () => void
  resyncing: boolean
  onFullRefresh: () => void
  fullRefreshing: boolean
  stravaStatus: StravaStatus | undefined
  costNote: string | null
  onIgnore: () => void
  ignoring: boolean
  onUnignore: () => void
  unignoring: boolean
  onClear: () => void
  phone: boolean
}) {
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined
  const cooldown = stravaStatus?.full_sync_available_at

  return (
    <Paper
      radius="md"
      p="sm"
      style={{
        background: 'var(--mantine-primary-color-light)',
        border: '1px solid var(--mantine-primary-color-light)',
        ...(phone
          ? { position: 'sticky', bottom: 'calc(var(--app-shell-footer-offset, 0px) + var(--mantine-spacing-xs))', zIndex: 5, boxShadow: 'var(--mantine-shadow-md)' }
          : {}),
      }}
    >
      <Stack gap={6}>
        <Group justify="space-between" wrap="wrap" gap="xs">
          <Group gap="sm" wrap="wrap">
            <Text size="sm" fw={600}>
              {text}
            </Text>
            {selectAllLabel && (
              <Anchor component="button" type="button" size="sm" onClick={onSelectAll}>
                {selectAllLabel}
              </Anchor>
            )}
          </Group>
          <Group gap="xs" wrap="wrap">
            {status === 'attention' && canResync && (
              <Button size="xs" variant="default" onClick={onResync} loading={resyncing} style={tap}>
                Resync selected
              </Button>
            )}
            {status === 'attention' && !canResync && (
              <Tooltip label={cooldown ? `Available again at ${formatDateTime(cooldown)}.` : undefined} disabled={!cooldown}>
                <Button size="xs" variant="default" onClick={onFullRefresh} loading={fullRefreshing} disabled={Boolean(cooldown)} style={tap}>
                  Refresh all rides
                </Button>
              </Tooltip>
            )}
            {status === 'attention' && (
              <Button size="xs" onClick={onIgnore} loading={ignoring} style={tap}>
                Ignore selected
              </Button>
            )}
            {status === 'ignored' && (
              <Button size="xs" onClick={onUnignore} loading={unignoring} style={tap}>
                Un-ignore selected
              </Button>
            )}
            <Button size="xs" variant="subtle" onClick={onClear} style={tap}>
              Clear
            </Button>
          </Group>
        </Group>
        {costNote && (
          <Text size="xs" c="dimmed">
            {costNote}
          </Text>
        )}
      </Stack>
    </Paper>
  )
}
