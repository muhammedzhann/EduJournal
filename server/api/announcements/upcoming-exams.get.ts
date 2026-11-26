import type { UpcomingExamination } from '#shared/types/notifications'
import { teacherExamGroupScope } from '../../services/academic/exam-schedules'
import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin', 'teacher', 'student')
  const result = await query<UpcomingExamination>(
    `SELECT e.id, s.name AS subject_name, g.name AS group_name, e.exam_date::text,
            to_char(e.start_time, 'HH24:MI') AS start_time, e.classroom
     FROM public.examinations e
     JOIN public.group_subjects gs ON gs.id = e.group_subject_id
     JOIN public.groups g ON g.id = gs.group_id
     JOIN public.subjects s ON s.id = gs.subject_id
     WHERE g.archived_at IS NULL AND (e.exam_date + e.start_time) >= CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty'
       AND ($1 = 'admin' OR ($1 = 'student' AND g.id = $3) OR ($1 = 'teacher' AND ${teacherExamGroupScope('$2')}))
     ORDER BY e.exam_date, e.start_time, e.id LIMIT 5`, [user.role, user.teacherId, user.groupId]
  )
  return { items: result.rows }
})
