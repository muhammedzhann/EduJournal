import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const [assignments, assessments] = await Promise.all([
    query(
      `SELECT ta.id, g.name AS group_name, sub.name AS subject_name,
              sem.academic_year, sem.term, sem.start_date::text, sem.end_date::text, sem.session_end_date::text
       FROM public.teacher_assignments ta
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       JOIN public.semesters sem ON sem.id = gs.semester_id
       JOIN public.groups g ON g.id = gs.group_id
       JOIN public.subjects sub ON sub.id = gs.subject_id
       WHERE ta.teacher_id = $1 ORDER BY g.name, sub.name`,
      [user.teacherId]
    ),
    query(
      `SELECT a.id, a.title, a.assessment_type, a.assessment_category, a.assessment_slot,
              a.assessment_date::text AS assessment_date, a.document_name,
              ta.id AS assignment_id, g.name AS group_name, sub.name AS subject_name,
              gs.semester_id, sem.academic_year, sem.term
       FROM public.assessments a
       JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       JOIN public.semesters sem ON sem.id = gs.semester_id
       JOIN public.groups g ON g.id = gs.group_id
       JOIN public.subjects sub ON sub.id = gs.subject_id
       WHERE ta.teacher_id = $1
       ORDER BY a.assessment_date DESC, a.id DESC`,
      [user.teacherId]
    )
  ])
  return { assignments: assignments.rows, items: assessments.rows }
})
