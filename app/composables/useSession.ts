import type { AuthUser } from '#shared/types/authentication'

export function useSession() {
  const user = useState<AuthUser | null>('auth-user', () => null)
  const ready = useState('auth-ready', () => false)
  const requestFetch = useRequestFetch()

  async function refresh() {
    try {
      const result = await requestFetch<{ user: AuthUser }>('/api/auth/me')
      user.value = result.user
    } catch (error) {
      if (getResponseStatus(error) !== 401) throw error
      user.value = null
    } finally {
      ready.value = true
    }
    return user.value
  }

  async function logout() {
    await $fetch('/api/auth/logout', { method: 'POST' })
    user.value = null
    await navigateTo('/login')
  }

  return { user, ready, refresh, logout }
}

function getResponseStatus(error: unknown) {
  if (error && typeof error === 'object' && 'statusCode' in error) {
    return Number(error.statusCode)
  }
  if (error && typeof error === 'object' && 'status' in error) {
    return Number(error.status)
  }
  return 0
}
