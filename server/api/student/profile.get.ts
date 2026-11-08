import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  if (!user.studentId) throw createError({ statusCode: 403, message: 'Студент профилі тіркелмеген.' })
  const result = await query(
    `SELECT s.full_name, s.student_number, s.national_id, u.username, g.name AS group_name,
            g.course_number, u.created_at
     FROM public.students s
     JOIN public.users u ON u.id = s.user_id
     JOIN public.groups g ON g.id = s.group_id
     WHERE s.id = $1`,
    [user.studentId]
  )
  return result.rows[0]
})
