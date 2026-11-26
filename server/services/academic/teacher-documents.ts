import type { H3Event } from 'h3'
import { requireRole } from '../../utils/auth'

export async function requireDocumentTeacher(event: H3Event) {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  return user.teacherId
}

// Document queries bind the teacher ID as $1 and use s as the student alias.
export const teacherDocumentStudentScope = `EXISTS (
  SELECT 1 FROM public.teacher_assignments ta
  JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
  JOIN public.groups g ON g.id = gs.group_id
  WHERE ta.teacher_id = $1 AND g.id = s.group_id AND g.archived_at IS NULL
)`
