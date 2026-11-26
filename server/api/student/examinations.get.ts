import { listAssignedExams } from '../../services/academic/exam-schedules'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'student')
  if (!user.studentId) throw createError({ statusCode: 403, message: 'Студент профилі тіркелмеген.' })

  return listAssignedExams('student', user.studentId)
})
