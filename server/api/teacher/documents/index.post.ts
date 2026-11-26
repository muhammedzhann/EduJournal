import { z } from 'zod'
import { teacherDocumentCategories } from '#shared/types/admin-documents'
import { readMultipartDocument } from '../../../services/academic/assessment-documents'
import { requireDocumentTeacher, teacherDocumentStudentScope } from '../../../services/academic/teacher-documents'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

const schema = z.object({
  category: z.enum(teacherDocumentCategories),
  description: z.string().trim().max(500),
  studentId: z.string().nullable()
})

export default defineEventHandler(async (event) => {
  const teacherId = await requireDocumentTeacher(event)
  const { body, document } = await readMultipartDocument(event, schema, 'metadata')
  if (!document) throw createError({ statusCode: 400, message: 'Файлды таңдаңыз.' })
  const studentId = body.studentId === null ? null : positiveId(body.studentId)
  const { rows: [created] } = await query<{ id: string }>(
    `INSERT INTO public.teacher_documents (teacher_id, student_id, category, description, file_name, file_data)
     SELECT $1, $2, $3, $4, $5, $6
     WHERE $2::bigint IS NULL OR EXISTS (
       SELECT 1 FROM public.students s WHERE s.id = $2 AND ${teacherDocumentStudentScope} FOR SHARE OF s
     ) RETURNING id`,
    [teacherId, studentId, body.category, body.description, document.name, document.data]
  )
  if (!created) throw createError({ statusCode: 403, message: 'Өз тобыңыздағы студентті таңдаңыз.' })
  setResponseStatus(event, 201)
  return created
})
