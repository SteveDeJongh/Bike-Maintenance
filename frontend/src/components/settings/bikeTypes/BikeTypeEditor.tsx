import { Fragment, useEffect, useRef, useState } from 'react'
import { Anchor, Box, Button, Checkbox, Divider, Group, Paper, Stack, Text, TextInput } from '@mantine/core'
import { Link } from 'react-router-dom'
import { parseApiError } from '../../../api/errors'
import { categoryLabel } from '../../../constants'
import {
  NAME_TAKEN,
  checkAll,
  checkedCount,
  clearAll,
  nameKeyAction,
  preCheckLabel,
  resolveNameCommit,
  toggleCategory,
  usedBy,
  usedByText,
  validateBikeTypeName,
} from './bikeTypesModel'
import { useBikeTypeAutosave, type SaveStatus } from './useBikeTypeAutosave'
import type { Bike, BikeType } from '../../../types/models'
import classes from './BikeTypes.module.css'

// The selected bike type (docs/frontend-ui.md, "Settings pages"): its
// name, the bikes using it, and the categories it pre-checks on setup.
// Keyed by the type's id by the page, so switching types starts fresh.
// Everything saves as you go (useBikeTypeAutosave): categories after a
// short pause, the name on blur or Enter once it's valid.
export default function BikeTypeEditor({
  bikeType,
  bikeTypes,
  bikes,
  trackable,
  phone,
  focusName,
  onDelete,
  deleting,
}: {
  bikeType: BikeType
  bikeTypes: BikeType[]
  bikes: Bike[]
  trackable: string[]
  phone: boolean
  // Just added: focus the placeholder name, selected, ready to type over.
  focusName: boolean
  // Called with a hook that drops a still-pending save, for the page to
  // run once the delete is confirmed.
  onDelete: (beforeDelete: () => void) => void
  deleting: boolean
}) {
  const { categories, changeCategories, saveName, status, retry, discardPending } = useBikeTypeAutosave(bikeType)
  const nameInput = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (focusName) nameInput.current?.select()
  }, [focusName])
  const checked = checkedCount(categories, trackable)

  const [draft, setDraft] = useState(bikeType.name)
  const [serverNameError, setServerNameError] = useState<string | null>(null)
  // Shown as soon as an edited draft is invalid; the saved name is never
  // flagged, and the list keeps showing it until a valid one saves.
  const nameError = serverNameError ?? (draft.trim() === bikeType.name ? null : validateBikeTypeName(draft, bikeTypes, bikeType.id))

  function commitName() {
    const commit = resolveNameCommit(draft, bikeType.name, bikeTypes, bikeType.id)
    if (commit.kind !== 'save') return
    setDraft(commit.name)
    saveName(commit.name).catch((error) => {
      const nameErrors = parseApiError(error).fieldErrors.name
      if (nameErrors?.length) setServerNameError(nameErrors.some((message) => message.includes('taken')) ? NAME_TAKEN : `Name ${nameErrors[0]}`)
    })
  }

  function handleNameKey(event: React.KeyboardEvent<HTMLInputElement>) {
    const action = nameKeyAction(event.key)
    if (action === 'commit') {
      event.preventDefault()
      commitName()
    } else if (action === 'revert') {
      setDraft(bikeType.name)
      setServerNameError(null)
    }
  }

  return (
    <Paper withBorder radius="md" p="md">
      <Stack gap="lg">
        <Group justify="space-between" align="flex-end" wrap="wrap" gap="sm">
          <TextInput
            ref={nameInput}
            label="Name"
            value={draft}
            onChange={(event) => {
              setDraft(event.currentTarget.value)
              setServerNameError(null)
            }}
            onBlur={commitName}
            onKeyDown={handleNameKey}
            error={nameError}
            style={{ flex: '1 1 240px', maxWidth: 360 }}
            styles={{ input: { fontSize: 15, fontWeight: 600 } }}
          />
          <UsedByLine bikes={bikes} bikeTypeId={bikeType.id} />
        </Group>

        <Stack gap="xs">
          <Group justify="space-between" wrap="nowrap" gap="sm">
            <Text size="xs" fw={600} c="dimmed" tt="uppercase" style={{ letterSpacing: '0.04em' }}>
              {preCheckLabel(checked, trackable.length)}
            </Text>
            <Group gap="md" wrap="nowrap">
              <Anchor component="button" type="button" size="xs" onClick={() => changeCategories(checkAll(categories, trackable))}>
                Check all
              </Anchor>
              <Anchor component="button" type="button" size="xs" onClick={() => changeCategories(clearAll(categories, trackable))}>
                Clear all
              </Anchor>
            </Group>
          </Group>
          <Box className={phone ? `${classes.tiles} ${classes.tilesPhone}` : classes.tiles}>
            {trackable.map((category) => {
              const isChecked = categories.includes(category)
              return (
                <label key={category} className={classes.tile} data-checked={isChecked || undefined}>
                  <Checkbox checked={isChecked} onChange={() => changeCategories(toggleCategory(categories, category))} size="sm" />
                  <span className={classes.tileLabel}>{categoryLabel(category)}</span>
                </label>
              )
            })}
          </Box>
        </Stack>

        <Stack gap="sm">
          <Divider />
          <Group justify="space-between" wrap="wrap" gap="sm" style={phone ? { flexDirection: 'column-reverse', alignItems: 'stretch' } : undefined}>
            <Button
              variant="outline"
              color="red"
              onClick={() => onDelete(discardPending)}
              loading={deleting}
              fullWidth={phone}
            >
              Delete type
            </Button>
            <SaveStatusLine status={status} onRetry={retry} />
          </Group>
        </Stack>
      </Stack>
    </Paper>
  )
}

function UsedByLine({ bikes, bikeTypeId }: { bikes: Bike[]; bikeTypeId: number }) {
  const used = usedBy(bikes, bikeTypeId)
  if (used.kind !== 'named') {
    return (
      <Text size="sm" c="dimmed">
        {usedByText(used)}
      </Text>
    )
  }
  return (
    <Text size="sm" c="dimmed">
      Used by{' '}
      {used.bikes.map((bike, index) => (
        <Fragment key={bike.id}>
          {index > 0 && ' and '}
          <Anchor component={Link} to={`/bikes/${bike.id}`} inherit>
            {bike.name}
          </Anchor>
        </Fragment>
      ))}
    </Text>
  )
}

function SaveStatusLine({ status, onRetry }: { status: SaveStatus; onRetry: () => void }) {
  if (status === 'error') {
    return (
      <Text size="xs" c="red" role="alert">
        Couldn&apos;t save.{' '}
        <Anchor component="button" type="button" size="xs" c="red" fw={600} onClick={onRetry} style={{ textDecoration: 'underline' }}>
          Try again
        </Anchor>
      </Text>
    )
  }
  return (
    <Text size="xs" c="dimmed" aria-live="polite">
      {status === 'saving' ? 'Saving…' : 'Saved · only affects bikes you set up from now on'}
    </Text>
  )
}
