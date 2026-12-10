import { Alert, Stack } from '@mantine/core'
import { useCurrentUser } from '../../api/queries'
import SettingsPageHeader from '../../components/settings/SettingsPageHeader'
import { DeleteAccountPanel, PasswordPanel, ProfilePanel, SignInMethodsPanel } from '../../components/settings/account/AccountPanels'
import PageLoader from '../../components/PageLoader'

// Settings → Account (docs/frontend-ui.md, "Settings pages"): Profile,
// Password, Sign-in methods and Delete account, each its own panel. Every
// action keeps today's endpoint and safeguards.
export default function AccountPage() {
  const { data: user, isPending, isError, error } = useCurrentUser()

  return (
    <Stack maw="var(--app-readable-width)">
      <SettingsPageHeader section="account" />

      {isPending && <PageLoader />}
      {isError && (
        <Alert color="red" title="Failed to load account">
          {error.message}
        </Alert>
      )}

      {user && (
        <>
          <ProfilePanel user={user} />
          <PasswordPanel user={user} />
          <SignInMethodsPanel user={user} />
          <DeleteAccountPanel user={user} />
        </>
      )}
    </Stack>
  )
}
