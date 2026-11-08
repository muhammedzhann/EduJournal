import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const result = await query(
    `SELECT COUNT(DISTINCT gs.group_id)::int AS group_count,
            COUNT(DISTINCT gs.subject_id)::int AS subject_count,
            COUNT(DISTINCT a.id)::int AS assessment_count,
            COUNT(DISTINCT gr.id)::int AS graded_count,
            (
              SELECT ROUND(AVG(public.calculate_subject_average(s.id, student_gs.id)), 1)
              FROM public.teacher_assignments teacher_ta
              JOIN public.group_subjects student_gs ON student_gs.id = teacher_ta.group_subject_id
              JOIN public.students s ON s.group_id = student_gs.group_id
              WHERE teacher_ta.teacher_id = $1
            ) AS average_score
     FROM public.teacher_assignments ta
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     LEFT JOIN public.assessments a ON a.teacher_assignment_id = ta.id
     LEFT JOIN public.grades gr ON gr.assessment_id = a.id
     WHERE ta.teacher_id = $1`,
    [user.teacherId]
  )
  return result.rows[0]
})
