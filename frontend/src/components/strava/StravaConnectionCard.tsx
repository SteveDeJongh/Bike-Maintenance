import { ActionIcon, Anchor, Box, Button, Divider, Group, Menu, Paper, Stack, Text, Tooltip } from '@mantine/core'
import { IconBrandStrava, IconChevronRight, IconDots } from '@tabler/icons-react'
import { Link } from 'react-router-dom'
import { API_BASE_URL } from '../../api/client'
import { useRefreshGear } from '../../api/mutations'
import { useIsMobile } from '../../hooks/useIsMobile'
import type { useStravaSyncRunner } from '../../hooks/useStravaSyncRunner'
import { formatDateTime } from '../../utils/datetime'
import { syncFailureMessage } from '../../utils/strava'
import { connectionCardState } from './stravaConnectionModel'
import type { StravaStatus } from '../../types/models'

type SyncRunner = ReturnType<typeof useStravaSyncRunner>

const CONNECT_URL = `${API_BASE_URL}/auth/strava`

// Strava's brand orange is kept to this icon tile (its guidelines); every
// issue elsewhere on the page uses the app's own orange.
function StravaIconTile() {
  return (
    <Box
      w={40}
      h={40}
      style={{
        flexShrink: 0,
        borderRadius: 'var(--mantine-radius-md)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        color: 'var(--strava-orange)',
        background: 'color-mix(in srgb, var(--strava-orange) 14%, transparent)',
      }}
    >
      <IconBrandStrava size={22} stroke={1.75} />
    </Box>
  )
}

// Settings → Strava's connection panel (docs/strava.md, "Settings →
// Strava"): who's connected and the last sync, Refresh all rides and Sync
// now (the page's two sync runners), the sync failure with its fix, and the
// full-refresh footer. Not connected, it's only the Connect button.
export default function StravaConnectionCard({
  status,
  regularSync,
  fullSync,
}: {
  status: StravaStatus
  regularSync: SyncRunner
  fullSync: SyncRunner
}) {
  const refreshGear = useRefreshGear()
  const phone = useIsMobile()
  const state = connectionCardState(status, {
    syncing: regularSync.syncing || fullSync.syncing,
    stillRunning: regularSync.stillRunning || fullSync.stillRunning,
    liveFailure: regularSync.failure ?? fullSync.failure,
  })

  if (state.kind === 'not_connected') {
    return (
      <Paper withBorder radius="md" p="md">
        <Group justify="space-between" wrap="wrap" gap="sm">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
            <StravaIconTile />
            <Stack gap={2} style={{ minWidth: 0 }}>
              <Text fw={600}>Not connected</Text>
              <Text size="sm" c="dimmed">
                Connect Strava to start attributing rides to your bikes
              </Text>
            </Stack>
          </Group>
          <Button component="a" href={CONNECT_URL} fullWidth={phone} style={phone ? { minHeight: 44 } : undefined}>
            Connect Strava
          </Button>
        </Group>
      </Paper>
    )
  }

  const tap = phone ? { minHeight: 44, flex: 1 } : undefined
  const refreshButton = (
    <Tooltip label="Re-reads your whole Strava history; it can take a minute or two." disabled={phone}>
      <Button variant="outline" onClick={fullSync.sync} loading={fullSync.syncing} disabled={Boolean(status.full_sync_available_at)} style={tap}>
        Refresh all rides
      </Button>
    </Tooltip>
  )
  const syncButton = (
    <Button onClick={regularSync.sync} loading={regularSync.syncing} style={tap}>
      Sync now
    </Button>
  )
  const menu = (
    <Menu position="bottom-end">
      <Menu.Target>
        <ActionIcon variant="subtle" color="gray" size={phone ? 44 : 'lg'} aria-label="More Strava actions">
          <IconDots size={18} />
        </ActionIcon>
      </Menu.Target>
      <Menu.Dropdown>
        <Menu.Item onClick={() => refreshGear.mutate()} disabled={refreshGear.isPending}>
          Refresh gear list
        </Menu.Item>
        {/* Re-approves the same account; it disconnects nothing first. */}
        <Menu.Item component="a" href={CONNECT_URL}>
          Reconnect to Strava
        </Menu.Item>
        {phone && (
          <Menu.Item component={Link} to="/settings/account">
            Sign-in and disconnect · Account
          </Menu.Item>
        )}
      </Menu.Dropdown>
    </Menu>
  )
  const failure = state.failure && (
    <Group justify="space-between" wrap="wrap" gap="xs">
      <Text size="sm" c="red">
        {syncFailureMessage(state.failure.code, state.failure.retryAt)}
      </Text>
      {state.failure.code === 'auth_failed' && (
        <Button component="a" href={CONNECT_URL} size="xs" color="red" variant="light" style={phone ? { minHeight: 44 } : undefined}>
          Reconnect Strava
        </Button>
      )}
    </Group>
  )
  const stillRunning = state.stillRunning && ' Still running in the background.'

  // Phone: the name and the menu, the short sync line, the two buttons side
  // by side at 44px, then the last full refresh.
  if (phone) {
    return (
      <Paper withBorder radius="md" p="sm">
        <Stack gap="sm">
          <Group gap="sm" wrap="nowrap" align="flex-start">
            <StravaIconTile />
            <Stack gap={2} style={{ minWidth: 0, flex: 1 }}>
              <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
                {state.title}
              </Text>
              <Text size="sm" c="dimmed">
                {state.phoneSyncLine}
                {stillRunning}
              </Text>
            </Stack>
            {menu}
          </Group>
          <Group gap="xs" wrap="nowrap" grow>
            {refreshButton}
            {syncButton}
          </Group>
          {failure}
          <Text size="xs" c="dimmed">
            {state.phoneFullRefreshLine}
            {state.cooldownLine && ` · ${state.cooldownLine}`}
          </Text>
        </Stack>
      </Paper>
    )
  }

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="sm">
        <Group justify="space-between" wrap="wrap" gap="sm" align="center">
          <Group gap="sm" wrap="nowrap" style={{ minWidth: 0, flex: '1 1 260px' }}>
            <StravaIconTile />
            <Stack gap={2} style={{ minWidth: 0 }}>
              <Text fw={600} style={{ overflowWrap: 'anywhere' }}>
                {state.title}
              </Text>
              <Tooltip label={state.syncedAt ? formatDateTime(state.syncedAt) : 'Not synced yet'} disabled={state.kind === 'syncing'}>
                <Text size="sm" c="dimmed" style={{ alignSelf: 'flex-start' }}>
                  {state.syncLine}
                  {stillRunning}
                </Text>
              </Tooltip>
            </Stack>
          </Group>

          <Group gap="xs" wrap="nowrap">
            {refreshButton}
            {syncButton}
            {menu}
          </Group>
        </Group>

        {failure}

        <Divider />
        <Group justify="space-between" align="flex-start" wrap="wrap" gap="xs">
          <Text size="xs" c="dimmed" style={{ flex: '1 1 320px' }}>
            {state.fullRefreshLine}
            {state.cooldownLine && ` ${state.cooldownLine}.`}
          </Text>
          <Anchor component={Link} to="/settings/account" size="xs" c="dimmed">
            <Group gap={2} wrap="nowrap" component="span">
              Sign-in and disconnect · Account
              <IconChevronRight size={12} />
            </Group>
          </Anchor>
        </Group>
      </Stack>
    </Paper>
  )
}
