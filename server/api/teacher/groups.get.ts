import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const result = await query(
    `SELECT g.id, g.name AS group_name, g.course_number,
            COUNT(DISTINCT s.id)::int AS student_count,
            COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object(
                  'id', subjects.id,
                  'name', subjects.name,
                  'term', subjects.term
                )
                ORDER BY subjects.name, subjects.term
              )
              FROM (
                SELECT DISTINCT sub.id, sub.name, sem.term
                FROM public.teacher_assignments subject_ta
                JOIN public.group_subjects subject_gs ON subject_gs.id = subject_ta.group_subject_id
                JOIN public.subjects sub ON sub.id = subject_gs.subject_id
                JOIN public.semesters sem ON sem.id = subject_gs.semester_id
                WHERE subject_ta.teacher_id = $1 AND subject_gs.group_id = g.id
              ) subjects
            ), '[]'::jsonb) AS subjects,
            COALESCE((
              SELECT jsonb_agg(
                jsonb_build_object('id', students.id, 'full_name', students.full_name)
                ORDER BY students.full_name
              )
              FROM public.students students
              WHERE students.group_id = g.id
            ), '[]'::jsonb) AS students
      FROM public.teacher_assignments ta
      JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
      JOIN public.groups g ON g.id = gs.group_id
      LEFT JOIN public.students s ON s.group_id = g.id
      WHERE ta.teacher_id = $1
      GROUP BY g.id
      ORDER BY g.name`,
    [user.teacherId]
  )
  return { items: result.rows }
})
