import type { WorkspaceNotification } from '#shared/types/notifications'
import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  setResponseHeader(event, 'Cache-Control', 'no-store')
  const result = await query<WorkspaceNotification>(
    `SELECT id, kind, created_at::text, read_at::text FROM public.notifications
      WHERE user_id = $1 ORDER BY id DESC LIMIT 50`,
    [user.id]
  )
  return { items: result.rows }
})
