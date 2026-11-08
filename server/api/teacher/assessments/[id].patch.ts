import { z } from 'zod'
import { query } from '../../../utils/db'
import { requireRole } from '../../../utils/auth'
import { positiveId, readBodySchema } from '../../../utils/validation'

const schema = z.object({
  title: z.string().trim().min(1).max(160),
  assessmentType: z.enum(['quiz', 'homework', 'exam', 'project', 'participation']),
  assessmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
    (value) => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value,
    'Күн форматы қате.'
  )
})

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const body = await readBodySchema(event, schema)
  const result = await query(
    `UPDATE public.assessments a
     SET title = $2, assessment_type = $3, assessment_date = $4
     FROM public.teacher_assignments ta
     WHERE a.id = $1
       AND ta.id = a.teacher_assignment_id
       AND ta.teacher_id = $5
     RETURNING a.id`,
    [id, body.title, body.assessmentType, body.assessmentDate, user.teacherId]
  )
  if (!result.rows[0]) throw createError({ statusCode: 404, message: 'Тапсырма табылмады.' })
  return { id: result.rows[0].id }
})
