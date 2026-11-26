import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import type { AppLocale } from '../../shared/constants/locales'
import type { AuthUser, UserRole } from '../../shared/types/authentication'
import { query, withTransaction } from './db'

interface AuthUserRow {
  id: string
  username: string
  role: string
  full_name: string | null
  is_active: boolean
  student_id: string | null
  teacher_id: string | null
  group_id: string | null
  avatar_version: string | null
  show_notifications: boolean | null
  locale: AppLocale | null
}

const cookieName = 'edujournal_session'
const allowedRoles = new Set<UserRole>(['student', 'teacher', 'admin'])

function hashToken(token: string) {
  return createHash('sha256').update(token).digest('hex')
}

function isUserRole(role: string): role is UserRole {
  return allowedRoles.has(role as UserRole)
}

function toAuthUser(row: AuthUserRow): AuthUser {
  if (!isUserRole(row.role)) {
    throw createError({ statusCode: 403, message: 'Аккаунт рөлі дұрыс бапталмаған.' })
  }
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    fullName: row.full_name ?? row.username,
    isActive: row.is_active,
    studentId: row.student_id,
    teacherId: row.teacher_id,
    groupId: row.group_id,
    avatarVersion: row.avatar_version,
    showNotifications: row.show_notifications ?? true,
    locale: row.locale
  }
}

export async function createSession(event: H3Event, userId: string, username: string, passwordHash: string) {
  const config = useRuntimeConfig(event)
  const maxAge = Number(config.sessionMaxAgeSeconds)
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + maxAge * 1000)

  const previousToken = getCookie(event, cookieName)
  await withTransaction(async (client) => {
    const session = await client.query(
      `INSERT INTO public.auth_sessions (user_id, token_hash, expires_at)
       SELECT id, $2, $3 FROM public.users
       WHERE id = $1 AND is_active AND username = $4 AND password_hash = $5
       FOR SHARE
       RETURNING id`,
      [userId, hashToken(token), expiresAt, username, passwordHash]
    )
    if (!session.rows[0]) {
      throw createError({ statusCode: 401, message: 'Логин немесе құпиясөз қате.' })
    }
    if (previousToken) {
      await client.query('DELETE FROM public.auth_sessions WHERE token_hash = $1', [hashToken(previousToken)])
    }
  })

  setCookie(event, cookieName, token, {
    httpOnly: true,
    sameSite: 'strict',
    secure: !import.meta.dev,
    path: '/',
    maxAge
  })
}

export async function getAuthUserById(userId: string): Promise<AuthUser> {
  const result = await query<AuthUserRow>(
    `SELECT u.id, u.username, u.role,
            COALESCE(s.full_name, t.full_name, u.username) AS full_name,
            u.is_active, s.id AS student_id, t.id AS teacher_id, s.group_id,
            preferences.avatar_updated_at::text AS avatar_version, preferences.show_notifications, preferences.locale
      FROM public.users AS u
      LEFT JOIN public.students AS s ON s.user_id = u.id
      LEFT JOIN public.teachers AS t ON t.user_id = u.id
      LEFT JOIN public.account_settings AS preferences ON preferences.user_id = u.id
      WHERE u.id = $1 AND u.is_active = TRUE`,
      [userId]
  )
  const row = result.rows[0]
  if (!row) throw createError({ statusCode: 401, message: 'Аккаунт белсенді емес.' })
  return toAuthUser(row)
}

export async function destroySession(event: H3Event) {
  const token = getCookie(event, cookieName)
  if (token) {
    await query('DELETE FROM public.auth_sessions WHERE token_hash = $1', [hashToken(token)])
  }
  deleteCookie(event, cookieName, { path: '/' })
}

export async function requireUser(event: H3Event): Promise<AuthUser> {
  const token = getCookie(event, cookieName)
  if (!token) {
    throw createError({ statusCode: 401, message: 'Жүйеге кіріңіз.' })
  }

  const result = await query<AuthUserRow>(
    `SELECT u.id, u.username, u.role,
            COALESCE(s.full_name, t.full_name, u.username) AS full_name,
            u.is_active, s.id AS student_id, t.id AS teacher_id, s.group_id,
            preferences.avatar_updated_at::text AS avatar_version, preferences.show_notifications, preferences.locale
      FROM public.auth_sessions AS session
      JOIN public.users AS u ON u.id = session.user_id
      LEFT JOIN public.students AS s ON s.user_id = u.id
      LEFT JOIN public.teachers AS t ON t.user_id = u.id
      LEFT JOIN public.account_settings AS preferences ON preferences.user_id = u.id
      WHERE session.token_hash = $1
        AND session.expires_at > CURRENT_TIMESTAMP
        AND u.is_active = TRUE`,
      [hashToken(token)]
  )
  const row = result.rows[0]
  if (!row || !isUserRole(row.role)) {
    deleteCookie(event, cookieName, { path: '/' })
    throw createError({ statusCode: 401, message: 'Сессия аяқталған. Қайта кіріңіз.' })
  }

  return toAuthUser(row)
}

export async function requireRole(event: H3Event, ...roles: UserRole[]) {
  const user = await requireUser(event)
  if (!roles.includes(user.role)) {
    throw createError({ statusCode: 403, message: 'Бұл әрекетке рұқсатыңыз жоқ.' })
  }
  return user
}
