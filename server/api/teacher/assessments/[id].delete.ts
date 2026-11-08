import { withTransaction } from '../../../utils/db'
import { requireRole } from '../../../utils/auth'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  return withTransaction(async (client) => {
    const assessment = await client.query(
      `SELECT a.id FROM public.assessments a
       JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
       WHERE a.id = $1 AND ta.teacher_id = $2
       FOR UPDATE OF a`,
      [id, user.teacherId]
    )
    if (!assessment.rows[0]) throw createError({ statusCode: 404, message: 'Бағалау табылмады.' })

    const grades = await client.query(
      'DELETE FROM public.grades WHERE assessment_id = $1 RETURNING id',
      [id]
    )
    return { success: true, clearedGrades: grades.rowCount ?? 0 }
  })
})
