import type { ReactNode } from 'react'
import { Paper, Stack, Text } from '@mantine/core'

// A page or section with nothing in it yet: a title, one dimmed line, and
// the action that fixes it, centred in a panel. (Activity and the
// Maintenance log keep their own filter-aware empty states.)
export default function EmptyState({ title, line, action }: { title: string; line?: string; action?: ReactNode }) {
  return (
    <Paper withBorder radius="md" p="xl">
      <Stack align="center" gap="xs" ta="center">
        <Text fw={600}>{title}</Text>
        {line && (
          <Text size="sm" c="dimmed" maw={420}>
            {line}
          </Text>
        )}
        {action && <div style={{ marginTop: 'var(--mantine-spacing-xs)' }}>{action}</div>}
      </Stack>
    </Paper>
  )
}
