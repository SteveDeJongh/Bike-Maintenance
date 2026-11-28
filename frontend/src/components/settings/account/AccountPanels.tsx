import { useId, useState, type ReactNode } from 'react'
import { Alert, Anchor, Box, Button, Group, Paper, PasswordInput, Stack, Text, TextInput, Title, Tooltip } from '@mantine/core'
import { useForm } from '@mantine/form'
import { modals } from '@mantine/modals'
import { IconBrandGoogle, IconCheck } from '@tabler/icons-react'
import { useNavigate } from 'react-router-dom'
import { API_BASE_URL } from '../../../api/client'
import { applyApiErrors, formatApiError } from '../../../api/errors'
import { useDeleteAccount, useResendVerification, useUnlinkIdentity, useUpdateMe, useUpdateMyPassword } from '../../../api/mutations'
import AppModal from '../../AppModal'
import { confirmDelete } from '../../confirmDelete'
import StravaIconTile from '../../strava/StravaIconTile'
import { useIsMobile } from '../../../hooks/useIsMobile'
import { emailStatus, passwordRow, signInRows } from './accountModel'
import type { User } from '../../../types/models'

const TAP = { minHeight: 44 } as const

// A Settings → Account panel: a <section> named by its own heading, with an
// optional dimmed line and actions on the right.
function Panel({
  title,
  hint,
  actions,
  danger = false,
  children,
}: {
  title: string
  hint?: ReactNode
  actions?: ReactNode
  danger?: boolean
  children?: ReactNode
}) {
  const id = useId()
  return (
    <Paper
      component="section"
      aria-labelledby={id}
      withBorder
      radius="md"
      p="md"
      style={danger ? { borderColor: 'var(--mantine-color-red-outline)' } : undefined}
    >
      <Stack gap="sm">
        <Group justify="space-between" align="flex-start" wrap="nowrap" gap="sm">
          <Stack gap={2} style={{ minWidth: 0 }}>
            <Title id={id} order={4} fz="md">
              {title}
            </Title>
            {hint && (
              <Text size="sm" c="dimmed">
                {hint}
              </Text>
            )}
          </Stack>
          {actions}
        </Group>
        {children}
      </Stack>
    </Paper>
  )
}

export function ProfilePanel({ user }: { user: User }) {
  const phone = useIsMobile()
  const updateMe = useUpdateMe()
  const resend = useResendVerification()
  const [resent, setResent] = useState(false)
  const [baseErrors, setBaseErrors] = useState<string[]>([])
  const form = useForm({
    initialValues: { name: user.name, email: user.email ?? '' },
    validate: { name: (value) => (value.trim() ? null : 'Name is required') },
  })
  const status = emailStatus(user)

  function handleSubmit(values: { name: string; email: string }) {
    setBaseErrors([])
    updateMe.mutate({ name: values.name, email: values.email.trim() || undefined }, { onError: (err) => setBaseErrors(applyApiErrors(form, err)) })
  }

  const emailLabel = (
    <Group gap={8} wrap="nowrap" component="span">
      Email
      {status === 'verified' && (
        <Text span size="xs" c="teal" fw={500}>
          <IconCheck size={12} style={{ verticalAlign: '-1px' }} /> Verified
        </Text>
      )}
      {status === 'unverified' && (
        <Text span size="xs" c="orange" fw={500}>
          Not verified ·{' '}
          <Anchor
            component="button"
            type="button"
            size="xs"
            disabled={resent || resend.isPending}
            onClick={() => resend.mutate(undefined, { onSuccess: () => setResent(true) })}
          >
            {resent ? 'Sent' : 'Resend'}
          </Anchor>
        </Text>
      )}
    </Group>
  )
  const inputStyles = phone ? { input: { minHeight: 44 } } : undefined
  const save = (
    <Button type="submit" loading={updateMe.isPending} fullWidth={phone} style={phone ? TAP : undefined}>
      Save profile
    </Button>
  )

  return (
    <Panel title="Profile">
      <form onSubmit={form.onSubmit(handleSubmit)}>
        <Stack gap="sm">
          {baseErrors.length > 0 && (
            <Alert color="red">
              {baseErrors.map((message) => (
                <div key={message}>{message}</div>
              ))}
            </Alert>
          )}
          <Group align="flex-end" gap="sm" wrap="wrap">
            <TextInput label="Name" required style={{ flex: phone ? '1 1 100%' : '1 1 200px' }} styles={inputStyles} {...form.getInputProps('name')} />
            <TextInput
              label={emailLabel}
              type="email"
              style={{ flex: phone ? '1 1 100%' : '1 1 240px' }}
              styles={inputStyles}
              {...form.getInputProps('email')}
            />
            {!phone && save}
          </Group>
          {phone && save}
        </Stack>
      </form>
    </Panel>
  )
}

