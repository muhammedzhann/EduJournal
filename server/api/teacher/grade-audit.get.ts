import { getGradeAuditPage } from '../../services/grading/grade-audit'
import { requireRole } from '../../utils/auth'
import { positiveId } from '../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const { before, assessmentId } = getQuery(event)
  return getGradeAuditPage({
    teacherId: user.teacherId,
    before: before === undefined ? null : positiveId(String(before)),
    assessmentId: assessmentId === undefined ? undefined : positiveId(String(assessmentId))
  })
})
