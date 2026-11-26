import { hash } from 'bcryptjs'
import type { PoolClient } from 'pg'
import { z } from 'zod'
import { isStudentUsername, STUDENT_USERNAME_FORMAT_MESSAGE } from '#shared/constants/account-credentials'
import { query, withTransaction } from '../../../utils/db'
import { requireRole } from '../../../utils/auth'
import { positiveId, readBodySchema } from '../../../utils/validation'
import { requireActiveGroup } from '../../../services/academic/active-group'
import { accountPasswordSchema, accountUsernameSchema } from '../../../utils/account-validation'
import { scheduleEntrySchema } from '../../../utils/schedule-validation'

const idSchema = z.coerce.number().int().positive()
const schemas = {
  students: z.object({
    username: accountUsernameSchema.optional(),
    studentNumber: z.never().optional(),
    fullName: z.string().trim().min(2).max(150),
    groupId: idSchema,
    nationalId: z.string().regex(/^\d{12}$/, 'ЖСН 12 цифрдан тұруы керек.').optional(),
    password: accountPasswordSchema.optional()
  }),
  teachers: z.object({
    username: accountUsernameSchema.optional(),
    fullName: z.string().trim().min(2).max(150),
    department: z.string().trim().min(2).max(120),
    password: accountPasswordSchema.optional()
  }),
  groups: z.object({ name: z.string().trim().min(1).max(50), courseNumber: z.number().int().min(1).max(4) }),
  subjects: z.object({ name: z.string().trim().min(1).max(120), code: z.string().trim().min(1).max(20) }),
  semesters: z.object({
    academicYear: z.string().regex(/^\d{4}-\d{4}$/),
    term: z.number().int().min(1).max(2)
  }),
  assignments: z.object({ teacherId: idSchema, groupId: idSchema, subjectId: idSchema, semesterId: idSchema }),
  schedule: scheduleEntrySchema
} as const

