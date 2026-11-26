import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { rows: [avatar] } = await query<{ avatar_data: Buffer; avatar_mime: string }>(
    `SELECT avatar_data, avatar_mime FROM public.account_settings
     WHERE user_id = $1 AND avatar_data IS NOT NULL`, [user.id]
  )
  if (!avatar) throw createError({ statusCode: 404, message: 'Файл табылмады.' })
  setResponseHeader(event, 'Content-Type', avatar.avatar_mime)
  return avatar.avatar_data
})
