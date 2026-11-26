import { sendDocumentDownload } from '../../../../services/academic/assessment-documents'
import { requireDocumentTeacher } from '../../../../services/academic/teacher-documents'
import { query } from '../../../../utils/db'
import { positiveId } from '../../../../utils/validation'

export default defineEventHandler(async (event) => {
  const teacherId = await requireDocumentTeacher(event)
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const { rows: [document] } = await query<{ file_name: string; file_data: Buffer }>(
    `SELECT d.file_name, d.file_data FROM public.admin_documents d
     JOIN public.admin_document_teacher_access access ON access.document_id = d.id
     WHERE access.teacher_id = $1 AND d.id = $2 AND d.student_id IS NULL AND d.category <> 'identity'`, [teacherId, id]
  )
  if (!document) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  return sendDocumentDownload(event, document.file_name, document.file_data)
})
