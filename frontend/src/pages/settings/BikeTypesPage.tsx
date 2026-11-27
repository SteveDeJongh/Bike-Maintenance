import { useState } from 'react'
import { ActionIcon, Alert, Box, Button, Group, Loader, Paper, Stack, Text, UnstyledButton } from '@mantine/core'
import { IconBike, IconPencil, IconPlus } from '@tabler/icons-react'
import { useBikes, useBikeTypes } from '../../api/queries'
import BikeTypeModal from '../../components/settings/bikeTypes/BikeTypeModal'
import { bikeTypeUsedBy, orderedCategories, preChecksLabel } from '../../components/settings/bikeTypes/bikeTypesModel'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import { AllChip, TagChip } from '../../components/settings/SettingsChips'
import { categoryLabel } from '../../constants'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useIsMobile } from '../../hooks/useIsMobile'
import { MOBILE_TAP_TARGET_STYLE } from '../../utils/touchTarget'
import type { BikeType } from '../../types/models'

const GRID = { display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(300px, 1fr))', gap: 'var(--mantine-spacing-md)' } as const

function BikeCircle() {
  return (
    <Box
      w={36}
      h={36}
      style={{
        borderRadius: '50%',
        flexShrink: 0,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--mantine-color-teal-light)',
        color: 'var(--mantine-color-teal-light-color)',
      }}
    >
      <IconBike size={18} stroke={1.75} />
    </Box>
  )
}

// Settings → Bike types (docs/frontend-ui.md, "Settings pages"): a card per
// preset (who uses it, the categories it pre-checks) and a dashed card to
// add one; editing and adding both go through BikeTypeModal.
export default function BikeTypesPage() {
  const phone = useIsMobile()
  const { data: bikeTypes, isPending, isError, error } = useBikeTypes()
  const { data: bikes } = useBikes()
  const categoryOrder = useAllCategories()
  // undefined = closed, null = create mode, a type = editing it.
  const [editing, setEditing] = useState<BikeType | null | undefined>(undefined)
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined

  return (
    <Stack>
      <SettingsPageHeader section="bike-types" actions={<Button onClick={() => setEditing(null)}>Add bike type</Button>} />

      {isPending && <Loader />}
      {isError && (
        <Alert color="red" title="Failed to load bike types">
          {error.message}
        </Alert>
      )}

      {bikeTypes && (
        <Box style={phone ? { display: 'flex', flexDirection: 'column', gap: 'var(--mantine-spacing-sm)' } : GRID}>
          {bikeTypes.map((bikeType) => {
            const categories = orderedCategories(bikeType.default_categories, categoryOrder)
            return (
              <Paper key={bikeType.id} withBorder radius="md" p="md">
                <Stack gap="sm">
                  <Group justify="space-between" wrap="nowrap" align="flex-start">
                    <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
                      <BikeCircle />
                      <Stack gap={0} style={{ minWidth: 0 }}>
                        <Text fz={15} fw={600} style={{ overflowWrap: 'anywhere' }}>
                          {bikeType.name}
                        </Text>
                        <Text size="xs" c="dimmed">
                          {bikeTypeUsedBy(bikes ?? [], bikeType.id)}
                        </Text>
                      </Stack>
                    </Group>
                    <ActionIcon variant="subtle" color="gray" aria-label={`Edit ${bikeType.name}`} onClick={() => setEditing(bikeType)} style={tap}>
                      <IconPencil size={16} />
                    </ActionIcon>
                  </Group>
                  <Stack gap={6}>
                    <Text size="xs" fw={600} c="dimmed" tt="uppercase" style={{ letterSpacing: '0.04em' }}>
                      {preChecksLabel(categories.length)}
                    </Text>
                    {categories.length > 0 ? (
                      <Group gap={4} wrap="wrap">
                        {categories.map((category) => (
                          <TagChip key={category}>{categoryLabel(category)}</TagChip>
                        ))}
                      </Group>
                    ) : (
                      <Box>
                        <AllChip>No categories</AllChip>
                      </Box>
                    )}
                  </Stack>
                </Stack>
              </Paper>
            )
          })}

          <UnstyledButton
            onClick={() => setEditing(null)}
            style={{
              border: '1px dashed var(--mantine-color-default-border)',
              borderRadius: 'var(--mantine-radius-md)',
              minHeight: phone ? 56 : 120,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              color: 'var(--mantine-color-dimmed)',
            }}
          >
            <IconPlus size={16} />
            <Text size="sm" inherit>
              Add bike type
            </Text>
          </UnstyledButton>
        </Box>
      )}

      <Text size="xs" c="dimmed">
        Changing a preset never changes what a bike already tracks. It only changes what&apos;s pre-checked the next time you set one up.
      </Text>

      <BikeTypeModal opened={editing !== undefined} onClose={() => setEditing(undefined)} bikeType={editing ?? undefined} />
    </Stack>
  )
}
