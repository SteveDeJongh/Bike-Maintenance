import { useNavigate } from 'react-router-dom'
import { useLogout } from '../api/mutations'

// Sign out, then the login page -- the one action behind every "Sign out"
// (the header's user menu, the More sheet, the phone Settings list).
export function useSignOut(): () => void {
  const logout = useLogout()
  const navigate = useNavigate()
  return () => logout.mutate(undefined, { onSuccess: () => navigate('/login', { replace: true }) })
}