export function PasswordPanel({ user }: { user: User }) {
  const phone = useIsMobile()
  const [opened, setOpened] = useState(false)
  const [saved, setSaved] = useState(false)
  const row = passwordRow(user)

  return (
    <Panel
      title="Password"
      hint={saved ? 'Password saved.' : undefined}
      actions={
        <Button variant="outline" onClick={() => setOpened(true)} style={phone ? TAP : undefined}>
          {row.action}
        </Button>
      }
    >
      <PasswordModal
        opened={opened}
        user={user}
        onClose={() => setOpened(false)}
        onSaved={() => {
          setOpened(false)
          setSaved(true)
        }}
      />
    </Panel>
  )
}

// Today's inline set/change form, in a modal: the current password only
// when there is one, a new one of 8+ characters, the same server errors.
function PasswordModal({ opened, user, onClose, onSaved }: { opened: boolean; user: User; onClose: () => void; onSaved: () => void }) {
  if (!opened) return null
  return <PasswordForm user={user} onClose={onClose} onSaved={onSaved} />
}

function PasswordForm({ user, onClose, onSaved }: { user: User; onClose: () => void; onSaved: () => void }) {
  const updatePassword = useUpdateMyPassword()
  const [baseErrors, setBaseErrors] = useState<string[]>([])
  const form = useForm({
    initialValues: { current_password: '', password: '' },
    validate: { password: (value) => (value.length >= 8 ? null : 'Password must be at least 8 characters') },
  })

  const submit = form.onSubmit((values) => {
    setBaseErrors([])
    updatePassword.mutate(
      { current_password: user.has_password ? values.current_password : undefined, password: values.password },
      { onSuccess: onSaved, onError: (err) => setBaseErrors(applyApiErrors(form, err)) },
    )
  })

  return (
    <AppModal
      opened
      onClose={onClose}
      title={passwordRow(user).modalTitle}
      footer={
        <Group justify="flex-end" gap="sm">
          <Button variant="outline" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => submit()} loading={updatePassword.isPending}>
            Save password
          </Button>
        </Group>
      }
    >
      <form onSubmit={submit}>
        <Stack>
          {baseErrors.length > 0 && (
            <Alert color="red">
              {baseErrors.map((message) => (
                <div key={message}>{message}</div>
              ))}
            </Alert>
          )}
          {user.has_password && <PasswordInput label="Current password" required data-autofocus {...form.getInputProps('current_password')} />}
          <PasswordInput label="New password" required data-autofocus={!user.has_password || undefined} {...form.getInputProps('password')} />
          {/* Enter submits from either field. */}
          <button type="submit" hidden />
        </Stack>
      </form>
    </AppModal>
  )
}

function ProviderTile({ provider }: { provider: string }) {
  if (provider === 'strava') return <StravaIconTile size={36} />
  return (
    <Box
      w={36}
      h={36}
      style={{
        flexShrink: 0,
        borderRadius: 'var(--mantine-radius-md)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: 'var(--mantine-color-default-hover)',
        border: '1px solid var(--mantine-color-default-border)',
      }}
    >
      <IconBrandGoogle size={18} stroke={1.75} />
    </Box>
  )
}

