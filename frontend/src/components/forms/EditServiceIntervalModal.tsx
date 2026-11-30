import { useState } from 'react'
import { Alert, Button, Group, NumberInput, SegmentedControl, Select, Stack, Text } from '@mantine/core'
import AppModal from '../AppModal'
import { useUpdateComponentServiceRequirement } from '../../api/mutations'
import { formatApiError } from '../../api/errors'
import { categoryLabel } from '../../constants'
import {
  CALENDAR_UNIT_OPTIONS,
  RIDE_FILTER_LABELS,
  RIDE_FILTER_OPTIONS,
  formatThresholdSummary,
  metersToKm,
  secondsToHours,
} from './serviceRequirementHelpers'
import { RESET_OVERRIDE_PAYLOAD, buildOverridePayload, offHints, type OverrideForm } from './editOverrideModel'
import type { CalendarUnit, CategoryServiceRequirement, ComponentServiceRequirementWithStatus, RideFilter } from '../../types/models'

interface EditServiceIntervalModalProps {
  opened: boolean
  onClose: () => void
  requirement: ComponentServiceRequirementWithStatus
  // Looked up by the caller (already has the templates list fetched for
  // "Add from category defaults") -- undefined if this requirement's
  // template has since been deleted. Only ever rendered for a linked
  // requirement -- a custom row edits inline instead (the component page's
  // CustomRequirementEditor), never through this modal.
  template: CategoryServiceRequirement | undefined
  category: string
}

export default function EditServiceIntervalModal({
  opened,
  onClose,
  requirement,
  template,
  category,
}: EditServiceIntervalModalProps) {
  return (
    <AppModal opened={opened} onClose={onClose} title={`Edit ${requirement.requirement_name} override`}>
      {opened && (
        <EditServiceRequirementForm
          key={requirement.id}
          onClose={onClose}
          requirement={requirement}
          template={template}
          category={category}
        />
      )}
    </AppModal>
  )
}

function EditServiceRequirementForm({
  onClose,
  requirement,
  template,
  category,
}: Omit<EditServiceIntervalModalProps, 'opened'>) {
  // Starts from the effective values -- what's actually in force for this
  // component (the WithStatus row's thresholds are already resolved), so a
  // field opens blank only when that dimension really is off or unset.
  const [form, setForm] = useState<OverrideForm>({
    km: metersToKm(requirement.distance_meters),
    hours: secondsToHours(requirement.moving_time_seconds),
    calendarAmount: requirement.calendar_amount ?? '',
    calendarUnit: requirement.calendar_unit ?? template?.calendar_unit ?? 'month',
    rideFilter: requirement.ride_filter,
  })
  const update = (patch: Partial<OverrideForm>) => setForm((current) => ({ ...current, ...patch }))
  const numberOrBlank = (value: string | number) => (value === '' ? '' : Number(value))
  const hints = offHints(form, template)
  const updateRequirement = useUpdateComponentServiceRequirement(requirement.id)

  function handleSave() {
    updateRequirement.mutate(buildOverridePayload(form, template), { onSuccess: onClose })
  }

  function handleResetToDefault() {
    // Inherit every dimension and the ride filter again, and turn nothing off.
    updateRequirement.mutate(RESET_OVERRIDE_PAYLOAD, { onSuccess: onClose })
  }

  return (
    <Stack>
      {template && (
        <Text size="sm" c="dimmed">
          From {categoryLabel(category)} default: {formatThresholdSummary(template)} · {RIDE_FILTER_LABELS[template.ride_filter]}
        </Text>
      )}

      <Group align="flex-start" wrap="wrap">
        <Stack gap={4} w={140}>
          <NumberInput label="Every (km)" value={form.km} onChange={(v) => update({ km: numberOrBlank(v) })} min={0} />
          <OffHint text={hints.distance} />
        </Stack>
        <Stack gap={4} w={140}>
          <NumberInput label="Every (hours)" value={form.hours} onChange={(v) => update({ hours: numberOrBlank(v) })} min={0} />
          <OffHint text={hints.movingTime} />
        </Stack>
        <Stack gap={4} w={194}>
          <Group gap={4} align="flex-end" wrap="nowrap">
            <NumberInput
              label="Every"
              value={form.calendarAmount}
              onChange={(v) => update({ calendarAmount: numberOrBlank(v) })}
              min={0}
              w={90}
            />
            <Select
              data={CALENDAR_UNIT_OPTIONS}
              value={form.calendarUnit}
              onChange={(v) => update({ calendarUnit: (v as CalendarUnit | null) ?? 'month' })}
              w={100}
              allowDeselect={false}
            />
          </Group>
          <OffHint text={hints.calendar} />
        </Stack>
      </Group>

      <div>
        <Text size="sm" fw={500} mb={4}>
          Counts
        </Text>
        <SegmentedControl
          data={RIDE_FILTER_OPTIONS}
          value={form.rideFilter}
          onChange={(v) => update({ rideFilter: v as RideFilter })}
        />
        {form.rideFilter !== 'all' && form.calendarAmount !== '' && (
          <Text size="xs" c="dimmed" mt={4}>
            Calendar time keeps counting on indoor rides.
          </Text>
        )}
      </div>

      {updateRequirement.isError && <Alert color="red">{formatApiError(updateRequirement.error)}</Alert>}

      <Group justify="space-between">
        <Button variant="subtle" onClick={handleResetToDefault} loading={updateRequirement.isPending}>
          Reset to default
        </Button>
        <Group>
          <Button variant="default" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={handleSave} loading={updateRequirement.isPending}>
            Save
          </Button>
        </Group>
      </Group>
    </Stack>
  )
}

// Under a blanked field the template has: saving turns that dimension off.
function OffHint({ text }: { text: string | null }) {
  if (!text) return null
  return (
    <Text size="xs" c="dimmed">
      {text}
    </Text>
  )
}
