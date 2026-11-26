import { sendDocumentDownload } from '../../../services/academic/assessment-documents'
import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student', 'teacher')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const result = await query<{ document_name: string; document_data: Buffer }>(
    `SELECT a.document_name, a.document_data
     FROM public.assessments a
     JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
     JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
     WHERE a.id = $1 AND a.document_data IS NOT NULL AND (
       ta.teacher_id = $2 OR EXISTS (
         SELECT 1 FROM public.students s WHERE s.id = $3 AND (
           s.group_id = gs.group_id OR EXISTS (
             SELECT 1 FROM public.grades g WHERE g.student_id = s.id AND g.assessment_id = a.id
           )
         )
       )
     )`,
    [id, user.role === 'teacher' ? user.teacherId : null, user.role === 'student' ? user.studentId : null]
  )
  const document = result.rows[0]
  if (!document) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  return sendDocumentDownload(event, document.document_name, document.document_data)
})
