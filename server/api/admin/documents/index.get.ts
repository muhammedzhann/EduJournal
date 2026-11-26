import type { DocumentEntry, DocumentStudent, DocumentTeacher } from '#shared/types/admin-documents'
import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const [documents, students, teachers] = await Promise.all([
    query<DocumentEntry>(
      `SELECT d.id, d.file_name, d.category, d.description, s.full_name AS student_name,
              (d.uploaded_at AT TIME ZONE 'Asia/Almaty')::date::text AS uploaded_date,
              octet_length(d.file_data)::int AS byte_size,
              (d.student_id IS NULL AND d.category <> 'identity') AS can_share,
              ARRAY(SELECT access.teacher_id::text FROM public.admin_document_teacher_access access
                    WHERE access.document_id = d.id ORDER BY access.teacher_id) AS shared_teacher_ids
       FROM public.admin_documents d LEFT JOIN public.students s ON s.id = d.student_id
       ORDER BY d.uploaded_at DESC, d.id DESC`
    ),
    query<DocumentStudent>(
      'SELECT id, full_name, student_number FROM public.students ORDER BY full_name, id'
    ),
    query<DocumentTeacher>(
      `SELECT t.id, t.full_name FROM public.teachers t JOIN public.users u ON u.id = t.user_id
       WHERE u.is_active AND u.role = 'teacher' ORDER BY t.full_name, t.id`
    )
  ])
  return { items: documents.rows, students: students.rows, teachers: teachers.rows }
})
