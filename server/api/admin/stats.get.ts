import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const result = await query<{
    students: string
    teachers: string
    groups: string
    subjects: string
    average_score: string | null
    active_accounts: string
  }>(
    `SELECT
       (SELECT COUNT(*) FROM public.students) AS students,
       (SELECT COUNT(*) FROM public.teachers) AS teachers,
       (SELECT COUNT(*) FROM public.groups WHERE archived_at IS NULL) AS groups,
       (SELECT COUNT(*) FROM public.subjects) AS subjects,
       (SELECT ROUND(AVG(public.calculate_subject_average(s.id, gs.id)), 1)
        FROM public.students s
        JOIN public.group_subjects gs ON gs.group_id = s.group_id) AS average_score,
       (SELECT COUNT(*) FROM public.users WHERE is_active = TRUE) AS active_accounts`
  )
  return result.rows[0]
})
