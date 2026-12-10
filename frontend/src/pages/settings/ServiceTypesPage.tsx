import { useMemo, useState } from 'react'
import { ActionIcon, Alert, Box, Button, Group, Stack, Text, TextInput } from '@mantine/core'
import { IconPencil, IconSearch, IconTool } from '@tabler/icons-react'
import { useServiceTypes } from '../../api/queries'
import DataList from '../../components/datalist/DataList'
import DataListRow from '../../components/datalist/DataListRow'
import ServiceTypeEditModal from '../../components/forms/ServiceTypeEditModal'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import { AllChip, TagChip } from '../../components/settings/SettingsChips'
import { filterServiceTypes, typeCountLabel, usedByLines } from '../../components/settings/serviceTypes/serviceTypesModel'
import { FilterMenu } from '../../components/toolbar/ToolbarPills'
import { categoryLabel } from '../../constants'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useIsMobile } from '../../hooks/useIsMobile'
import { MOBILE_TAP_TARGET_STYLE } from '../../utils/touchTarget'
import type { ServiceType } from '../../types/models'
import PageLoader from '../../components/PageLoader'

const TEMPLATE = '32px minmax(160px, 1fr) minmax(200px, 1.4fr) minmax(150px, auto) 36px'

function WrenchCircle() {
  return (
    <Box
      w={32}
      h={32}
      style={{
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--mantine-color-teal-light)',
        color: 'var(--mantine-color-teal-light-color)',
        flexShrink: 0,
      }}
    >
      <IconTool size={16} stroke={1.75} />
    </Box>
  )
}

function ShowsOn({ categories }: { categories: string[] }) {
  if (categories.length === 0) return <AllChip>All categories</AllChip>
  return (
    <Group gap={4} wrap="wrap">
      {categories.map((category) => (
        <TagChip key={category}>{categoryLabel(category)}</TagChip>
      ))}
    </Group>
  )
}

function UsedBy({ type }: { type: ServiceType }) {
  const lines = usedByLines(type)
  if (!lines) {
    return (
      <Text size="sm" c="dimmed">
        Not used yet
      </Text>
    )
  }
  return (
    <Stack gap={0}>
      <Text size="sm">{lines.primary}</Text>
      {lines.secondary && (
        <Text size="xs" c="dimmed">
          {lines.secondary}
        </Text>
      )}
    </Stack>
  )
}

// Settings → Service types (docs/frontend-ui.md, "Settings pages"): a
// client-side search and category filter (the pickers' tagged-plus-
// universal rule), then the types alphabetically, each row opening
// ServiceTypeEditModal; "Add type" opens it in create mode, universal.
export default function ServiceTypesPage() {
  const phone = useIsMobile()
  const { data: serviceTypes, isPending, isError, error } = useServiceTypes()
  const categories = useAllCategories()
  const [q, setQ] = useState('')
  const [category, setCategory] = useState<string | null>(null)
  // undefined = closed, null = create mode, a type = editing it.
  const [editing, setEditing] = useState<ServiceType | null | undefined>(undefined)
  const shown = useMemo(() => filterServiceTypes(serviceTypes ?? [], { q, category }), [serviceTypes, q, category])
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined

  return (
    <Stack>
      <SettingsPageHeader
        section="service-types"
        actions={<Button onClick={() => setEditing(null)}>Add type</Button>}
      />

      <Group gap="xs" wrap="wrap">
        <TextInput
          radius="xl"
          size="xs"
          leftSection={<IconSearch size={14} />}
          placeholder="Search service types"
          aria-label="Search service types"
          value={q}
          onChange={(event) => setQ(event.currentTarget.value)}
          w={phone ? '100%' : 220}
        />
        <FilterMenu
          label={category ? categoryLabel(category) : 'Any category'}
          active={category != null}
          options={categories.map((value) => ({ value, label: categoryLabel(value) }))}
          allLabel="Any category"
          onSelect={setCategory}
          style={tap}
        />
        {serviceTypes && (
          <Text size="sm" c="dimmed">
            {typeCountLabel(shown.length)}
          </Text>
        )}
      </Group>

      {isPending && <PageLoader />}
      {isError && (
        <Alert color="red" title="Failed to load service types">
          {error.message}
        </Alert>
      )}

      {serviceTypes && shown.length === 0 && (
        <Text c="dimmed" ta="center" py="md">
          No service types match.
        </Text>
      )}

      {shown.length > 0 && (
        <DataList template={TEMPLATE} minWidth={640} stacked={phone}>
          {!phone && (
            <Box
              style={{
                gridColumn: '1 / -1',
                display: 'grid',
                gridTemplateColumns: 'subgrid',
                padding: '6px 12px',
                background: 'var(--mantine-color-default-hover)',
              }}
            >
              <span />
              {['Name', 'Shows on', 'Used by'].map((label) => (
                <Text key={label} size="xs" fw={600} c="dimmed">
                  {label}
                </Text>
              ))}
              <span />
            </Box>
          )}
          {shown.map((type) => {
            const edit = (
              <ActionIcon
                variant="subtle"
                color="gray"
                aria-label={`Edit ${type.name}`}
                onClick={(event) => {
                  event.stopPropagation()
                  setEditing(type)
                }}
                style={tap}
              >
                <IconPencil size={16} />
              </ActionIcon>
            )
            if (phone) {
              return (
                <DataListRow key={type.id} stacked ariaLabel={`${type.name}, edit`} onOpen={() => setEditing(type)}>
                  <Group gap="sm" wrap="nowrap" align="flex-start">
                    <WrenchCircle />
                    <Stack gap={6} style={{ flex: 1, minWidth: 0 }}>
                      <Text size="sm" fw={600}>
                        {type.name}
                      </Text>
                      <ShowsOn categories={type.categories} />
                      <UsedBy type={type} />
                    </Stack>
                    {edit}
                  </Group>
                </DataListRow>
              )
            }
            return (
              <DataListRow key={type.id} ariaLabel={`${type.name}, edit`} onOpen={() => setEditing(type)}>
                <WrenchCircle />
                <Text size="sm" fw={600}>
                  {type.name}
                </Text>
                <ShowsOn categories={type.categories} />
                <UsedBy type={type} />
                {edit}
              </DataListRow>
            )
          })}
        </DataList>
      )}

      <Text size="xs" c="dimmed" maw="var(--app-readable-width)">
        A type in use can&apos;t be deleted.
      </Text>

      <ServiceTypeEditModal opened={editing !== undefined} onClose={() => setEditing(undefined)} serviceType={editing ?? undefined} />
    </Stack>
  )
}
