import { z } from 'zod'
import { gradeAuditOperations } from '#shared/types/grade-audit'
import { getGradeAuditPage } from '../../services/grading/grade-audit'
import { requireRole } from '../../utils/auth'
import { positiveId, validateBody } from '../../utils/validation'

const id = z.string().transform(positiveId)
const date = z.string().date().refine((value) => !value.startsWith('0000-'))
const filters = z.object({
  before: id.optional(),
  assessmentId: id.optional(),
  search: z.string().trim().min(1).max(160).optional(),
  groupId: id.optional(),
  operation: z.enum(gradeAuditOperations).optional(),
  from: date.optional(),
  to: date.optional()
}).refine(({ from, to }) => !from || !to || from <= to)

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const { before, ...options } = validateBody(getQuery(event), filters)
  return getGradeAuditPage({ before: before ?? null, ...options })
})
