import type { ExaminationSchedule, ExaminationCourse } from '#shared/types/examinations'
import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'

const courseTeacherNames = `ARRAY(
  SELECT DISTINCT t.full_name FROM public.teacher_assignments ta
  JOIN public.teachers t ON t.id = ta.teacher_id
  WHERE ta.group_subject_id = gs.id ORDER BY t.full_name
) AS teacher_names`

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const [schedule, courses] = await Promise.all([
    query<ExaminationSchedule['items'][number]>(
      `SELECT e.id, e.group_subject_id AS course_id, e.exam_date::text, to_char(e.start_time, 'HH24:MI') AS start_time,
              e.duration_minutes, e.classroom, e.exam_type, e.instructions,
              s.name AS subject_name, s.code AS subject_code, g.name AS group_name, sem.academic_year, sem.term,
              ${courseTeacherNames}
       FROM public.examinations e
       JOIN public.group_subjects gs ON gs.id = e.group_subject_id
       JOIN public.groups g ON g.id = gs.group_id
       JOIN public.subjects s ON s.id = gs.subject_id
       JOIN public.semesters sem ON sem.id = gs.semester_id
       ORDER BY e.exam_date, e.start_time, g.name, s.name, e.id`
    ),
    query<ExaminationCourse>(
      `SELECT gs.id, s.name AS subject_name, s.code AS subject_code, g.name AS group_name, sem.academic_year, sem.term,
              CASE WHEN sem.session_end_date IS NOT NULL THEN (sem.end_date + 1)::text END AS session_start,
              sem.session_end_date::text AS session_end,
              (g.archived_at IS NULL AND sem.session_end_date IS NOT NULL) AS available,
              ${courseTeacherNames}
       FROM public.group_subjects gs
       JOIN public.groups g ON g.id = gs.group_id
       JOIN public.subjects s ON s.id = gs.subject_id
       JOIN public.semesters sem ON sem.id = gs.semester_id
       WHERE (g.archived_at IS NULL AND sem.session_end_date IS NOT NULL)
          OR EXISTS (SELECT 1 FROM public.examinations e WHERE e.group_subject_id = gs.id)
       ORDER BY sem.start_date DESC, g.name, s.name`
    )
  ])
  return { items: schedule.rows, courses: courses.rows }
})
