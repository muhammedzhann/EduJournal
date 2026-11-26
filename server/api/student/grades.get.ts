import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  if (!user.studentId) throw createError({ statusCode: 403, message: 'Студент профилі тіркелмеген.' })

  const filters = getQuery(event)
  const subjectId = filters.subjectId ? positiveId(String(filters.subjectId)) : null
  const semesterId = filters.semesterId ? positiveId(String(filters.semesterId)) : null
  const [result, averages] = await Promise.all([
    query(
    `SELECT a.id AS assessment_id, a.title, a.assessment_type,
            a.assessment_category, a.assessment_slot,
            a.assessment_date::text AS assessment_date, a.document_name,
            sub.id AS subject_id, sub.name AS subject_name, sub.code AS subject_code,
            ta.id AS teacher_assignment_id, gs.id AS group_subject_id, gs.semester_id,
            sem.academic_year, sem.term, sem.start_date::text AS semester_start_date,
            t.full_name AS teacher_name, gr.score, gr.is_absent, gr.graded_at
     FROM public.assessments a
     JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     JOIN public.semesters sem ON sem.id = gs.semester_id
     JOIN public.subjects sub ON sub.id = gs.subject_id
     JOIN public.teachers t ON t.id = ta.teacher_id
     JOIN public.students s ON s.id = $1
     LEFT JOIN public.grades gr
       ON gr.assessment_id = a.id AND gr.student_id = s.id
     WHERE (s.group_id = gs.group_id OR gr.id IS NOT NULL)
       AND ($2::bigint IS NULL OR gs.subject_id = $2)
       AND ($3::bigint IS NULL OR gs.semester_id = $3)
     ORDER BY a.assessment_date DESC, sub.name, a.title, a.id`,
    [user.studentId, subjectId, semesterId]
    ),
    query(
      `WITH academic_date AS (
         SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty')::date AS today
       ), subject_averages AS (
         SELECT gs.id, gs.semester_id, sub.name AS subject_name, sem.academic_year,
                sem.term, sem.start_date::text AS start_date,
                sem.start_date <= academic_date.today AS has_started,
                academic_date.today BETWEEN sem.start_date AND COALESCE(sem.session_end_date, sem.end_date) AS is_current,
                public.calculate_subject_average($1, gs.id) AS average_score
         FROM public.students s
         JOIN public.group_subjects gs ON (
           gs.group_id = s.group_id OR EXISTS (
             SELECT 1
             FROM public.grades historical
             JOIN public.assessments a ON a.id = historical.assessment_id
             JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
             WHERE historical.student_id = s.id AND ta.group_subject_id = gs.id
           )
         )
         JOIN public.subjects sub ON sub.id = gs.subject_id
         JOIN public.semesters sem ON sem.id = gs.semester_id
         CROSS JOIN academic_date
         WHERE s.id = $1
           AND ($2::bigint IS NULL OR gs.subject_id = $2)
           AND ($3::bigint IS NULL OR gs.semester_id = $3)
       )
       SELECT id, semester_id, subject_name, academic_year, term, start_date, has_started, is_current, average_score,
              ROUND(AVG(average_score) OVER (), 1) AS overall_average,
              ROUND(AVG(average_score) OVER (PARTITION BY semester_id), 1) AS period_average
       FROM subject_averages
       ORDER BY start_date DESC, semester_id, subject_name`,
      [user.studentId, subjectId, semesterId]
    )
  ])
  return {
    items: result.rows,
    averageScore: averages.rows[0]?.overall_average ?? null,
    subjectAverages: averages.rows.map(({ overall_average: _overallAverage, ...item }) => item)
  }
})
