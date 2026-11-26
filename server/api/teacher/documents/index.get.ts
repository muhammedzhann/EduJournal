import type { DocumentEntry, DocumentStudent } from '#shared/types/admin-documents'
import { requireDocumentTeacher, teacherDocumentStudentScope } from '../../../services/academic/teacher-documents'
import { query } from '../../../utils/db'

export default defineEventHandler(async (event) => {
  const teacherId = await requireDocumentTeacher(event)
  const [documents, students] = await Promise.all([
    query<DocumentEntry>(
      `SELECT id, file_name, category, description, student_name, byte_size, source,
              (uploaded_at AT TIME ZONE 'Asia/Almaty')::date::text AS uploaded_date
       FROM (
         SELECT d.id, d.file_name, d.category, d.description, s.full_name AS student_name,
                octet_length(d.file_data)::int AS byte_size, 'library' AS source,
                d.uploaded_at, d.uploaded_at AS sort_date
         FROM public.teacher_documents d
         LEFT JOIN public.students s ON s.id = d.student_id AND ${teacherDocumentStudentScope}
         WHERE d.teacher_id = $1
         UNION ALL
         SELECT a.id, a.document_name, 'academic', concat_ws(' · ', a.title, subject.name, g.name), NULL,
                octet_length(a.document_data)::int, 'assessment', NULL::timestamptz, a.created_at
         FROM public.assessments a
         JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
         JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
         JOIN public.subjects subject ON subject.id = gs.subject_id
         JOIN public.groups g ON g.id = gs.group_id
         WHERE ta.teacher_id = $1 AND a.document_data IS NOT NULL AND a.document_name IS NOT NULL
         UNION ALL
         SELECT d.id, d.file_name, d.category, d.description, NULL, octet_length(d.file_data)::int,
                'shared', d.uploaded_at, d.uploaded_at
         FROM public.admin_documents d
         JOIN public.admin_document_teacher_access access ON access.document_id = d.id
         WHERE access.teacher_id = $1 AND d.student_id IS NULL AND d.category <> 'identity'
       ) entries
       ORDER BY sort_date DESC, id DESC, source`,
      [teacherId]
    ),
    query<DocumentStudent>(
      `SELECT s.id, s.full_name, s.student_number FROM public.students s
       WHERE ${teacherDocumentStudentScope} ORDER BY s.full_name, s.id`,
      [teacherId]
    )
  ])
  return { items: documents.rows, students: students.rows }
})
