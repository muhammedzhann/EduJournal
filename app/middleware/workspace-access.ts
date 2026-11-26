import type { UserRole } from '#shared/types/authentication'

declare module '#app' {
  interface PageMeta {
    workspaceRole?: UserRole | 'authenticated'
  }
}

export default defineNuxtRouteMiddleware(async (to) => {
  const role = to.meta.workspaceRole
  if (!role) return

  const nuxt = useNuxtApp()
  const { ready, user, refresh } = useSession()
  const current = import.meta.client && nuxt.isHydrating && nuxt.payload.serverRendered && ready.value
    ? user.value
    : await refresh()
  if (!current) return navigateTo('/login')
  if (role !== 'authenticated' && current.role !== role) return navigateTo(`/${current.role}/dashboard`)
})
