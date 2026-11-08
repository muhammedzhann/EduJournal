import { positiveId } from '../../../utils/validation'
import { query, withTransaction } from '../../../utils/db'
import { requireRole } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const resource = getRouterParam(event, 'resource')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  if (resource === 'students' || resource === 'teachers') {
    const table = resource === 'students' ? 'students' : 'teachers'
    const result = await query(
      `UPDATE public.users SET is_active = FALSE
       WHERE id = (SELECT user_id FROM public.${table} WHERE id = $1)
       RETURNING id`,
      [id]
    )
    if (!result.rows[0]) throw createError({ statusCode: 404, message: 'Аккаунт табылмады.' })
    return { success: true, deactivated: true }
  }
  if (resource === 'groups' || resource === 'subjects') {
    const table = resource === 'groups' ? 'groups' : 'subjects'
    const result = await query(
      `DELETE FROM public.${table} WHERE id = $1 RETURNING id`,
      [id]
    )
    if (!result.rows[0]) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })
    return { success: true }
  }
  if (resource === 'schedule') {
    const result = await query('DELETE FROM public.schedule_entries WHERE id = $1 RETURNING id', [id])
    if (!result.rows[0]) throw createError({ statusCode: 404, message: 'Сабақ кестесі жазбасы табылмады.' })
    return { success: true }
  }
  if (resource !== 'assignments') {
    throw createError({ statusCode: 400, message: 'Бұл жазба түрін қауіпсіз өшіру мүмкін емес.' })
  }
  const result = await withTransaction(async (client) => {
    const assignment = await client.query<{ group_subject_id: string }>(
      `DELETE FROM public.teacher_assignments WHERE id = $1 RETURNING group_subject_id`,
      [id]
    )
    if (!assignment.rows[0]) return false
    await client.query(
      `DELETE FROM public.group_subjects WHERE id = $1
       AND NOT EXISTS (SELECT 1 FROM public.teacher_assignments WHERE group_subject_id = $1)`,
      [assignment.rows[0].group_subject_id]
    )
    return true
  })
  if (!result) throw createError({ statusCode: 404, message: 'Бекіту табылмады.' })
  return { success: true }
})