export function SignInMethodsPanel({ user }: { user: User }) {
  const phone = useIsMobile()
  const unlink = useUnlinkIdentity()
  const rows = signInRows(user)

  return (
    <Panel title="Sign-in methods">
      <Stack gap={0}>
        {rows.map((row, index) => (
          <Group
            key={row.provider}
            justify="space-between"
            wrap="nowrap"
            gap="sm"
            py="sm"
            style={index === 0 ? undefined : { borderTop: '1px solid var(--mantine-color-default-border)' }}
          >
            <Group gap="sm" wrap="nowrap" style={{ minWidth: 0 }}>
              <ProviderTile provider={row.provider} />
              <Stack gap={0} style={{ minWidth: 0 }}>
                <Text size="sm" fw={600}>
                  {row.label}
                </Text>
                <Text size="xs" c="dimmed" truncate>
                  {row.detail}
                </Text>
              </Stack>
            </Group>
            {row.linked ? (
              <Tooltip label={row.unlinkDisabledReason} disabled={!row.unlinkDisabledReason} multiline w={240}>
                {/* A wrapper so the tooltip still shows on a disabled button. */}
                <span>
                  <Button
                    variant="outline"
                    disabled={row.unlinkDisabledReason !== null}
                    loading={unlink.isPending && unlink.variables === row.provider}
                    onClick={() => unlink.mutate(row.provider)}
                    style={phone ? TAP : undefined}
                  >
                    Unlink
                  </Button>
                </span>
              </Tooltip>
            ) : (
              <Button component="a" href={`${API_BASE_URL}/auth/${row.provider}`} style={phone ? TAP : undefined}>
                Link
              </Button>
            )}
          </Group>
        ))}
        {unlink.isError && (
          <Text c="red" size="sm">
            {formatApiError(unlink.error)}
          </Text>
        )}
        <Text size="xs" c="dimmed" pt="xs">
          Keep at least one way to sign in. Your password counts as one.
        </Text>
      </Stack>
    </Panel>
  )
}

export function DeleteAccountPanel({ user }: { user: User }) {
  const phone = useIsMobile()
  const deleteAccount = useDeleteAccount()
  const navigate = useNavigate()

  function afterDelete() {
    navigate('/login', { replace: true })
  }

  function handleDelete() {
    if (!user.has_password) {
      confirmDelete({
        title: 'Delete account',
        message: 'This permanently deletes your account and everything in it. This cannot be undone.',
        onConfirm: () => deleteAccount.mutate(undefined, { onSuccess: afterDelete }),
      })
      return
    }
    modals.open({
      title: 'Delete account',
      children: <DeleteAccountForm onConfirm={(password) => deleteAccount.mutate(password, { onSuccess: afterDelete })} />,
    })
  }

  return (
    <Panel
      title="Delete account"
      danger
      hint="Removes your bikes, parts, service history, synced rides and settings, and the app's Strava connection. This can't be undone."
      actions={
        <Button color="red" variant="outline" onClick={handleDelete} style={{ flexShrink: 0, ...(phone ? TAP : {}) }}>
          Delete account…
        </Button>
      }
    >
      {deleteAccount.isError && <Alert color="red">{formatApiError(deleteAccount.error)}</Alert>}
    </Panel>
  )
}

function DeleteAccountForm({ onConfirm }: { onConfirm: (password: string) => void }) {
  const [password, setPassword] = useState('')

  function handleSubmit() {
    onConfirm(password)
    modals.closeAll()
  }

  return (
    <Stack>
      <Text size="sm">Enter your password to permanently delete your account.</Text>
      <PasswordInput label="Password" value={password} onChange={(event) => setPassword(event.currentTarget.value)} />
      <Group justify="flex-end">
        <Button variant="default" onClick={() => modals.closeAll()}>
          Cancel
        </Button>
        <Button color="red" disabled={!password} onClick={handleSubmit}>
          Delete account
        </Button>
      </Group>
    </Stack>
  )
}
