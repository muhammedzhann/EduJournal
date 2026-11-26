import { listAssignedExams } from '../../services/academic/exam-schedules'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })

  return listAssignedExams('teacher', user.teacherId)
})
