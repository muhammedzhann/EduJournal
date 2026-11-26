import type { ScheduledExamination } from '#shared/types/examinations'
import { query } from '../../utils/db'

export function teacherExamGroupScope(teacherIdParameter: '$1' | '$2') {
  return `EXISTS (
    SELECT 1 FROM public.teacher_assignments ta
    JOIN public.group_subjects assigned ON assigned.id = ta.group_subject_id
    WHERE ta.teacher_id = ${teacherIdParameter} AND assigned.group_id = gs.group_id
  )`
}

export async function listAssignedExams(role: 'student' | 'teacher', profileId: string) {
  const scope = role === 'student'
    ? 'EXISTS (SELECT 1 FROM public.students student WHERE student.id = $1 AND student.group_id = gs.group_id)'
    : teacherExamGroupScope('$1')
  const { rows } = await query<ScheduledExamination>(
    `SELECT e.id, e.group_subject_id AS course_id, e.exam_date::text,
            to_char(e.start_time, 'HH24:MI') AS start_time, e.duration_minutes, e.classroom, e.exam_type, e.instructions,
            s.name AS subject_name, s.code AS subject_code, g.name AS group_name, sem.academic_year, sem.term,
            (e.exam_date + e.start_time >= CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty') AS is_upcoming
     FROM public.examinations e
     JOIN public.group_subjects gs ON gs.id = e.group_subject_id
     JOIN public.groups g ON g.id = gs.group_id
     JOIN public.subjects s ON s.id = gs.subject_id
     JOIN public.semesters sem ON sem.id = gs.semester_id
     WHERE ${scope}
     ORDER BY e.exam_date, e.start_time, s.name, e.id`,
    [profileId]
  )
  return { items: rows }
}
