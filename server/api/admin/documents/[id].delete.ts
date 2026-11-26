import { requireRole } from '../../../utils/auth'
import { query } from '../../../utils/db'
import { positiveId } from '../../../utils/validation'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  const result = await query('DELETE FROM public.admin_documents WHERE id = $1 RETURNING id', [id])
  if (!result.rowCount) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  return { success: true }
})
