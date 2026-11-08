import { createHash, randomBytes } from 'node:crypto'
import type { H3Event } from 'h3'
import { query } from './db'

export type UserRole = 'student' | 'teacher' | 'admin'

export interface AuthUser {
  id: string
  username: string
  role: UserRole
  fullName: string
  isActive: boolean
  studentId: string | null
  teacherId: string | null
  groupId: string | null
}

interface AuthUserRow {
  id: string
  username: string
  role: string
  full_name: string | null
  is_active: boolean
  student_id: string | null
  teacher_id: string | null
  group_id: string | null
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
    groupId: row.group_id
  }
}

export async function createSession(event: H3Event, userId: string) {
  const config = useRuntimeConfig(event)
  const maxAge = Number(config.sessionMaxAgeSeconds)
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + maxAge * 1000)

  await query(
    `INSERT INTO public.auth_sessions (user_id, token_hash, expires_at)
    VALUES ($1, $2, $3)`,
    [userId, hashToken(token), expiresAt]
  )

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
            u.is_active, s.id AS student_id, t.id AS teacher_id, s.group_id
      FROM public.users AS u
      LEFT JOIN public.students AS s ON s.user_id = u.id
      LEFT JOIN public.teachers AS t ON t.user_id = u.id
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
            u.is_active, s.id AS student_id, t.id AS teacher_id, s.group_id
      FROM public.auth_sessions AS session
      JOIN public.users AS u ON u.id = session.user_id
      LEFT JOIN public.students AS s ON s.user_id = u.id
      LEFT JOIN public.teachers AS t ON t.user_id = u.id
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
