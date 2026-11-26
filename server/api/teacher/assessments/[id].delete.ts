import { clearAssessmentGrades } from '../../../services/grading/grade-mutations'
import { requireRole } from '../../../utils/auth'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  return clearAssessmentGrades({ userId: user.id, teacherId: user.teacherId }, id)
})
