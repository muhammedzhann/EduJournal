import { z } from 'zod'
import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'
import { readBodySchema } from '../../utils/validation'

const schema = z.object({
  contactEmail: z.string().trim().max(254).email().or(z.literal('')),
  phone: z.string().trim().max(32).regex(/^[+0-9 ().-]*$/),
  showNotifications: z.boolean().optional()
})

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const body = await readBodySchema(event, schema)
  const showNotifications = user.role === 'student' ? body.showNotifications ?? null : null
  await query(
    `INSERT INTO public.account_settings (user_id, contact_email, phone, show_notifications)
     VALUES ($1, $2, $3, COALESCE($4::boolean, TRUE))
     ON CONFLICT (user_id) DO UPDATE SET contact_email = EXCLUDED.contact_email,
       phone = EXCLUDED.phone,
       show_notifications = COALESCE($4::boolean, account_settings.show_notifications)`,
    [user.id, body.contactEmail || null, body.phone || null, showNotifications]
  )
  return { success: true }
})
