import { z } from 'zod'
import { requireRole } from '../../../../utils/auth'
import { withTransaction } from '../../../../utils/db'
import { positiveId, readBodySchema } from '../../../../utils/validation'

const schema = z.object({ teacherIds: z.array(z.string()) })

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const documentId = positiveId(getRouterParam(event, 'id') ?? '')
  const body = await readBodySchema(event, schema)
  const teacherIds = [...new Set(body.teacherIds.map(positiveId))]

  await withTransaction(async (client) => {
    const { rows: [document] } = await client.query<{ can_share: boolean }>(
      `SELECT (student_id IS NULL AND category <> 'identity') AS can_share
       FROM public.admin_documents WHERE id = $1 FOR UPDATE`, [documentId]
    )
    if (!document) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
    if (!document.can_share) throw createError({ statusCode: 403, message: 'Бұл құжатқа мұғалімдерге қолжетімділік берілмейді.' })

    const allowed = await client.query(
      `SELECT t.id FROM public.teachers t JOIN public.users u ON u.id = t.user_id
       WHERE t.id = ANY($1::bigint[]) AND u.is_active AND u.role = 'teacher' FOR SHARE OF t, u`, [teacherIds]
    )
    if (allowed.rowCount !== teacherIds.length) throw createError({ statusCode: 400, message: 'Белсенді оқытушыларды таңдаңыз.' })

    await client.query('DELETE FROM public.admin_document_teacher_access WHERE document_id = $1', [documentId])
    await client.query(
      `INSERT INTO public.admin_document_teacher_access (document_id, teacher_id)
       SELECT $1, teacher_id FROM unnest($2::bigint[]) AS allowed(teacher_id)`, [documentId, teacherIds]
    )
  })
  return { teacherIds }
})
