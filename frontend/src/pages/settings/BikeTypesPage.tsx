import { useMemo } from 'react'
import { Alert, Box, Button, Stack } from '@mantine/core'
import { notifications } from '@mantine/notifications'
import { useQueryClient } from '@tanstack/react-query'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { formatApiError } from '../../api/errors'
import { useCreateBikeType, useDeleteBikeType } from '../../api/mutations'
import { useBikes, useBikeTypes, useComponentCategorySettings } from '../../api/queries'
import { confirmDelete } from '../../components/confirmDelete'
import EmptyState from '../../components/EmptyState'
import BikeTypeEditor from '../../components/settings/bikeTypes/BikeTypeEditor'
import BikeTypeList from '../../components/settings/bikeTypes/BikeTypeList'
import {
  deleteMessage,
  selectBikeType,
  selectionAfterDelete,
  sortBikeTypes,
  trackableCategories,
  uniqueNewName,
} from '../../components/settings/bikeTypes/bikeTypesModel'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useIsMobile } from '../../hooks/useIsMobile'
import type { BikeType } from '../../types/models'
import PageLoader from '../../components/PageLoader'

// Settings → Bike types (docs/frontend-ui.md, "Settings pages"): the list
// of types beside an editor for the selected one, kept in ?type=<id>. On a
// phone they're two screens: the list, and the editor once ?type is set.
export default function BikeTypesPage() {
  const phone = useIsMobile()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const location = useLocation()
  const [searchParams] = useSearchParams()
  const { data: bikeTypes, isPending, isError, error } = useBikeTypes()
  const { data: bikes } = useBikes()
  const { data: categorySettings } = useComponentCategorySettings()
  const allCategories = useAllCategories()
  const createBikeType = useCreateBikeType()
  const deleteBikeType = useDeleteBikeType()
  const trackable = useMemo(() => trackableCategories(allCategories, categorySettings ?? []), [allCategories, categorySettings])
  const sorted = useMemo(() => sortBikeTypes(bikeTypes ?? []), [bikeTypes])
  const selected = selectBikeType(sorted, searchParams.get('type'), phone)
  const focusName = (location.state as { focusName?: boolean } | null)?.focusName === true

  // Created at once under a unique placeholder, so the checkboxes work
  // straight away; the editor opens with the name selected.
  function handleAdd() {
    createBikeType.mutate(
      { name: uniqueNewName(sorted), default_categories: [] },
      {
        onSuccess: (created) => navigate(`?type=${created.id}`, { replace: !phone, preventScrollReset: true, state: { focusName: true } }),
        onError: (createError) => notifications.show({ color: 'red', title: "Couldn't add a bike type", message: formatApiError(createError) }),
      },
    )
  }

  function handleDelete(bikeType: BikeType, beforeDelete: () => void) {
    confirmDelete({
      title: 'Delete bike type',
      message: deleteMessage(bikeType.name, bikes ?? [], bikeType.id),
      onConfirm: () => {
        beforeDelete()
        const next = selectionAfterDelete(
          sorted.map((type) => type.id),
          bikeType.id,
        )
        deleteBikeType.mutate(bikeType.id, {
          onSuccess: () => {
            // Out of the list now, not after the refetch, so the default
            // selection can't land back on it.
            queryClient.setQueryData<BikeType[]>(['bike_types'], (types) => types?.filter((type) => type.id !== bikeType.id))
            if (phone || next === undefined) navigate('/settings/bike-types', { replace: true })
            else navigate(`?type=${next}`, { replace: true, preventScrollReset: true })
          },
          onError: (deleteError) => notifications.show({ color: 'red', title: "Couldn't delete", message: formatApiError(deleteError) }),
        })
      },
    })
  }

  const addButton = (
    <Button onClick={handleAdd} loading={createBikeType.isPending}>
      Add bike type
    </Button>
  )
  // The phone editor is its own screen: no Add there.
  const header = <SettingsPageHeader section="bike-types" actions={phone && selected ? undefined : addButton} />

  if (isPending || isError) {
    return (
      <Stack>
        {header}
        {isPending && <PageLoader />}
        {isError && (
          <Alert color="red" title="Failed to load bike types">
            {error.message}
          </Alert>
        )}
      </Stack>
    )
  }

  if (sorted.length === 0) {
    return (
      <Stack>
        <SettingsPageHeader section="bike-types" />
        <EmptyState title="No bike types yet" line="A bike type pre-checks the right parts when you set up a new bike." action={addButton} />
      </Stack>
    )
  }

  const list = <BikeTypeList bikeTypes={sorted} selectedId={selected?.id} bikes={bikes ?? []} trackable={trackable} phone={phone} />
  const editor = selected && (
    <BikeTypeEditor
      key={selected.id}
      bikeType={selected}
      bikeTypes={sorted}
      bikes={bikes ?? []}
      trackable={trackable}
      phone={phone}
      focusName={focusName}
      onDelete={(beforeDelete) => handleDelete(selected, beforeDelete)}
      deleting={deleteBikeType.isPending}
    />
  )

  return (
    <Stack>
      {header}
      {phone ? (
        (editor ?? list)
      ) : (
        <Box style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: 'var(--mantine-spacing-md)' }}>
          <Box style={{ flex: '1 1 220px', maxWidth: 280, minWidth: 0 }}>{list}</Box>
          <Box style={{ flex: '999 1 420px', minWidth: 0 }}>{editor}</Box>
        </Box>
      )}
    </Stack>
  )
}
