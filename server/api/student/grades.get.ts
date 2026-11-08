import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  if (!user.studentId) throw createError({ statusCode: 403, message: 'Студент профилі тіркелмеген.' })

  const filters = getQuery(event)
  const subjectId = filters.subjectId ? positiveId(String(filters.subjectId)) : null
  const semesterId = filters.semesterId ? positiveId(String(filters.semesterId)) : null
  const [result, average] = await Promise.all([
    query(
    `SELECT a.id AS assessment_id, a.title, a.assessment_type,
            a.assessment_category, a.assessment_slot,
            a.assessment_date::text AS assessment_date,
            sub.id AS subject_id, sub.name AS subject_name, sub.code AS subject_code,
            ta.id AS teacher_assignment_id, gs.id AS group_subject_id, gs.semester_id,
            sem.start_date::text AS semester_start_date,
            t.full_name AS teacher_name, gr.score, gr.is_absent, gr.graded_at
     FROM public.assessments a
     JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     JOIN public.semesters sem ON sem.id = gs.semester_id
     JOIN public.subjects sub ON sub.id = gs.subject_id
     JOIN public.teachers t ON t.id = ta.teacher_id
     JOIN public.students s ON s.group_id = gs.group_id
     LEFT JOIN public.grades gr
       ON gr.assessment_id = a.id AND gr.student_id = s.id
     WHERE s.id = $1
       AND ($2::bigint IS NULL OR gs.subject_id = $2)
       AND ($3::bigint IS NULL OR gs.semester_id = $3)
     ORDER BY a.assessment_date DESC, sub.name, a.title`,
    [user.studentId, subjectId, semesterId]
    ),
    query(
      `SELECT ROUND(AVG(public.calculate_subject_average($1, gs.id)), 1) AS average_score
       FROM public.students s
       JOIN public.group_subjects gs ON gs.group_id = s.group_id
       WHERE s.id = $1
         AND ($2::bigint IS NULL OR gs.subject_id = $2)
         AND ($3::bigint IS NULL OR gs.semester_id = $3)`,
      [user.studentId, subjectId, semesterId]
    )
  ])
  return {
    items: result.rows,
    averageScore: average.rows[0]?.average_score ?? null
  }
})
