import { Anchor, Badge, Group, Paper, Stack, Text, Title } from '@mantine/core'
import { Link } from 'react-router-dom'
import UpNextRow from './UpNextRow'
import { SERVICE_STATUS_COLORS } from '../../constants'
import { upNextItems } from '../../utils/upNext'
import type { DashboardAttentionItem, DashboardRequirementItem } from '../../types/models'

interface UpNextProps {
  attention: DashboardAttentionItem[]
  upcoming: DashboardRequirementItem[]
}

// A self-contained panel: at most five rows, the closest to due first
// (due, then warning, then the nearest ok requirements on mounted parts);
// the badges count every due/warning item and the footer says how many
// were cut off. No width assumptions -- it reads the same full width or
// as a ~340px column.
export default function UpNext({ attention, upcoming }: UpNextProps) {
  const { items, hiddenAttention } = upNextItems(attention, upcoming)
  const dueCount = attention.filter((item) => item.status === 'due').length
  const soonCount = attention.filter((item) => item.status === 'warning').length

  return (
    <Paper withBorder p="md" radius="md" h="100%">
      <Stack gap="xs" h="100%">
        <Group justify="space-between" wrap="nowrap">
          <Title order={3}>Up next</Title>
          <Group gap="xs" wrap="nowrap">
            {dueCount > 0 && <Badge color={SERVICE_STATUS_COLORS.due}>{dueCount} due</Badge>}
            {soonCount > 0 && <Badge color={SERVICE_STATUS_COLORS.warning}>{soonCount} soon</Badge>}
          </Group>
        </Group>

        {items.length === 0 ? (
          <Text size="sm" c="dimmed">
            No service intervals set up yet.{' '}
            <Anchor component={Link} to="/settings/component-categories" size="sm">
              Set them up
            </Anchor>
          </Text>
        ) : (
          <Stack gap={0}>
            {items.map((item) => (
              <UpNextRow key={`${item.component_id}-${item.requirement_id}`} item={item} />
            ))}
          </Stack>
        )}

        {/* Pinned to the bottom when the row stretches the card. */}
        <Anchor component={Link} to="/components" size="sm" mt="auto">
          {hiddenAttention > 0 ? `+${hiddenAttention} more due or soon · ` : ''}All service intervals →
        </Anchor>
      </Stack>
    </Paper>
  )
}
