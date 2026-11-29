import { useMemo } from 'react'
import { Alert, Box, Button, Loader, Stack } from '@mantine/core'
import { useSearchParams } from 'react-router-dom'
import { useBikes, useBikeTypes, useComponentCategorySettings } from '../../api/queries'
import BikeTypeEditor from '../../components/settings/bikeTypes/BikeTypeEditor'
import BikeTypeList from '../../components/settings/bikeTypes/BikeTypeList'
import { selectBikeType, sortBikeTypes, trackableCategories } from '../../components/settings/bikeTypes/bikeTypesModel'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import { useAllCategories } from '../../hooks/useAllCategories'
import { useIsMobile } from '../../hooks/useIsMobile'

// Settings → Bike types (docs/frontend-ui.md, "Settings pages"): the list
// of types beside an editor for the selected one, kept in ?type=<id>. On a
// phone they're two screens: the list, and the editor once ?type is set.
export default function BikeTypesPage() {
  const phone = useIsMobile()
  const [searchParams] = useSearchParams()
  const { data: bikeTypes, isPending, isError, error } = useBikeTypes()
  const { data: bikes } = useBikes()
  const { data: categorySettings } = useComponentCategorySettings()
  const allCategories = useAllCategories()
  const trackable = useMemo(() => trackableCategories(allCategories, categorySettings ?? []), [allCategories, categorySettings])
  const sorted = useMemo(() => sortBikeTypes(bikeTypes ?? []), [bikeTypes])
  const selected = selectBikeType(sorted, searchParams.get('type'), phone)

  const header = <SettingsPageHeader section="bike-types" actions={phone && selected ? undefined : <Button>Add bike type</Button>} />

  if (isPending || isError) {
    return (
      <Stack>
        {header}
        {isPending && <Loader />}
        {isError && (
          <Alert color="red" title="Failed to load bike types">
            {error.message}
          </Alert>
        )}
      </Stack>
    )
  }

  const list = <BikeTypeList bikeTypes={sorted} selectedId={selected?.id} bikes={bikes ?? []} trackable={trackable} phone={phone} />
  const editor = selected && <BikeTypeEditor key={selected.id} bikeType={selected} bikeTypes={sorted} bikes={bikes ?? []} trackable={trackable} phone={phone} />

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
