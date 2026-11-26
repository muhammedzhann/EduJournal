import { positiveId } from '../../../utils/validation'
import { query, withTransaction } from '../../../utils/db'
import { requireRole } from '../../../utils/auth'

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const resource = getRouterParam(event, 'resource')
  const id = positiveId(getRouterParam(event, 'id') ?? '')
  if (resource === 'students' || resource === 'teachers') {
    const table = resource === 'students' ? 'students' : 'teachers'
    if (getQuery(event).permanent === 'true') {
      const role = resource === 'students' ? 'student' : 'teacher'
      return withTransaction(async (client) => {
        try {
          const profile = await client.query<{ user_id: string }>(
            `DELETE FROM public.${table} WHERE id = $1 RETURNING user_id`,
            [id]
          )
          const userId = profile.rows[0]?.user_id
          if (!userId) throw createError({ statusCode: 404, message: 'Аккаунт табылмады.' })

          const account = await client.query(
            'DELETE FROM public.users WHERE id = $1 AND role = $2 RETURNING id',
            [userId, role]
          )
          if (!account.rows[0]) throw createError({ statusCode: 404, message: 'Аккаунт табылмады.' })
          return { success: true, deleted: true }
        } catch (error) {
          if (error && typeof error === 'object' && 'code' in error && error.code === '23503') {
            throw createError({
              statusCode: 409,
              message: 'Аккаунтқа оқу деректері байланысқан. Оның кіруін бұғаттауға болады.'
            })
          }
          throw error
        }
      })
    }
    await withTransaction(async (client) => {
      const result = await client.query<{ id: string }>(
        `UPDATE public.users SET is_active = FALSE
         WHERE id = (SELECT user_id FROM public.${table} WHERE id = $1)
         RETURNING id`,
        [id]
      )
      const userId = result.rows[0]?.id
      if (!userId) throw createError({ statusCode: 404, message: 'Аккаунт табылмады.' })
      await client.query('DELETE FROM public.auth_sessions WHERE user_id = $1', [userId])
    })
    return { success: true, deactivated: true }
  }
  if (resource === 'groups') {
    return withTransaction(async (client) => {
      const group = await client.query(
        'SELECT id FROM public.groups WHERE id = $1 FOR UPDATE',
        [id]
      )
      if (!group.rowCount) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })

      const archived = await client.query(
        `UPDATE public.groups SET archived_at = COALESCE(archived_at, CURRENT_TIMESTAMP)
         WHERE id = $1 AND (
           archived_at IS NOT NULL
           OR EXISTS (SELECT 1 FROM public.students WHERE group_id = $1)
           OR EXISTS (SELECT 1 FROM public.group_subjects WHERE group_id = $1)
           OR EXISTS (SELECT 1 FROM public.announcements WHERE group_id = $1)
         ) RETURNING id`,
        [id]
      )
      if (archived.rowCount) return { success: true, archived: true }

      await client.query('DELETE FROM public.groups WHERE id = $1', [id])
      return { success: true, archived: false }
    })
  }
  if (resource === 'subjects') {
    const result = await query('DELETE FROM public.subjects WHERE id = $1 RETURNING id', [id])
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
       AND NOT EXISTS (SELECT 1 FROM public.teacher_assignments WHERE group_subject_id = $1)
       AND NOT EXISTS (SELECT 1 FROM public.examinations WHERE group_subject_id = $1)`,
      [assignment.rows[0].group_subject_id]
    )
    return true
  })
  if (!result) throw createError({ statusCode: 404, message: 'Бекіту табылмады.' })
  return { success: true }
})
