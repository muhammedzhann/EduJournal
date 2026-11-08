import { hash } from 'bcryptjs'
import { z } from 'zod'
import { query, withTransaction } from '../../../utils/db'
import { requireRole } from '../../../utils/auth'
import { positiveId, readBodySchema } from '../../../utils/validation'

const idSchema = z.coerce.number().int().positive()
const passwordSchema = z.string().min(8, 'Құпиясөз кемінде 8 таңба болуы керек.').max(72).refine(
  (value) => Buffer.byteLength(value, 'utf8') <= 72,
  'Құпиясөз 72 байттан аспауы керек.'
)
const schemas = {
  students: z.object({
    fullName: z.string().trim().min(2).max(150),
    groupId: idSchema,
    nationalId: z.string().regex(/^\d{12}$/, 'ЖСН 12 цифрдан тұруы керек.'),
    password: passwordSchema.optional()
  }),
  teachers: z.object({
    fullName: z.string().trim().min(2).max(150),
    department: z.string().trim().min(2).max(120),
    password: passwordSchema.optional()
  }),
  groups: z.object({ name: z.string().trim().min(1).max(50), courseNumber: z.number().int().min(1).max(4) }),
  subjects: z.object({ name: z.string().trim().min(1).max(120), code: z.string().trim().min(1).max(20) }),
  semesters: z.object({
    academicYear: z.string().regex(/^\d{4}-\d{4}$/),
    term: z.number().int().min(1).max(2),
    startDate: z.string().date(),
    endDate: z.string().date()
  }).refine((value) => value.endDate >= value.startDate, 'Семестр соңы басталу күнінен кейін болуы керек.'),
  assignments: z.object({ teacherId: idSchema, groupId: idSchema, subjectId: idSchema, semesterId: idSchema }),
  schedule: z.object({
    assignmentId: idSchema,
    dayOfWeek: z.number().int().min(1).max(7),
    startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    room: z.string().trim().min(1).max(50)
  }).refine((value) => value.endTime > value.startTime, 'Сабақтың аяқталу уақыты басталу уақытынан кейін болуы керек.')
} as const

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
      const student = await client.query<{ user_id: string }>(
        'SELECT user_id FROM public.students WHERE id = $1',
        [recordId]
      )
      const userId = student.rows[0]?.user_id
      if (!userId) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })
      const updated = await client.query(
        `UPDATE public.students
         SET full_name = $2, group_id = $3, national_id = $4
         WHERE id = $1 RETURNING id`,
        [recordId, body.fullName, body.groupId, body.nationalId]
      )
      if (updatedPasswordHash) {
        await client.query('UPDATE public.users SET password_hash = $2 WHERE id = $1', [userId, updatedPasswordHash])
        await client.query('DELETE FROM public.auth_sessions WHERE user_id = $1', [userId])
      }
      return updated
    })
  } else if (key === 'teachers') {
    const body = await readBodySchema(event, schemas.teachers)
    const updatedPasswordHash = body.password ? await hash(body.password, 12) : null
    result = await withTransaction(async (client) => {
      const teacher = await client.query<{ user_id: string }>(
        'SELECT user_id FROM public.teachers WHERE id = $1',
        [recordId]
      )
      const userId = teacher.rows[0]?.user_id
      if (!userId) throw createError({ statusCode: 404, message: 'Жазба табылмады.' })

      const updated = await client.query(
        `UPDATE public.teachers SET full_name = $2, department = $3
         WHERE id = $1 RETURNING id`,
        [recordId, body.fullName, body.department]
      )
      if (updatedPasswordHash) {
        await client.query('UPDATE public.users SET password_hash = $2 WHERE id = $1', [userId, updatedPasswordHash])
        await client.query('DELETE FROM public.auth_sessions WHERE user_id = $1', [userId])
      }
      return updated
    })
  } else if (key === 'groups') {
    const body = await readBodySchema(event, schemas.groups)
    result = await query(
      `UPDATE public.groups SET name = $2, course_number = $3 WHERE id = $1 RETURNING id`,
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
       SET academic_year = $2, term = $3, start_date = $4, end_date = $5
       WHERE id = $1 RETURNING id`,
      [recordId, body.academicYear, body.term, body.startDate, body.endDate]
    )
  } else if (key === 'schedule') {
    const body = await readBodySchema(event, schemas.schedule)
    result = await query(
      `UPDATE public.schedule_entries
       SET teacher_assignment_id = $2, day_of_week = $3, start_time = $4, end_time = $5, classroom = $6
       WHERE id = $1 RETURNING id`,
      [recordId, body.assignmentId, body.dayOfWeek, body.startTime, body.endTime, body.room]
    )
  } else {
    const body = await readBodySchema(event, schemas.assignments)
    result = await withTransaction(async (client) => {
      const groupSubject = await client.query<{ id: string }>(
        `INSERT INTO public.group_subjects (group_id, subject_id, semester_id)
         VALUES ($1, $2, $3)
         ON CONFLICT (group_id, subject_id, semester_id) DO UPDATE SET group_id = EXCLUDED.group_id
         RETURNING id`,
        [body.groupId, body.subjectId, body.semesterId]
      )
      const groupSubjectId = groupSubject.rows[0]?.id
      if (!groupSubjectId) throw createError({ statusCode: 500, message: 'Топ пен пәнді байланыстыру мүмкін болмады.' })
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
