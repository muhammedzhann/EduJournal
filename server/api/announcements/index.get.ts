import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'
import { announcementAudience } from '../../services/academic/announcement-audience'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const [items, groups] = await Promise.all([
    query(
      `WITH today AS (SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty')::date AS day)
       SELECT a.id, a.title, a.message, a.important, a.expires_on::text,
              (a.created_at AT TIME ZONE 'Asia/Almaty')::date::text AS published_on,
              COALESCE(t.full_name, u.username) AS author_name, g.name AS group_name,
              COALESCE(a.expires_on < today.day, FALSE) AS expired,
              ($1 = 'admin' OR COALESCE(a.author_id = $2, FALSE)) AS can_delete
       FROM public.announcements a CROSS JOIN today
       LEFT JOIN public.users u ON u.id = a.author_id
       LEFT JOIN public.teachers t ON t.user_id = a.author_id
       LEFT JOIN public.groups g ON g.id = a.group_id
       WHERE $1 = 'admin' OR a.author_id = $2
          OR (${announcementAudience} AND ($1 = 'teacher' OR a.expires_on IS NULL OR a.expires_on >= today.day))
       ORDER BY expired, a.important DESC, a.created_at DESC, a.id DESC`,
      [user.role, user.id, user.teacherId, user.groupId]
    ),
    user.role === 'student' ? Promise.resolve({ rows: [] }) : query(
      `SELECT g.id, g.name FROM public.groups g
       WHERE g.archived_at IS NULL AND ($1 = 'admin' OR EXISTS (
         SELECT 1 FROM public.teacher_assignments ta JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
         WHERE ta.teacher_id = $2 AND gs.group_id = g.id
       )) ORDER BY g.name`, [user.role, user.teacherId]
    )
  ])
  return { items: items.rows, groups: groups.rows }
})
