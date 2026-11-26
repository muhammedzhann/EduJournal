import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin', 'teacher')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const removed = await query(
    'DELETE FROM public.announcements WHERE id = $1 AND ($2 OR author_id = $3) RETURNING id',
    [id, user.role === 'admin', user.id]
  )
  if (!removed.rowCount) throw createError({ statusCode: 404 })
  return { success: true }
})
