import { saveGrade } from '../../services/grading/grade-mutations'
import { requireRole } from '../../utils/auth'
import { readBodySchema } from '../../utils/validation'
import { gradeInputSchema } from '../../utils/grade-schema'

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const body = await readBodySchema(event, gradeInputSchema)
  return saveGrade({ userId: user.id, teacherId: user.teacherId }, body)
})
