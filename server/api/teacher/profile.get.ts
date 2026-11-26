import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  const result = await query<{ full_name: string; username: string; department: string }>(
    `SELECT t.full_name, u.username, t.department
     FROM public.teachers t
     JOIN public.users u ON u.id = t.user_id
     WHERE t.user_id = $1`,
    [user.id]
  )
  const profile = result.rows[0]
  if (!profile) throw createError({ statusCode: 404, message: 'Оқытушы профилі тіркелмеген.' })
  return profile
})
