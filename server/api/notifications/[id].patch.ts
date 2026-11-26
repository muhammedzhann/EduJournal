import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const result = await query<{ read_at: string }>(
    `UPDATE public.notifications SET read_at = COALESCE(read_at, CURRENT_TIMESTAMP)
      WHERE id = $1 AND user_id = $2 RETURNING read_at::text`,
    [id, user.id]
  )
  const item = result.rows[0]
  if (!item) throw createError({ statusCode: 404 })
  return item
})
