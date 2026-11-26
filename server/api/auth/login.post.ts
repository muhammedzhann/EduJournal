import { compare } from 'bcryptjs'
import { z } from 'zod'
import { isGmailAddress } from '#shared/constants/account-credentials'
import { consumeLoginAttempt } from '../../services/authentication/login-rate-limit'
import { query } from '../../utils/db'
import { createSession, getAuthUserById } from '../../utils/auth'
import { readBodySchema } from '../../utils/validation'

const fallbackPasswordHash = '$2b$12$VhvRPZNF6JK6Mm304CbtPO6LArOcvSCw0euhyGG6g1FCNNUHblno.'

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
  await consumeLoginAttempt(event)
  const credentials = await readBodySchema(event, credentialsSchema)
  const identifier = credentials.identifier ?? credentials.username ?? ''
  const role = credentials.role
  const result = await query<{ id: string; username: string; password_hash: string; match_priority: number }>(
    `SELECT u.id, u.username, u.password_hash,
            CASE WHEN u.username = $1 THEN 1 WHEN matches.email THEN 2
                 WHEN s.national_id = $1 THEN 3 ELSE 4 END AS match_priority
     FROM public.users u
     LEFT JOIN public.students s ON s.user_id = u.id
     LEFT JOIN public.teachers t ON t.user_id = u.id
     CROSS JOIN LATERAL (SELECT $3::boolean AND lower(u.username) = lower($1) AS email) matches
     WHERE u.is_active AND (
       ($2 = 'admin' AND u.role = 'admin' AND u.username = $1)
       OR ($2 = 'teacher' AND u.role = 'teacher' AND (u.username = $1 OR matches.email OR lower(t.full_name) = lower($1)))
       OR ($2 = 'student' AND u.role = 'student' AND (s.national_id = $1 OR u.username = $1 OR matches.email))
       OR (
         $2 IS NULL
         AND u.role IN ('student', 'teacher')
         AND (
           u.username = $1
           OR matches.email
           OR (u.role = 'student' AND s.national_id = $1)
           OR (u.role = 'teacher' AND lower(t.full_name) = lower($1))
         )
       )
     )
     ORDER BY match_priority, u.id
     LIMIT 2`,
    [identifier, role ?? null, role !== 'admin' && isGmailAddress(identifier)]
  )
  const account = result.rows[0]
  const passwordMatches = await compare(credentials.password, account?.password_hash ?? fallbackPasswordHash)
  if (!account || account.match_priority === result.rows[1]?.match_priority || !passwordMatches) {
    throw createError({ statusCode: 401, message: 'Логин немесе құпиясөз қате.' })
  }

  await createSession(event, account.id, account.username, account.password_hash)
  return { user: await getAuthUserById(account.id) }
})