async function updateCredentials(client: PoolClient, userId: string, username: string | undefined, passwordHash: string | null) {
  if (username === undefined && passwordHash === null) return

  const updated = await client.query(
    `UPDATE public.users
     SET username = COALESCE($2::varchar, username), password_hash = COALESCE($3::text, password_hash)
     WHERE id = $1 AND (username IS DISTINCT FROM COALESCE($2::varchar, username) OR $3::text IS NOT NULL)
     RETURNING id`,
    [userId, username ?? null, passwordHash]
  )
  if (updated.rowCount) await client.query('DELETE FROM public.auth_sessions WHERE user_id = $1', [userId])
}

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const resource = getRouterParam(event, 'resource')
  const recordId = positiveId(getRouterParam(event, 'id') ?? '')
  if (!resource || !Object.hasOwn(schemas, resource)) {
    throw createError({ statusCode: 404, message: 'Ресурс табылмады.' })
  }
  const key = resource as keyof typeof schemas

  let result
  if (key === 'students') {
    const body = await readBodySchema(event, schemas.students)
    const updatedPasswordHash = body.password ? await hash(body.password, 12) : null
    result = await withTransaction(async (client) => {
      const student = await client.query<{ user_id: string; group_id: string; username: string }>(
        `SELECT s.user_id, s.group_id, u.username FROM public.students s
         JOIN public.users u ON u.id = s.user_id
         WHERE s.id = $1 FOR UPDATE OF s`,
        [recordId]
      )
      const profile = student.rows[0]
      if (!profile) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })
      if (body.username !== undefined && body.username !== profile.username && !isStudentUsername(body.username)) {
        throw createError({ statusCode: 400, message: STUDENT_USERNAME_FORMAT_MESSAGE })
      }
      if (profile.group_id !== String(body.groupId)) await requireActiveGroup(client, body.groupId)
      const userId = profile.user_id
      const updated = await client.query(
        `UPDATE public.students
         SET full_name = $2, group_id = $3, national_id = COALESCE($4::bpchar, national_id)
         WHERE id = $1 RETURNING id`,
        [recordId, body.fullName, body.groupId, body.nationalId ?? null]
      )
      await updateCredentials(client, userId, body.username, updatedPasswordHash)
      return updated
    })
  } else if (key === 'teachers') {
    const body = await readBodySchema(event, schemas.teachers)
    const updatedPasswordHash = body.password ? await hash(body.password, 12) : null
    result = await withTransaction(async (client) => {
      const teacher = await client.query<{ user_id: string }>(
        'SELECT user_id FROM public.teachers WHERE id = $1 FOR UPDATE',
        [recordId]
      )
      const userId = teacher.rows[0]?.user_id
      if (!userId) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })

      const updated = await client.query(
        `UPDATE public.teachers SET full_name = $2, department = $3
         WHERE id = $1 RETURNING id`,
        [recordId, body.fullName, body.department]
      )
      await updateCredentials(client, userId, body.username, updatedPasswordHash)
      return updated
    })
  } else if (key === 'groups') {
    const body = await readBodySchema(event, schemas.groups)
    result = await query(
      `UPDATE public.groups SET name = $2, course_number = $3 WHERE id = $1 AND archived_at IS NULL RETURNING id`,
      [recordId, body.name, body.courseNumber]
    )
  } else if (key === 'subjects') {
    const body = await readBodySchema(event, schemas.subjects)
    result = await query(
      `UPDATE public.subjects SET name = $2, code = $3 WHERE id = $1 RETURNING id`,
      [recordId, body.name, body.code]
    )
  } else if (key === 'semesters') {
    const body = await readBodySchema(event, schemas.semesters)
    result = await query(
      `UPDATE public.semesters
       SET academic_year = $2, term = $3
       WHERE id = $1 RETURNING id`,
      [recordId, body.academicYear, body.term]
    )
  } else if (key === 'schedule') {
    const body = await readBodySchema(event, schemas.schedule)
    result = await query(
      `UPDATE public.schedule_entries
       SET teacher_assignment_id = $2, day_of_week = $3, start_time = $4, end_time = $5, classroom = $6,
           lesson_type = CASE WHEN $8::boolean THEN $7::text ELSE lesson_type END
       WHERE id = $1 RETURNING id`,
      [recordId, body.assignmentId, body.dayOfWeek, body.startTime, body.endTime, body.room, body.lessonType ?? null, body.lessonType !== undefined]
    )
  } else {
    const body = await readBodySchema(event, schemas.assignments)
    result = await withTransaction(async (client) => {
      const assignment = await client.query<{ group_subject_id: string; group_id: string; subject_id: string; semester_id: string }>(
        `SELECT ta.group_subject_id, gs.group_id, gs.subject_id, gs.semester_id
         FROM public.teacher_assignments ta
         JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
         WHERE ta.id = $1 FOR UPDATE OF ta`,
        [recordId]
      )
      const previous = assignment.rows[0]
      if (!previous) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })

      let groupSubjectId = previous.group_subject_id
      if (previous.group_id !== String(body.groupId) || previous.subject_id !== String(body.subjectId) ||
          previous.semester_id !== String(body.semesterId)) {
        const assessment = await client.query(
          'SELECT 1 FROM public.assessments WHERE teacher_assignment_id = $1 LIMIT 1',
          [recordId]
        )
        if (assessment.rowCount) {
          throw createError({
            statusCode: 409,
            message: 'Бағалаулар бар бекітудің тобын, пәнін немесе семестрін өзгертуге болмайды.'
          })
        }
        await requireActiveGroup(client, body.groupId)
        const groupSubject = await client.query<{ id: string }>(
          `INSERT INTO public.group_subjects (group_id, subject_id, semester_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (group_id, subject_id, semester_id) DO UPDATE SET group_id = EXCLUDED.group_id
           RETURNING id`,
          [body.groupId, body.subjectId, body.semesterId]
        )
        const nextGroupSubjectId = groupSubject.rows[0]?.id
        if (!nextGroupSubjectId) throw createError({ statusCode: 500, message: 'Топ пен пәнді байланыстыру мүмкін болмады.' })
        groupSubjectId = nextGroupSubjectId
      }
      const updated = await client.query(
        `UPDATE public.teacher_assignments SET teacher_id = $2, group_subject_id = $3
         WHERE id = $1 RETURNING id`,
        [recordId, body.teacherId, groupSubjectId]
      )
      if (!updated.rows[0]) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })
      return updated
    })
  }
  if (!result.rows[0]) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })
  return { id: result.rows[0].id }
})
