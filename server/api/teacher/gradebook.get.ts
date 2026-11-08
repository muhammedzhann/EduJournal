import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })

  const assignments = await query(
    `SELECT ta.id, gs.group_id, gs.subject_id, gs.semester_id,
            g.name AS group_name, sub.name AS subject_name, sub.code AS subject_code,
            sem.academic_year, sem.term,
            sem.start_date::text AS start_date, sem.end_date::text AS end_date
     FROM public.teacher_assignments ta
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     JOIN public.groups g ON g.id = gs.group_id
     JOIN public.subjects sub ON sub.id = gs.subject_id
     JOIN public.semesters sem ON sem.id = gs.semester_id
     WHERE ta.teacher_id = $1
     ORDER BY sem.start_date DESC, g.name, sub.name`,
    [user.teacherId]
  )
  const requestedId = getQuery(event).assignmentId
  if (!requestedId) return { assignments: assignments.rows, students: [], assessments: [] }
  const assignmentId = positiveId(String(requestedId))
  const ownAssignment = assignments.rows.find((row) => row.id === assignmentId)
  if (!ownAssignment) throw createError({ statusCode: 404, message: 'Бекітілген топ-пән табылмады.' })

  const [students, assessments, groupAverage] = await Promise.all([
    query(
      `SELECT s.id, s.full_name, s.student_number,
              jsonb_object_agg(
                a.id::text,
                CASE WHEN gr.is_absent THEN 'НБ' ELSE gr.score::text END
              ) FILTER (WHERE a.id IS NOT NULL) AS grades,
              public.calculate_subject_average(s.id, gs.id) AS average_score
       FROM public.teacher_assignments ta
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       JOIN public.students s ON s.group_id = gs.group_id
       LEFT JOIN public.assessments a ON a.teacher_assignment_id = ta.id
       LEFT JOIN public.grades gr ON gr.assessment_id = a.id AND gr.student_id = s.id
       WHERE ta.id = $1
       GROUP BY s.id, gs.id
       ORDER BY s.full_name`,
      [assignmentId]
    ),
    query(
      `SELECT a.id, a.title, a.assessment_type, a.assessment_category, a.assessment_slot,
              (
                SELECT ROUND(
                  SUM(gr.score) / NULLIF(SUM(CASE WHEN gr.is_absent THEN 2 ELSE 1 END), 0),
                  1
                )
                FROM public.grades gr
                WHERE gr.assessment_id = a.id
              ) AS average_score,
              assessment_date::text AS assessment_date
       FROM public.assessments a
       WHERE a.teacher_assignment_id = $1
       ORDER BY a.assessment_date DESC`,
      [assignmentId]
    ),
    query(
      `SELECT ROUND(AVG(public.calculate_subject_average(s.id, gs.id)), 1) AS average_score
       FROM public.teacher_assignments ta
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       JOIN public.students s ON s.group_id = gs.group_id
       WHERE ta.id = $1`,
      [assignmentId]
    )
  ])
  return {
    assignments: assignments.rows,
    students: students.rows,
    assessments: assessments.rows,
    selectedAssignment: ownAssignment,
    groupAverage: groupAverage.rows[0]?.average_score ?? null
  }
})
