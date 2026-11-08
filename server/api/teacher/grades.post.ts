import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { readBodySchema } from '../../utils/validation'
import { gradeInputSchema } from '../../utils/grade-schema'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const body = await readBodySchema(event, gradeInputSchema)
  const result = await query(
    `INSERT INTO public.grades (student_id, assessment_id, score, is_absent)
     SELECT s.id, a.id, CASE WHEN $4 THEN 0 ELSE $3 END, $4
     FROM public.students s
     JOIN public.assessments a ON a.id = $2
     JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     WHERE s.id = $1
       AND ta.teacher_id = $5
       AND s.group_id = gs.group_id
     ON CONFLICT (student_id, assessment_id)
     DO UPDATE SET score = EXCLUDED.score, is_absent = EXCLUDED.is_absent,
                   graded_at = CURRENT_TIMESTAMP,
                   updated_at = CURRENT_TIMESTAMP
     RETURNING id, student_id, assessment_id, score, is_absent, graded_at, updated_at`,
    [body.studentId, body.assessmentId, body.score ?? null, body.isAbsent === true, user.teacherId]
  )
  if (!result.rows[0]) {
    throw createError({ statusCode: 403, message: 'Бұл студент пен тапсырмаға баға қоюға рұқсатыңыз жоқ.' })
  }
  return { grade: result.rows[0] }
})
