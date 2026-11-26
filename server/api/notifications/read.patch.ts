import { z } from 'zod'
import { activeAnnouncement, announcementAudience } from '../../services/academic/announcement-audience'
import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'
import { positiveId, readBodySchema } from '../../utils/validation'

const schema = z.discriminatedUnion('source', [
  z.object({ source: z.literal('all') }),
  z.object({ source: z.literal('personal'), id: z.string() }),
  z.object({ source: z.literal('announcement'), id: z.string() })
])

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBodySchema(event, schema)
  const id = body.source === 'all' ? null : positiveId(body.id)
  await query(
    `WITH personal AS (
       UPDATE public.notifications n SET read_at = CURRENT_TIMESTAMP
       WHERE $5::boolean AND n.user_id = $2 AND n.read_at IS NULL
         AND ($6 = 'all' OR ($6 = 'personal' AND n.id = $7))
     )
     INSERT INTO public.announcement_reads (user_id, announcement_id)
     SELECT $2, a.id FROM public.announcements a
     WHERE ($6 = 'all' OR ($6 = 'announcement' AND a.id = $7))
       AND ${announcementAudience} AND ${activeAnnouncement} AND a.author_id IS DISTINCT FROM $2
     ON CONFLICT DO NOTHING`,
    [user.role, user.id, user.teacherId, user.groupId, user.role === 'student' && user.showNotifications, body.source, id]
  )
  return { success: true }
})
