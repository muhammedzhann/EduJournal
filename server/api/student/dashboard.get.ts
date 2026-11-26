import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  if (!user.studentId) throw createError({ statusCode: 403, message: 'Студент профилі тіркелмеген.' })

  const [result, subjects, semesters] = await Promise.all([
    query(
    `SELECT s.full_name, s.student_number, g.name AS group_name, g.course_number,
            (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty')::date::text AS today,
            COUNT(DISTINCT gs.subject_id)::int AS subject_count,
            COUNT(DISTINCT a.id)::int AS assessment_count,
            (
              SELECT ROUND(AVG(public.calculate_subject_average(s.id, student_gs.id)), 1)
              FROM public.group_subjects student_gs
              WHERE student_gs.group_id = s.group_id
            ) AS average_score
     FROM public.students s
     JOIN public.groups g ON g.id = s.group_id
     LEFT JOIN public.group_subjects gs ON gs.group_id = g.id
     LEFT JOIN public.teacher_assignments ta ON ta.group_subject_id = gs.id
     LEFT JOIN public.assessments a ON a.teacher_assignment_id = ta.id
     LEFT JOIN public.grades gr ON gr.assessment_id = a.id AND gr.student_id = s.id
     WHERE s.id = $1
     GROUP BY s.id, g.id`,
    [user.studentId]
     ),
     query(
       `WITH subject_performance AS (
          SELECT gs.id AS group_subject_id, student.id AS student_id,
                 public.calculate_subject_average(student.id, gs.id) AS average_score
          FROM public.group_subjects gs
          JOIN public.students student ON student.group_id = gs.group_id
          WHERE gs.group_id = (SELECT group_id FROM public.students WHERE id = $1)
          GROUP BY gs.id, student.id
        ), ranked_performance AS (
          SELECT group_subject_id, student_id, average_score,
                 RANK() OVER (
                   PARTITION BY group_subject_id
                   ORDER BY average_score DESC NULLS LAST
                 ) AS rating
          FROM subject_performance
        )
        SELECT gs.id AS group_subject_id, sub.id, sub.name, sub.code,
               sem.id AS semester_id, sem.academic_year, sem.term,
               sem.start_date::text AS start_date, sem.end_date::text AS end_date,
               COALESCE(string_agg(DISTINCT t.full_name, ', ' ORDER BY t.full_name), 'Оқытушы бекітілмеген')
                 AS teacher_name,
               own.average_score, own.rating
        FROM public.students student
        JOIN public.group_subjects gs ON gs.group_id = student.group_id
        JOIN public.subjects sub ON sub.id = gs.subject_id
        JOIN public.semesters sem ON sem.id = gs.semester_id
        LEFT JOIN public.teacher_assignments ta ON ta.group_subject_id = gs.id
        LEFT JOIN public.teachers t ON t.id = ta.teacher_id
        LEFT JOIN ranked_performance own
          ON own.group_subject_id = gs.id AND own.student_id = student.id
        WHERE student.id = $1
        GROUP BY gs.id, sub.id, sem.id, own.average_score, own.rating
        ORDER BY sem.start_date DESC, sub.name`,
       [user.studentId]
     ),
     query(
       `SELECT DISTINCT sem.id, sem.academic_year, sem.term,
               sem.start_date::text AS start_date, sem.end_date::text AS end_date,
               sem.session_end_date::text AS session_end_date
        FROM public.students student
        JOIN public.group_subjects gs ON gs.group_id = student.group_id
        JOIN public.semesters sem ON sem.id = gs.semester_id
        WHERE student.id = $1
        ORDER BY start_date DESC`,
       [user.studentId]
     )
  ])
  return { profile: result.rows[0], subjects: subjects.rows, semesters: semesters.rows }
})
