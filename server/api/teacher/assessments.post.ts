import { z } from 'zod'
import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { readAssessmentBody } from '../../services/academic/assessment-documents'

const schema = z.object({
  assignmentId: z.coerce.number().int().positive(),
  title: z.string().trim().min(1).max(160).optional(),
  assessmentType: z.enum(['quiz', 'homework', 'exam', 'project', 'participation']).optional(),
  assessmentCategory: z.enum(['daily', 'midterm', 'session']).default('daily'),
  assessmentSlot: z.coerce.number().int().min(1).max(2).optional(),
  assessmentDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine(
    (value) => !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0, 10) === value,
    'Күн форматы қате.'
  )
}).superRefine((value, context) => {
  if (value.assessmentCategory === 'daily' && (!value.title || value.assessmentSlot !== undefined)) {
    context.addIssue({ code: 'custom', message: 'Күнделікті бағаға тапсырма атауын енгізіңіз.', path: ['title'] })
  }
  if (value.assessmentCategory === 'midterm' && value.assessmentSlot === undefined) {
    context.addIssue({ code: 'custom', message: 'Рубежка нөмірін таңдаңыз.', path: ['assessmentSlot'] })
  }
  if (value.assessmentCategory === 'session' && value.assessmentSlot !== undefined && value.assessmentSlot !== 1) {
    context.addIssue({ code: 'custom', message: 'Сессияның бір ғана бағасы болуы мүмкін.', path: ['assessmentSlot'] })
  }
})

export default defineEventHandler(async (event) => {
  const user = await requireRole(event, 'teacher')
  if (!user.teacherId) throw createError({ statusCode: 403, message: 'Оқытушы профилі тіркелмеген.' })
  const { body, document } = await readAssessmentBody(event, schema)
  const category = body.assessmentCategory
  const slot = category === 'daily' ? null : category === 'session' ? 1 : body.assessmentSlot!
  const title = category === 'midterm' ? `Рубежка ${slot}` : category === 'session' ? 'Сессия' : body.title!
  const assessmentType = category === 'daily' ? body.assessmentType ?? 'homework' : 'exam'
  const result = await query(
    `INSERT INTO public.assessments
       (teacher_assignment_id, title, assessment_type, assessment_date, assessment_category, assessment_slot, document_name, document_data)
     SELECT id, $2, $3, $4, $5, $6, $8, $9
     FROM public.teacher_assignments
     WHERE id = $1 AND teacher_id = $7
     FOR SHARE
     ON CONFLICT DO NOTHING
     RETURNING id`,
    [body.assignmentId, title, assessmentType, body.assessmentDate, category, slot, user.teacherId, document?.name ?? null, document?.data ?? null]
  )
  if (!result.rows[0]) {
    const assignment = await query(
      'SELECT 1 FROM public.teacher_assignments WHERE id = $1 AND teacher_id = $2',
      [body.assignmentId, user.teacherId]
    )
    if (!assignment.rows[0]) throw createError({ statusCode: 403, message: 'Бұл пәнге тапсырма жасауға рұқсатыңыз жоқ.' })
    throw createError({ statusCode: 409, message: 'Бұл рубежка/сессия бағасы бұрыннан жасалған немесе осы күнге тапсырма бар.' })
  }
  setResponseStatus(event, 201)
  return { id: result.rows[0].id }
})
