import { useState } from 'react'
import { Alert, Button, Group, MultiSelect, Stack, TextInput } from '@mantine/core'
import AppModal from '../../AppModal'
import { confirmDelete } from '../../confirmDelete'
import { useCreateBikeType, useDeleteBikeType, useUpdateBikeType } from '../../../api/mutations'
import { parseApiError } from '../../../api/errors'
import { categoryLabel } from '../../../constants'
import { useAllCategories } from '../../../hooks/useAllCategories'
import type { BikeType } from '../../../types/models'

// One bike type's name and pre-checked categories (today's inline row,
// moved into a modal), plus Delete when editing. Mounted only while open,
// so each opening starts from the type's current values.
export default function BikeTypeModal({ opened, onClose, bikeType }: { opened: boolean; onClose: () => void; bikeType?: BikeType }) {
  if (!opened) return null
  return <BikeTypeForm key={bikeType?.id ?? 'new'} onClose={onClose} bikeType={bikeType} />
}

function BikeTypeForm({ onClose, bikeType }: { onClose: () => void; bikeType?: BikeType }) {
  const allCategories = useAllCategories()
  const createBikeType = useCreateBikeType()
  const updateBikeType = useUpdateBikeType(bikeType?.id ?? -1)
  const deleteBikeType = useDeleteBikeType()
  const mutation = bikeType ? updateBikeType : createBikeType
  const [name, setName] = useState(bikeType?.name ?? '')
  const [categories, setCategories] = useState(bikeType?.default_categories ?? [])
  const trimmed = name.trim()

  function handleSave() {
    if (!trimmed) return
    mutation.mutate({ name: trimmed, default_categories: categories }, { onSuccess: () => onClose() })
  }

  function handleDelete() {
    if (!bikeType) return
    confirmDelete({
      title: 'Delete bike type',
      message: `Delete "${bikeType.name}"? Any bike using it keeps its components, just without this type.`,
      onConfirm: () => deleteBikeType.mutate(bikeType.id, { onSuccess: () => onClose() }),
    })
  }

  const saveError = mutation.isError ? parseApiError(mutation.error).baseErrors.join(', ') || mutation.error.message : null
  const deleteError = deleteBikeType.isError ? parseApiError(deleteBikeType.error).baseErrors.join(', ') || deleteBikeType.error.message : null

  return (
    <AppModal
      opened
      onClose={onClose}
      title={bikeType ? 'Edit bike type' : 'Add bike type'}
      footer={
        <Group justify="space-between" wrap="nowrap">
          <div>
            {bikeType && (
              <Button variant="subtle" color="red" onClick={handleDelete} loading={deleteBikeType.isPending}>
                Delete
              </Button>
            )}
          </div>
          <Group gap="xs" wrap="nowrap">
            <Button variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button onClick={handleSave} disabled={!trimmed} loading={mutation.isPending}>
              Save
            </Button>
          </Group>
        </Group>
      }
    >
      <Stack>
        <TextInput label="Name" required variant="filled" value={name} onChange={(event) => setName(event.currentTarget.value)} data-autofocus />
        <MultiSelect
          label="Pre-checked categories"
          description="Checked by default when you set up a bike of this type"
          variant="filled"
          data={allCategories.map((category) => ({ value: category, label: categoryLabel(category) }))}
          value={categories}
          onChange={setCategories}
          searchable
        />
        {saveError && <Alert color="red">{saveError}</Alert>}
        {deleteError && <Alert color="red">{deleteError}</Alert>}
      </Stack>
    </AppModal>
  )
}
