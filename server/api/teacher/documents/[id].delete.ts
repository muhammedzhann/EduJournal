import { requireDocumentTeacher } from '../../../services/academic/teacher-documents'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const teacherId = await requireDocumentTeacher(event)
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const result = await query('DELETE FROM public.teacher_documents WHERE teacher_id = $1 AND id = $2 RETURNING id', [teacherId, id])
  if (!result.rowCount) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  return { success: true }
})
