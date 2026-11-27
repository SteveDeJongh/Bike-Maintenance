import { useMemo, useState } from 'react'
import {
  Alert,
  Button,
  Checkbox,
  Group,
  Loader,
  NumberInput,
  Select,
  Stack,
  Table,
  TagsInput,
  Text,
  TextInput,
  Tooltip,
} from '@mantine/core'
import { useComponentCategorySettings } from '../../api/queries'
import { useSaveComponentCategorySettings } from '../../api/mutations'
import RideContextCheckboxes from '../../components/RideContextCheckboxes'
import CategoryServiceRequirementsModal from '../../components/forms/CategoryServiceRequirementsModal'
import { categoryLabel } from '../../constants'
import type { ComponentCategorySetting } from '../../types/models'
import { useAllCategories } from '../../hooks/useAllCategories'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'

interface CategoryFormValues {
  default_ride_context: 'both' | 'outdoor_only' | 'indoor_only'
  trackable: boolean
  allows_multiple_assignments: boolean
  rotates: boolean
  notifications_enabled: boolean | null
  warning_threshold_percent: number | null
  common_brands: string[]
}

const DEFAULT_VALUES: CategoryFormValues = {
  default_ride_context: 'both',
  trackable: true,
  allows_multiple_assignments: false,
  rotates: false,
  notifications_enabled: null,
  warning_threshold_percent: null,
  common_brands: [],
}

function settingToValues(setting: ComponentCategorySetting | undefined): CategoryFormValues {
  return {
    default_ride_context: setting?.default_ride_context ?? DEFAULT_VALUES.default_ride_context,
    trackable: setting?.trackable ?? DEFAULT_VALUES.trackable,
    allows_multiple_assignments: setting?.allows_multiple_assignments ?? DEFAULT_VALUES.allows_multiple_assignments,
    rotates: setting?.rotates ?? DEFAULT_VALUES.rotates,
    notifications_enabled: setting?.notifications_enabled ?? null,
    warning_threshold_percent: setting?.warning_threshold_percent ?? null,
    common_brands: setting?.common_brands ?? DEFAULT_VALUES.common_brands,
  }
}

const ROTATES_HELP =
  'Show a rotation strip on the bike card when another component of this category is off the bike (e.g. two waxed chains).'

// null (inherit global) is a real third state here, not just an unset
// checkbox -- a plain Select with an explicit "Inherit global" option.
const NOTIFICATIONS_OPTIONS = [
  { value: 'inherit', label: 'Inherit global' },
  { value: 'on', label: 'On' },
  { value: 'off', label: 'Off' },
]

function notificationsToSelectValue(value: boolean | null): string {
  if (value === null) return 'inherit'
  return value ? 'on' : 'off'
}

function selectValueToNotifications(value: string): boolean | null {
  if (value === 'inherit') return null
  return value === 'on'
}

function slugifyCategory(label: string): string {
  return label
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
}

