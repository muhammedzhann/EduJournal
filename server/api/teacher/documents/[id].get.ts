import { sendDocumentDownload } from '../../../services/academic/assessment-documents'
import { requireDocumentTeacher } from '../../../services/academic/teacher-documents'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const teacherId = await requireDocumentTeacher(event)
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const { rows: [document] } = await query<{ file_name: string; file_data: Buffer }>(
    'SELECT file_name, file_data FROM public.teacher_documents WHERE teacher_id = $1 AND id = $2',
    [teacherId, id]
  )
  if (!document) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  return sendDocumentDownload(event, document.file_name, document.file_data)
})
