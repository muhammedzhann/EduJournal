import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })

  const assessmentId = positiveId(getRouterParam(event, 'assessmentId') ?? '')
  const studentId = positiveId(String(getQuery(event).studentId ?? ''))
  const permission = await query(
    `SELECT 1
     FROM public.assessments a
     JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     JOIN public.students s ON s.id = $2 AND s.group_id = gs.group_id
     WHERE a.id = $1 AND ta.teacher_id = $3`,
    [assessmentId, studentId, user.teacherId]
  )
  if (!permission.rows[0]) {
    throw createError({ statusCode: 403, message: 'Бұл студенттің бағасын өзгертуге рұқсатыңыз жоқ.' })
  }

  const deleted = await query(
    'DELETE FROM public.grades WHERE assessment_id = $1 AND student_id = $2 RETURNING id',
    [assessmentId, studentId]
  )
  return { success: true, removed: Boolean(deleted.rows[0]) }
})
