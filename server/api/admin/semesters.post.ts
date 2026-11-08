import { z } from 'zod'
import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { readBodySchema } from '../../utils/validation'

const schema = z.object({
  academicYear: z.string().regex(/^\d{4}-\d{4}$/),
  term: z.number().int().min(1).max(2),
  startDate: z.string().date(),
  endDate: z.string().date()
}).refine((value) => value.endDate >= value.startDate, 'Семестр соңы басталу күнінен кейін болуы керек.')

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const body = await readBodySchema(event, schema)
  const result = await query(
    `INSERT INTO public.semesters (academic_year, term, start_date, end_date)
     VALUES ($1, $2, $3, $4) RETURNING id`,
    [body.academicYear, body.term, body.startDate, body.endDate]
  )
  const id = result.rows[0]?.id
  if (!id) throw createError({ statusCode: 500, message: 'Семестрді жасау мүмкін болмады.' })
  setResponseStatus(event, 201)
  return { id }
})