export default function ComponentCategorySettingsPage() {
  const { data: settings, isPending, isError, error } = useComponentCategorySettings()
  const allCategories = useAllCategories()
  const [saveVersion, setSaveVersion] = useState(0)

  return (
    <Stack>
      <SettingsPageHeader section="component-categories" />
      <Text c="dimmed">
        Per-category defaults: which ride types a new component of this category defaults to
        accruing mileage from, whether the category is offered when tracking a new component on
        a bike or creating a new component, whether a second, complementary-context component
        (e.g. a dedicated outdoor cassette alongside a dedicated trainer cassette) can be
        installed in the same slot at once, whether its components rotate on a bike (shown as
        a rotation strip on the Home page's bike card), and which brands are suggested in the brand
        autocomplete when adding a component of this category. Changes are staged below and
        only take effect once you click Save.
      </Text>

      {isPending && <Loader />}

      {isError && (
        <Alert color="red" title="Failed to load category settings">
          {error.message}
        </Alert>
      )}

      {settings && (
        <CategoryTable
          key={saveVersion}
          categories={allCategories}
          settings={settings}
          onSaved={() => setSaveVersion((v) => v + 1)}
        />
      )}
    </Stack>
  )
}

function CategoryTable({
  categories,
  settings,
  onSaved,
}: {
  categories: string[]
  settings: ComponentCategorySetting[]
  onSaved: () => void
}) {
  const baseline = useMemo(() => {
    const map: Record<string, CategoryFormValues> = {}
    for (const category of categories) {
      map[category] = settingToValues(settings.find((s) => s.category === category))
    }
    return map
  }, [categories, settings])

  // Which category (if any) shares its common_brands list with this one --
  // backend-driven (ComponentCategorySetting#brand_list_partner), not a
  // frontend copy of the pairing.
  const partnerByCategory = useMemo(() => {
    const map: Record<string, string | null> = {}
    for (const setting of settings) map[setting.category] = setting.brand_list_partner
    return map
  }, [settings])

  const [localValues, setLocalValues] = useState(baseline)
  const [newCategories, setNewCategories] = useState<string[]>([])
  const [newCategoryName, setNewCategoryName] = useState('')
  const [manageIntervalsCategory, setManageIntervalsCategory] = useState<string | null>(null)
  const saveSettings = useSaveComponentCategorySettings()

  const allRows = [...categories, ...newCategories]

  function updateLocal(category: string, changes: Partial<CategoryFormValues>) {
    setLocalValues((prev) => ({
      ...prev,
      [category]: { ...(prev[category] ?? DEFAULT_VALUES), ...changes },
    }))
  }

  // common_brands specifically also writes through to a paired category (if
  // any), in the same state update, so the page never holds two different
  // unsaved lists for a pair -- both rows become dirty together and both
  // get PATCHed on Save (the backend sync makes either one sufficient).
  function updateCommonBrands(category: string, value: string[]) {
    const partner = partnerByCategory[category]
    setLocalValues((prev) => {
      const next = { ...prev, [category]: { ...(prev[category] ?? DEFAULT_VALUES), common_brands: value } }
      if (partner && next[partner]) {
        next[partner] = { ...next[partner], common_brands: value }
      }
      return next
    })
  }

  function handleAddCategory() {
    const slug = slugifyCategory(newCategoryName)
    if (!slug || allRows.includes(slug)) return

    setNewCategories((prev) => [...prev, slug])
    setLocalValues((prev) => ({ ...prev, [slug]: { ...DEFAULT_VALUES } }))
    setNewCategoryName('')
  }

  const dirtyCategories = allRows.filter((category) => {
    if (newCategories.includes(category)) return true
    return JSON.stringify(localValues[category]) !== JSON.stringify(baseline[category])
  })

  function handleSave() {
    saveSettings.mutate(
      dirtyCategories.map((category) => ({ category, changes: localValues[category] })),
      { onSuccess: onSaved },
    )
  }

  return (
    <Stack>
      <Table.ScrollContainer minWidth={1600}>
      <Table>
        <Table.Thead>
          <Table.Tr>
            <Table.Th>Category</Table.Th>
            <Table.Th>Default ride context</Table.Th>
            <Table.Th>Trackable</Table.Th>
            <Table.Th>Allows multiple installed at once</Table.Th>
            <Table.Th>
              <Tooltip multiline w={280} label={ROTATES_HELP}>
                <span style={{ textDecoration: 'underline dotted', cursor: 'help' }}>Rotates</span>
              </Tooltip>
            </Table.Th>
            <Table.Th>Service alerts</Table.Th>
            <Table.Th>Warning %</Table.Th>
            <Table.Th>Common brands</Table.Th>
            <Table.Th>Service requirements</Table.Th>
          </Table.Tr>
        </Table.Thead>
        <Table.Tbody>
          {allRows.map((category) => (
            <Table.Tr key={category}>
              <Table.Td>{categoryLabel(category)}</Table.Td>
              <Table.Td>
                <RideContextCheckboxes
                  value={localValues[category].default_ride_context}
                  onChange={(value) => updateLocal(category, { default_ride_context: value })}
                />
              </Table.Td>
              <Table.Td>
                <Checkbox
                  checked={localValues[category].trackable}
                  onChange={(event) => updateLocal(category, { trackable: event.currentTarget.checked })}
                  disabled={saveSettings.isPending}
                />
              </Table.Td>
              <Table.Td>
                <Checkbox
                  checked={localValues[category].allows_multiple_assignments}
                  onChange={(event) =>
                    updateLocal(category, { allows_multiple_assignments: event.currentTarget.checked })
                  }
                  disabled={saveSettings.isPending}
                />
              </Table.Td>
              <Table.Td>
                <Checkbox
                  checked={localValues[category].rotates}
                  onChange={(event) => updateLocal(category, { rotates: event.currentTarget.checked })}
                  disabled={saveSettings.isPending}
                  aria-label={`${categoryLabel(category)} rotates`}
                />
              </Table.Td>
              <Table.Td>
                <Select
                  data={NOTIFICATIONS_OPTIONS}
                  value={notificationsToSelectValue(localValues[category].notifications_enabled)}
                  onChange={(value) =>
                    updateLocal(category, { notifications_enabled: selectValueToNotifications(value ?? 'inherit') })
                  }
                  disabled={saveSettings.isPending}
                  w={150}
                  allowDeselect={false}
                />
              </Table.Td>
              <Table.Td>
                <NumberInput
                  placeholder="Inherit"
                  value={localValues[category].warning_threshold_percent ?? ''}
                  onChange={(value) =>
                    updateLocal(category, { warning_threshold_percent: value === '' ? null : Number(value) })
                  }
                  min={0}
                  max={100}
                  w={100}
                  disabled={saveSettings.isPending}
                />
              </Table.Td>
              <Table.Td miw={220}>
                <TagsInput
                  placeholder="Add a brand"
                  value={localValues[category].common_brands}
                  onChange={(value) => updateCommonBrands(category, value)}
                  disabled={saveSettings.isPending}
                />
              </Table.Td>
              <Table.Td>
                <Button size="xs" variant="default" onClick={() => setManageIntervalsCategory(category)}>
                  Manage
                </Button>
              </Table.Td>
            </Table.Tr>
          ))}
          <Table.Tr>
            <Table.Td>
              <TextInput
                placeholder="New category name"
                value={newCategoryName}
                onChange={(event) => setNewCategoryName(event.currentTarget.value)}
                disabled={saveSettings.isPending}
              />
            </Table.Td>
            <Table.Td colSpan={7}>
              <Button
                size="sm"
                variant="default"
                disabled={!slugifyCategory(newCategoryName) || saveSettings.isPending}
                onClick={handleAddCategory}
              >
                Add category
              </Button>
            </Table.Td>
          </Table.Tr>
        </Table.Tbody>
      </Table>
      </Table.ScrollContainer>

      {manageIntervalsCategory && (
        <CategoryServiceRequirementsModal
          opened
          category={manageIntervalsCategory}
          onClose={() => setManageIntervalsCategory(null)}
        />
      )}

      {saveSettings.isError && (
        <Alert color="red" title="Failed to save">
          {saveSettings.error.message}
        </Alert>
      )}

      <Group justify="flex-end">
        <Button onClick={handleSave} disabled={dirtyCategories.length === 0} loading={saveSettings.isPending}>
          Save
        </Button>
      </Group>
    </Stack>
  )
}
