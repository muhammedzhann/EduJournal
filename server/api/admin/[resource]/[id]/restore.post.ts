import { requireRole } from '../../../../utils/auth'
import { query } from '../../../../utils/db'
import { positiveId } from '../../../../utils/validation'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const resource = getRouterParam(event, 'resource')
  if (resource !== 'students' && resource !== 'teachers') {
    throw createError({ statusCode: 404, message: 'Аккаунт табылмады.' })
  }

  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const role = resource === 'students' ? 'student' : 'teacher'
  const result = await query(
    `UPDATE public.users AS account SET is_active = TRUE
     FROM public.${resource} AS profile
     WHERE profile.id = $1 AND account.id = profile.user_id AND account.role = $2
     RETURNING account.id`,
    [id, role]
  )
  if (!result.rows[0]) throw createError({ statusCode: 404, message: 'Аккаунт табылмады.' })
  return { success: true, isActive: true }
})
