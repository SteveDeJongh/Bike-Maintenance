import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Alert, Box, Button, Stack, Text, TextInput } from '@mantine/core'
import { useCategoryServiceRequirements, useComponentCategorySettings, useComponents, useNotificationSetting } from '../../api/queries'
import { useSaveComponentCategorySettings } from '../../api/mutations'
import AppModal from '../../components/AppModal'
import DataList from '../../components/datalist/DataList'
import CategoryServiceRequirementsModal from '../../components/forms/CategoryServiceRequirementsModal'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import CategoryRow, { type CategoryValues } from '../../components/settings/categories/CategoryRow'
import { CATEGORY_DEFAULTS, SWITCH_COLUMNS, partCountsByCategory, requirementsByCategory, slugifyCategory } from '../../components/settings/categories/categorySettingsModel'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useIsMobile } from '../../hooks/useIsMobile'
import { categoryLabel } from '../../constants'
import type { ComponentCategorySetting } from '../../types/models'
import PageLoader from '../../components/PageLoader'

const TEMPLATE = 'minmax(200px, 1.3fr) 112px 112px 112px minmax(160px, 1.2fr) 36px'

function valuesFor(setting: ComponentCategorySetting | undefined): CategoryValues {
  return {
    default_ride_context: setting?.default_ride_context ?? CATEGORY_DEFAULTS.default_ride_context,
    trackable: setting?.trackable ?? CATEGORY_DEFAULTS.trackable,
    allows_multiple_assignments: setting?.allows_multiple_assignments ?? CATEGORY_DEFAULTS.allows_multiple_assignments,
    rotates: setting?.rotates ?? CATEGORY_DEFAULTS.rotates,
    notifications_enabled: setting?.notifications_enabled ?? null,
    warning_threshold_percent: setting?.warning_threshold_percent ?? null,
    common_brands: setting?.common_brands ?? [],
  }
}

type RequirementsModal = { category: string; editId?: number; creating?: boolean } | null

