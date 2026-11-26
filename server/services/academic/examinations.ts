import type { H3Event } from 'h3'
import { z } from 'zod'
import { examinationInstructionsLimit, examinationTypes } from '#shared/types/examinations'
import { requireRole } from '../../utils/auth'
import { query } from '../../utils/db'
import { positiveId, readBodySchema } from '../../utils/validation'

const examinationSchema = z.object({
  courseId: z.string(),
  examDate: z.string().date(),
  startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
  durationMinutes: z.number().int().min(1).max(1440),
  classroom: z.string().trim().min(1).max(50),
  examType: z.enum(examinationTypes),
  instructions: z.string().trim().max(examinationInstructionsLimit).optional()
}).refine(({ startTime, durationMinutes }) => {
  const [hours = 0, minutes = 0] = startTime.split(':').map(Number)
  return hours * 60 + minutes + durationMinutes <= 1440
}, 'Емтихан сол күні аяқталуы керек.')

export async function saveExamination(event: H3Event, update = false) {
  await requireRole(event, 'admin')
  const body = await readBodySchema(event, examinationSchema)
  const values = [positiveId(body.courseId), body.examDate, body.startTime, body.durationMinutes, body.classroom, body.examType,
    body.instructions || null]
  const result = update
    ? await query<{ id: string }>(
      `UPDATE public.examinations SET group_subject_id = $1, exam_date = $2, start_time = $3,
         duration_minutes = $4, classroom = $5, exam_type = $6,
         instructions = CASE WHEN $8::boolean THEN $7 ELSE instructions END
       WHERE id = $9 RETURNING id`,
      [...values, body.instructions !== undefined, positiveId(getRouterParam(event, 'id') ?? '')]
    )
    : await query<{ id: string }>(
      `INSERT INTO public.examinations (group_subject_id, exam_date, start_time, duration_minutes, classroom, exam_type, instructions)
       VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING id`,
      values
    )
  const examination = result.rows[0]
  if (!examination) throw createError({ statusCode: 404, message: 'Емтихан табылмады.' })
  if (!update) setResponseStatus(event, 201)
  return examination
}
