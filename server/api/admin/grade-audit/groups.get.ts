import { getGradeAuditGroups } from '../../../services/grading/grade-audit'
import { requireRole } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  return { groups: await getGradeAuditGroups() }
})
