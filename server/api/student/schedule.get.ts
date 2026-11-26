import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  if (!user.studentId) {
    throw createError({ statusCode: 403, message: 'Студент профилі тіркелмеген.' })
  }

  const filters = getQuery(event)
  const semesterId = filters.semesterId ? positiveId(String(filters.semesterId)) : null
  const [schedule, semesters] = await Promise.all([
    query(
      `SELECT entry.id, entry.day_of_week,
              to_char(entry.start_time, 'HH24:MI') AS start_time,
              to_char(entry.end_time, 'HH24:MI') AS end_time,
              entry.classroom AS room, g.name AS group_name,
              sub.name AS subject_name, t.full_name AS teacher_name,
              sem.id AS semester_id, sem.academic_year, sem.term,
              sem.start_date::text AS start_date, sem.end_date::text AS end_date
       FROM public.schedule_entries entry
       JOIN public.teacher_assignments ta ON ta.id = entry.teacher_assignment_id
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       JOIN public.groups g ON g.id = gs.group_id
       JOIN public.subjects sub ON sub.id = gs.subject_id
       JOIN public.teachers t ON t.id = ta.teacher_id
       JOIN public.semesters sem ON sem.id = gs.semester_id
       JOIN public.students s ON s.group_id = gs.group_id
       WHERE s.id = $1
         AND ($2::bigint IS NULL OR gs.semester_id = $2)
       ORDER BY entry.day_of_week, entry.start_time, sub.name`,
      [user.studentId, semesterId]
    ),
    query(
      `SELECT id, academic_year, term,
              start_date::text AS start_date, end_date::text AS end_date, session_end_date::text AS session_end_date
       FROM public.semesters
       ORDER BY academic_year DESC, term DESC`
    )
  ])
  return { items: schedule.rows, semesters: semesters.rows }
})
