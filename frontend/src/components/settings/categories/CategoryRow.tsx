import { useState } from 'react'
import { ActionIcon, Alert, Box, Button, Group, NumberInput, Select, Stack, Switch, TagsInput, Text } from '@mantine/core'
import { IconBell, IconChevronDown } from '@tabler/icons-react'
import DataListRow from '../../datalist/DataListRow'
import RideContextCheckboxes from '../../RideContextCheckboxes'
import { TagChip } from '../SettingsChips'
import { useSaveComponentCategorySettings } from '../../../api/mutations'
import { categoryLabel } from '../../../constants'
import { MOBILE_TAP_TARGET_STYLE } from '../../../utils/touchTarget'
import {
  SWITCH_COLUMNS,
  type SwitchField,
  categoryAlertLine,
  categorySingular,
  formatRequirementInterval,
  isCustomCategory,
  partCountLabel,
} from './categorySettingsModel'
import type { CategoryServiceRequirement, ComponentCategorySetting, NotificationSetting } from '../../../types/models'

export type CategoryValues = Omit<ComponentCategorySetting, 'category' | 'brand_list_partner'>

// null (inherit global) is a real third state, not just an unset checkbox.
const ALERT_OPTIONS = [
  { value: 'inherit', label: 'Inherit global' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

const toAlertOption = (value: boolean | null) => (value === null ? 'inherit' : value ? 'on' : 'off')
const fromAlertOption = (value: string): boolean | null => (value === 'inherit' ? null : value === 'on')

// One category on Settings → Component categories: the row (switches that
// save on toggle, the requirement names, the expand chevron) and, open, its
// inset panel (requirements with Edit, + Add, the defaults for new parts and
// the alert setting with their own Save).
export default function CategoryRow({
  category,
  values,
  partCount,
  requirements,
  global,
  open,
  onToggleOpen,
  onEditRequirement,
  onAddRequirement,
  phone,
}: {
  category: string
  values: CategoryValues
  partCount: number
  requirements: CategoryServiceRequirement[]
  global: Pick<NotificationSetting, 'notifications_enabled' | 'warning_threshold_percent'>
  open: boolean
  onToggleOpen: () => void
  onEditRequirement: (id: number) => void
  onAddRequirement: () => void
  phone: boolean
}) {
  const save = useSaveComponentCategorySettings()
  const label = categoryLabel(category)

  // A switch shows the value being saved while its request is in flight,
  // then the server's.
  const pending = save.isPending ? save.variables?.[0]?.changes : undefined
  const shown = (field: SwitchField) => (pending && field in pending ? Boolean(pending[field]) : values[field])

  function toggle(field: SwitchField, checked: boolean) {
    save.mutate([{ category, changes: { [field]: checked } }])
  }

  const switches = SWITCH_COLUMNS.map((column) => (
    <Switch
      key={column.field}
      checked={shown(column.field)}
      onChange={(event) => toggle(column.field, event.currentTarget.checked)}
      disabled={save.isPending}
      aria-label={`${label} ${column.name}`}
      label={phone ? column.label : undefined}
      description={phone ? column.hint : undefined}
      labelPosition="left"
      styles={phone ? { body: { justifyContent: 'space-between', minHeight: 44, alignItems: 'center' }, labelWrapper: { flex: 1 } } : undefined}
    />
  ))

  const summary = (
    <Stack gap={2} style={{ minWidth: 0 }}>
      <Group gap={6} wrap="wrap">
        <Text size="sm" fw={600}>
          {label}
        </Text>
        {isCustomCategory(category) && (
          <Text span size="xs" c="dimmed" px={6} style={{ border: '1px solid var(--mantine-color-default-border)', borderRadius: 'var(--mantine-radius-xl)' }}>
            Custom
          </Text>
        )}
      </Group>
      <Text size="xs" c="dimmed">
        {partCountLabel(partCount)}
      </Text>
    </Stack>
  )
  const requirementNames =
    requirements.length > 0 ? (
      <Text size="sm" style={{ minWidth: 0, overflowWrap: 'anywhere' }}>
        {requirements.map((requirement) => requirement.name).join(' · ')}
      </Text>
    ) : (
      <Text size="sm" c="dimmed">
        None yet
      </Text>
    )
  const chevron = (
    <ActionIcon
      variant="subtle"
      color="gray"
      onClick={(event) => {
        event.stopPropagation()
        onToggleOpen()
      }}
      aria-expanded={open}
      aria-label={`${open ? 'Collapse' : 'Expand'} ${label}`}
      style={phone ? MOBILE_TAP_TARGET_STYLE : undefined}
    >
      <IconChevronDown size={16} style={{ transform: open ? 'rotate(180deg)' : undefined, transition: 'transform 150ms' }} />
    </ActionIcon>
  )
  const panel = open && (
    <CategoryPanel
      category={category}
      values={values}
      requirements={requirements}
      global={global}
      onEditRequirement={onEditRequirement}
      onAddRequirement={onAddRequirement}
      phone={phone}
      switches={phone ? switches : null}
    />
  )
  const dim = values.trackable ? undefined : 0.55

  if (phone) {
    return (
      <>
        <DataListRow stacked ariaLabel={`${label}, ${open ? 'collapse' : 'expand'}`} onOpen={onToggleOpen}>
          <Group justify="space-between" wrap="nowrap" gap="sm" style={{ opacity: dim }}>
            <Stack gap={4} style={{ minWidth: 0 }}>
              {summary}
              {requirementNames}
            </Stack>
            {chevron}
          </Group>
        </DataListRow>
        {panel}
      </>
    )
  }

  return (
    <>
      <DataListRow id={`category-${category}`}>
        <Box style={{ opacity: dim }}>{summary}</Box>
        {switches.map((control, index) => (
          <Box key={SWITCH_COLUMNS[index].field} style={{ opacity: dim }}>
            {control}
          </Box>
        ))}
        <Box style={{ opacity: dim, minWidth: 0 }}>{requirementNames}</Box>
        {chevron}
      </DataListRow>
      {panel}
    </>
  )
}

function CategoryPanel({
  category,
  values,
  requirements,
  global,
  onEditRequirement,
  onAddRequirement,
  phone,
  switches,
}: {
  category: string
  values: CategoryValues
  requirements: CategoryServiceRequirement[]
  global: Pick<NotificationSetting, 'notifications_enabled' | 'warning_threshold_percent'>
  onEditRequirement: (id: number) => void
  onAddRequirement: () => void
  phone: boolean
  switches: React.ReactNode[] | null
}) {
  const [editing, setEditing] = useState<'alerts' | 'defaults' | null>(null)
  const noun = categorySingular(category)
  const tap = phone ? MOBILE_TAP_TARGET_STYLE : undefined

  return (
    <Box
      id={`category-panel-${category}`}
      style={{
        gridColumn: '1 / -1',
        borderTop: '1px solid var(--mantine-color-default-border)',
        background: 'var(--mantine-color-default-hover)',
        padding: phone ? '10px 12px' : '12px 16px 14px 28px',
      }}
    >
      <Stack gap="sm">
        {switches && <Stack gap={0}>{switches}</Stack>}

        <Text size="xs" c="dimmed">
          Every {noun} gets these unless it has its own. Logging any listed service resets the count.
        </Text>

        {requirements.map((requirement) => (
          <Group key={requirement.id} justify="space-between" wrap="wrap" gap="xs">
            <Group gap={8} wrap="wrap" style={{ minWidth: 0 }}>
              <TagChip tone="teal">↺ {requirement.name}</TagChip>
              <Text size="sm" fw={700}>
                {formatRequirementInterval(requirement)}
              </Text>
              {requirement.satisfiers.length > 0 && (
                <>
                  <Text size="xs" c="dimmed">
                    Reset by
                  </Text>
                  {requirement.satisfiers.map((satisfier) => (
                    <TagChip key={satisfier.id}>{satisfier.service_type_name}</TagChip>
                  ))}
                </>
              )}
            </Group>
            <Button size="xs" variant="subtle" onClick={() => onEditRequirement(requirement.id)} style={tap} aria-label={`Edit ${requirement.name}`}>
              Edit
            </Button>
          </Group>
        ))}

        {editing === 'defaults' ? (
          <DefaultsEditor category={category} values={values} onDone={() => setEditing(null)} />
        ) : (
          <Group justify="space-between" wrap="wrap" gap="xs">
            <Text size="xs" c="dimmed">
              New {categoryLabel(category).toLowerCase()} parts: {rideContextText(values.default_ride_context)}
              {values.common_brands.length > 0 && ` · brands ${values.common_brands.join(', ')}`}
            </Text>
            <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setEditing('defaults')} style={tap}>
              Change
            </Button>
          </Group>
        )}

        {editing === 'alerts' ? (
          <AlertOverrideEditor category={category} values={values} onDone={() => setEditing(null)} />
        ) : (
          <Group justify="space-between" wrap="wrap" gap="xs" pt={6} style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
            <Button size="xs" variant="subtle" onClick={onAddRequirement} style={tap}>
              + Add service requirement
            </Button>
            <Group gap={6} wrap="nowrap">
              <IconBell size={14} color="var(--mantine-color-dimmed)" />
              <Text size="xs" c="dimmed">
                {categoryAlertLine(category, values, global)}
              </Text>
              <Button size="compact-xs" variant="subtle" color="gray" onClick={() => setEditing('alerts')} style={tap}>
                Change
              </Button>
            </Group>
          </Group>
        )}
      </Stack>
    </Box>
  )
}

function rideContextText(value: CategoryValues['default_ride_context']): string {
  if (value === 'outdoor_only') return 'outdoor rides only'
  if (value === 'indoor_only') return 'trainer rides only'
  return 'all rides'
}

// The category's own alert setting: on/off/inherit and its warning % (blank
// inherits), saved together -- today's two table cells.
function AlertOverrideEditor({ category, values, onDone }: { category: string; values: CategoryValues; onDone: () => void }) {
  const save = useSaveComponentCategorySettings()
  const [enabled, setEnabled] = useState(values.notifications_enabled)
  const [threshold, setThreshold] = useState<number | ''>(values.warning_threshold_percent ?? '')

  return (
    <Stack gap="xs" pt={6} style={{ borderTop: '1px solid var(--mantine-color-default-border)' }}>
      <Group gap="sm" wrap="wrap" align="flex-end">
        <Select
          label="Service alerts"
          data={ALERT_OPTIONS}
          value={toAlertOption(enabled)}
          onChange={(value) => setEnabled(fromAlertOption(value ?? 'inherit'))}
          allowDeselect={false}
          w={170}
        />
        <NumberInput
          label="Warn at % left"
          placeholder="Inherit"
          value={threshold}
          onChange={(value) => setThreshold(value === '' ? '' : Number(value))}
          min={0}
          max={100}
          allowDecimal={false}
          w={140}
        />
      </Group>
      {save.isError && <Alert color="red">{save.error.message}</Alert>}
      <Group gap="xs">
        <Button
          size="xs"
          loading={save.isPending}
          onClick={() =>
            save.mutate([{ category, changes: { notifications_enabled: enabled, warning_threshold_percent: threshold === '' ? null : threshold } }], {
              onSuccess: onDone,
            })
          }
        >
          Save
        </Button>
        <Button size="xs" variant="default" onClick={onDone}>
          Cancel
        </Button>
      </Group>
    </Stack>
  )
}

// Defaults for new parts of this category: the ride context they start on
// and the brands the autocomplete suggests (today's two table cells). The
// backend copies brands to a paired category (brand_list_partner).
function DefaultsEditor({ category, values, onDone }: { category: string; values: CategoryValues; onDone: () => void }) {
  const save = useSaveComponentCategorySettings()
  const [rideContext, setRideContext] = useState(values.default_ride_context)
  const [brands, setBrands] = useState(values.common_brands)

  return (
    <Stack gap="xs">
      <Text size="sm" fw={500}>
        Defaults for new {categoryLabel(category).toLowerCase()} parts
      </Text>
      <RideContextCheckboxes value={rideContext} onChange={setRideContext} />
      <TagsInput label="Common brands" placeholder="Add a brand" value={brands} onChange={setBrands} maw={420} />
      {save.isError && <Alert color="red">{save.error.message}</Alert>}
      <Group gap="xs">
        <Button
          size="xs"
          loading={save.isPending}
          onClick={() => save.mutate([{ category, changes: { default_ride_context: rideContext, common_brands: brands } }], { onSuccess: onDone })}
        >
          Save
        </Button>
        <Button size="xs" variant="default" onClick={onDone}>
          Cancel
        </Button>
      </Group>
    </Stack>
  )
}