// Settings → Component categories (docs/frontend-ui.md, "Settings pages"):
// one row per category in the app's order, switches that save on toggle,
// and one expandable panel at a time (?open=<category>) with the
// category's requirements, its defaults for new parts and its alert setting.
export default function ComponentCategorySettingsPage() {
  const phone = useIsMobile()
  const { data: settings, isPending, isError, error } = useComponentCategorySettings()
  const { data: components } = useComponents()
  const { data: templates } = useCategoryServiceRequirements()
  const { data: global } = useNotificationSetting()
  const categories = useAllCategories()
  const [searchParams, setSearchParams] = useSearchParams()
  const openCategory = searchParams.get('open')
  const [requirementsModal, setRequirementsModal] = useState<RequirementsModal>(null)
  const [adding, setAdding] = useState(false)

  const partCounts = useMemo(() => partCountsByCategory(components ?? []), [components])
  const requirements = useMemo(() => requirementsByCategory(templates ?? []), [templates])

  // ?open=<category> (e.g. from Service alerts) scrolls that row into view.
  useEffect(() => {
    if (!openCategory || !settings) return
    document.getElementById(`category-${openCategory}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [Boolean(settings)])

  function setOpen(category: string | null) {
    setSearchParams(
      (prev) => {
        const next = new URLSearchParams(prev)
        if (category) next.set('open', category)
        else next.delete('open')
        return next
      },
      { replace: true, preventScrollReset: true },
    )
  }

  return (
    <Stack>
      <SettingsPageHeader
        section="component-categories"
        actions={
          <Button variant="outline" onClick={() => setAdding(true)}>
            Add category
          </Button>
        }
      />

      {isPending && <PageLoader />}
      {isError && (
        <Alert color="red" title="Failed to load category settings">
          {error.message}
        </Alert>
      )}

      {settings && (
        <DataList template={TEMPLATE} minWidth={820} stacked={phone}>
          {!phone && (
            <Box
              style={{
                gridColumn: '1 / -1',
                display: 'grid',
                gridTemplateColumns: 'subgrid',
                alignItems: 'end',
                padding: '8px 12px',
                background: 'var(--mantine-color-default-hover)',
              }}
            >
              <HeaderCell label="Category" />
              {SWITCH_COLUMNS.map((column) => (
                <HeaderCell key={column.field} label={column.label} hint={column.hint} />
              ))}
              <HeaderCell label="Service requirements" />
              <span />
            </Box>
          )}
          {categories.map((category) => (
            <CategoryRow
              key={category}
              category={category}
              values={valuesFor(settings.find((setting) => setting.category === category))}
              partCount={partCounts[category] ?? 0}
              requirements={requirements[category] ?? []}
              global={global ?? { notifications_enabled: true, warning_threshold_percent: 5 }}
              open={openCategory === category}
              onToggleOpen={() => setOpen(openCategory === category ? null : category)}
              onEditRequirement={(id) => setRequirementsModal({ category, editId: id })}
              onAddRequirement={() => setRequirementsModal({ category, creating: true })}
              phone={phone}
            />
          ))}
        </DataList>
      )}

      <Text size="xs" c="dimmed" maw="var(--app-readable-width)">
        Turning off Tracked stops offering a category when you set up a bike or add a part. Parts you already track keep working and keep their history.
      </Text>

      {requirementsModal && (
        <CategoryServiceRequirementsModal
          opened
          category={requirementsModal.category}
          editRequirementId={requirementsModal.editId}
          startCreating={requirementsModal.creating}
          onClose={() => setRequirementsModal(null)}
        />
      )}

      <AddCategoryModal
        opened={adding}
        onClose={() => setAdding(false)}
        existing={categories}
        onAdded={(category) => {
          setAdding(false)
          setOpen(category)
        }}
      />
    </Stack>
  )
}

function HeaderCell({ label, hint }: { label: string; hint?: string }) {
  return (
    <Stack gap={0}>
      <Text size="xs" fw={600} c="dimmed">
        {label}
      </Text>
      {hint && (
        <Text size="xs" c="dimmed" fw={400} style={{ opacity: 0.8 }}>
          {hint}
        </Text>
      )}
    </Stack>
  )
}

// A custom category: its name becomes a slug (today's rule), created at
// once with the defaults -- the same PATCH Save sent for a new row before.
function AddCategoryModal({
  opened,
  onClose,
  existing,
  onAdded,
}: {
  opened: boolean
  onClose: () => void
  existing: string[]
  onAdded: (category: string) => void
}) {
  const [name, setName] = useState('')
  const save = useSaveComponentCategorySettings()
  const slug = slugifyCategory(name)
  const duplicate = slug !== '' && existing.includes(slug)

  function handleAdd() {
    if (!slug || duplicate) return
    save.mutate([{ category: slug, changes: { ...CATEGORY_DEFAULTS } }], {
      onSuccess: () => {
        setName('')
        onAdded(slug)
      },
    })
  }

  return (
    <AppModal
      opened={opened}
      onClose={onClose}
      title="Add category"
      footer={
        <Box style={{ display: 'flex', justifyContent: 'flex-end', gap: 'var(--mantine-spacing-sm)' }}>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleAdd} disabled={!slug || duplicate} loading={save.isPending}>
            Add
          </Button>
        </Box>
      }
    >
      <Stack>
        <TextInput
          label="Name"
          placeholder="e.g. Dropper post"
          value={name}
          onChange={(event) => setName(event.currentTarget.value)}
          error={duplicate ? `${categoryLabel(slug)} already exists` : undefined}
          data-autofocus
          onKeyDown={(event) => {
            if (event.key === 'Enter') handleAdd()
          }}
        />
        {save.isError && <Alert color="red">{save.error.message}</Alert>}
      </Stack>
    </AppModal>
  )
}
