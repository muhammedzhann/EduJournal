import { query } from '../../utils/db'
import { requireRole } from '../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const result = await query(
    `SELECT id, academic_year, term,
            start_date::text AS start_date, end_date::text AS end_date, session_end_date::text AS session_end_date
     FROM public.semesters ORDER BY start_date DESC`
  )
  return { items: result.rows }
})
