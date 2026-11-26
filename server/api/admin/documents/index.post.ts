import { z } from 'zod'
import { documentCategories } from '#shared/types/admin-documents'
import { readMultipartDocument } from '../../../services/academic/assessment-documents'
import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

const schema = z.object({
  category: z.enum(documentCategories),
  description: z.string().trim().max(500),
  studentId: z.string().nullable()
})

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const { body, document } = await readMultipartDocument(event, schema, 'metadata')
  if (!document) throw createError({ statusCode: 400, message: 'Файлды таңдаңыз.' })
  const result = await query<{ id: string }>(
    `INSERT INTO public.admin_documents (student_id, category, description, file_name, file_data)
     VALUES ($1, $2, $3, $4, $5) RETURNING id`,
    [body.studentId === null ? null : positiveId(body.studentId), body.category, body.description, document.name, document.data]
  )
  setResponseStatus(event, 201)
  return { id: result.rows[0]?.id }
})
