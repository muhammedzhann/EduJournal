import { z } from 'zod'
import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'
import { positiveId, readBodySchema } from '../../utils/validation'

const schema = z.object({
  title: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(4000),
  groupId: z.string().nullable(),
  expiresOn: z.string().date().nullable(),
  important: z.boolean()
})

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'admin', 'teacher')
  const body = await readBodySchema(event, schema)
  const groupId = body.groupId === null ? null : positiveId(body.groupId)
  const result = await query<{ id: string }>(
    `INSERT INTO public.announcements (author_id, group_id, title, message, important, expires_on)
     SELECT $1, $2, $3, $4, $5, $6
     WHERE ($6::date IS NULL OR $6::date >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty')::date)
       AND (($2::bigint IS NULL AND $7 = 'admin') OR EXISTS (
         SELECT 1 FROM public.groups g WHERE g.id = $2 AND g.archived_at IS NULL
           AND ($7 = 'admin' OR EXISTS (
             SELECT 1 FROM public.teacher_assignments ta JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
             WHERE ta.teacher_id = $8 AND gs.group_id = g.id
           ))
       )) RETURNING id`,
    [user.id, groupId, body.title, body.message, body.important, body.expiresOn, user.role, user.teacherId]
  )
  const item = result.rows[0]
  if (!item) throw createError({ statusCode: 400, message: 'Рұқсат етілген топты және жарамды мерзімді таңдаңыз.' })
  setResponseStatus(event, 201)
  return item
})
