import { compare } from 'bcryptjs'
import { z } from 'zod'
import { query } from '../../utils/db'
import { createSession, getAuthUserById } from '../../utils/auth'
import { readBodySchema } from '../../utils/validation'

const credentialsSchema = z.object({
  role: z.enum(['student', 'teacher', 'admin']).optional(),
  identifier: z.string().trim().min(1).max(150).optional(),
  username: z.string().trim().min(1).max(50).optional(),
  password: z.string().min(1).max(72).refine(
    (value) => Buffer.byteLength(value, 'utf8') <= 72,
    'Құпиясөз форматы қате.'
  )
}).refine((value) => value.identifier || value.username, {
  message: 'Логинді енгізіңіз.'
})

export default defineEventHandler(async (event) => {
  const credentials = await readBodySchema(event, credentialsSchema)
  const identifier = credentials.identifier ?? credentials.username ?? ''
  const role = credentials.role
  const result = await query<{ id: string; password_hash: string; is_active: boolean }>(
    `SELECT u.id, u.password_hash, u.is_active
     FROM public.users u
     LEFT JOIN public.students s ON s.user_id = u.id
     LEFT JOIN public.teachers t ON t.user_id = u.id
     WHERE (
       ($2 = 'admin' AND u.role = 'admin' AND u.username = $1)
       OR ($2 = 'teacher' AND u.role = 'teacher' AND lower(t.full_name) = lower($1))
       OR ($2 = 'student' AND u.role = 'student' AND (s.national_id = $1 OR u.username = $1))
       OR (
         $2 IS NULL
         AND u.role IN ('student', 'teacher')
         AND (
           u.username = $1
           OR (u.role = 'student' AND s.national_id = $1)
           OR (u.role = 'teacher' AND lower(t.full_name) = lower($1))
         )
       )
     )`,
    [identifier, role ?? null]
  )
  const account = result.rows[0]
  if (!account || !account.is_active || !(await compare(credentials.password, account.password_hash))) {
    throw createError({ statusCode: 401, message: 'Логин немесе құпиясөз қате.' })
  }

  await createSession(event, account.id)
  return { user: await getAuthUserById(account.id) }
})
