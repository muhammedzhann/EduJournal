import { sendDocumentDownload } from '../../../services/academic/assessment-documents'
import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const { rows: [document] } = await query<{ file_name: string; file_data: Buffer }>(
    'SELECT file_name, file_data FROM public.admin_documents WHERE id = $1', [id]
  )
  if (!document) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  return sendDocumentDownload(event, document.file_name, document.file_data)
})
