import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

const resourceQueries = {
  students: `SELECT s.id, s.user_id, u.username, u.is_active, s.full_name,
                    s.group_id, g.name AS group_name, s.student_number, s.national_id
             FROM public.students s
             JOIN public.users u ON u.id = s.user_id
             JOIN public.groups g ON g.id = s.group_id
             ORDER BY s.full_name`,
  teachers: `SELECT t.id, t.user_id, u.username, u.is_active, t.full_name, t.department,
                    ARRAY(
                      SELECT DISTINCT gs.subject_id::text
                      FROM public.teacher_assignments ta
                      JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
                      WHERE ta.teacher_id = t.id
                    ) AS subject_ids
             FROM public.teachers t
             JOIN public.users u ON u.id = t.user_id
             ORDER BY t.full_name`,
  groups: `SELECT g.id, g.name, g.course_number, g.created_at,
                  COUNT(DISTINCT s.id)::int AS student_count
           FROM public.groups g
           LEFT JOIN public.students s ON s.group_id = g.id
           WHERE g.archived_at IS NULL
           GROUP BY g.id
           ORDER BY g.course_number, g.name`,
  subjects: `SELECT id, name, code FROM public.subjects ORDER BY name`,
  assignments: `SELECT ta.id, ta.teacher_id, t.full_name AS teacher_name,
                       s.id AS subject_id, s.name AS subject_name,
                       s.code AS subject_code, g.id AS group_id, g.name AS group_name,
                       sem.id AS semester_id, sem.academic_year, sem.term,
                       sem.start_date::text AS start_date, sem.end_date::text AS end_date
                FROM public.teacher_assignments ta
                JOIN public.teachers t ON t.id = ta.teacher_id
                JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
                JOIN public.groups g ON g.id = gs.group_id
                JOIN public.subjects s ON s.id = gs.subject_id
                JOIN public.semesters sem ON sem.id = gs.semester_id
                ORDER BY g.name, s.name`,
  schedule: `SELECT entry.id, entry.teacher_assignment_id AS assignment_id,
                    entry.day_of_week, to_char(entry.start_time, 'HH24:MI') AS start_time,
                    to_char(entry.end_time, 'HH24:MI') AS end_time,
                    entry.classroom AS room, entry.lesson_type, g.name AS group_name,
                    s.id AS subject_id, s.code AS subject_code, s.name AS subject_name,
                    t.id AS teacher_id, t.full_name AS teacher_name, sem.id AS semester_id,
                    sem.academic_year, sem.term,
                    sem.start_date::text AS start_date, sem.end_date::text AS end_date
             FROM public.schedule_entries entry
             JOIN public.teacher_assignments ta ON ta.id = entry.teacher_assignment_id
             JOIN public.teachers t ON t.id = ta.teacher_id
             JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
             JOIN public.groups g ON g.id = gs.group_id
             JOIN public.subjects s ON s.id = gs.subject_id
             JOIN public.semesters sem ON sem.id = gs.semester_id
             ORDER BY entry.day_of_week, entry.start_time, g.name, s.name`
} as const

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const resource = getRouterParam(event, 'resource')
  if (!resource || !Object.hasOwn(resourceQueries, resource)) {
    throw createError({ statusCode: 404, message: 'Ресурс табылмады.' })
  }
  const rows = await query(resourceQueries[resource as keyof typeof resourceQueries])
  return { items: rows.rows }
})
