import { removeGrade } from '../../../services/grading/grade-mutations'
import { requireRole } from '../../../utils/auth'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })

  const assessmentId = positiveId(getRouterParam(event, 'assessmentId') ?? '')
  const studentId = positiveId(String(getQuery(event).studentId ?? ''))
  return removeGrade({ userId: user.id, teacherId: user.teacherId }, assessmentId, studentId)
})
