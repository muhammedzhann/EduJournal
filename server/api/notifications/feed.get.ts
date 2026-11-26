import type { NotificationFeedItem } from '#shared/types/notifications'
import { activeAnnouncement, announcementAudience } from '../../services/academic/announcement-audience'
import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'

type FeedRow = Omit<NotificationFeedItem, 'created_at' | 'read_at'> & {
  created_at: Date
  read_at: Date | null
  unread: number
}

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { rows } = await query<FeedRow>(
    `WITH feed AS (
       SELECT 'personal' AS source, n.id, n.kind, NULL::text AS title, NULL::text AS message,
              FALSE AS important, n.created_at, n.read_at
       FROM public.notifications n WHERE $5::boolean AND n.user_id = $2
       UNION ALL
       SELECT 'announcement', a.id, 'announcement', a.title, left(a.message, 240), a.important, a.created_at, r.read_at
       FROM public.announcements a
       LEFT JOIN public.announcement_reads r ON r.announcement_id = a.id AND r.user_id = $2
       WHERE ${announcementAudience} AND ${activeAnnouncement} AND a.author_id IS DISTINCT FROM $2
     )
     SELECT *, (COUNT(*) FILTER (WHERE read_at IS NULL) OVER ())::int AS unread
     FROM feed ORDER BY (read_at IS NOT NULL), created_at DESC, source, id DESC LIMIT 50`,
    [user.role, user.id, user.teacherId, user.groupId, user.role === 'student' && user.showNotifications]
  )
  return {
    unread: rows[0]?.unread ?? 0,
    items: rows.map(({ unread: _unread, created_at, read_at, ...item }) => ({
      ...item, created_at: created_at.toISOString(), read_at: read_at?.toISOString() ?? null
    }))
  }
})
