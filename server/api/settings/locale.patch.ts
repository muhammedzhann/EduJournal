import { z } from 'zod'
import { appLocales } from '#shared/constants/locales'
import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'
import { readBodySchema } from '../../utils/validation'

const schema = z.object({ locale: z.enum(appLocales) })

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const { locale } = await readBodySchema(event, schema)
  await query(
    `INSERT INTO public.account_settings (user_id, locale) VALUES ($1, $2)
     ON CONFLICT (user_id) DO UPDATE SET locale = EXCLUDED.locale`, [user.id, locale]
  )
  return { locale }
})
