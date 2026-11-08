import { hash } from 'bcryptjs'
import { randomUUID } from 'node:crypto'
import { z } from 'zod'
import { withTransaction } from '../../utils/db'
import { requireRole } from '../../utils/auth'
import { readBodySchema } from '../../utils/validation'

const id = z.coerce.number().int().positive()
const password = z.string().min(8).max(72).refine(
  (value) => Buffer.byteLength(value, 'utf8') <= 72,
  'Құпиясөз 72 байттан аспауы керек.'
)
const schemas = {
  students: z.object({
    username: z.string().trim().min(3).max(50),
    password,
    fullName: z.string().trim().min(2).max(150),
    groupId: id,
    nationalId: z.string().regex(/^\d{12}$/, 'ЖСН 12 цифрдан тұруы керек.')
  }),
  teachers: z.object({
    username: z.string().trim().min(3).max(50),
    password,
    fullName: z.string().trim().min(2).max(150),
    department: z.string().trim().min(2).max(120)
  }),
  groups: z.object({ name: z.string().trim().min(1).max(50), courseNumber: z.number().int().min(1).max(4) }),
  subjects: z.object({ name: z.string().trim().min(1).max(120), code: z.string().trim().min(1).max(20) }),
  semesters: z.object({
    academicYear: z.string().regex(/^\d{4}-\d{4}$/),
    term: z.number().int().min(1).max(2),
    startDate: z.string().date(),
    endDate: z.string().date()
  }).refine((value) => value.endDate >= value.startDate, 'Семестр соңы басталу күнінен кейін болуы керек.'),
  assignments: z.object({ teacherId: id, groupId: id, subjectId: id, semesterId: id }),
  schedule: z.object({
    assignmentId: id,
    dayOfWeek: z.number().int().min(1).max(7),
    startTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    endTime: z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/),
    room: z.string().trim().min(1).max(50)
  }).refine((value) => value.endTime > value.startTime, 'Сабақтың аяқталу уақыты басталу уақытынан кейін болуы керек.')
} as const

export default defineEventHandler(async (event) => {
  await requireRole(event, 'admin')
  const resource = getRouterParam(event, 'resource')
  if (!resource || !Object.hasOwn(schemas, resource)) {
    throw createError({ statusCode: 404, message: 'Ресурс табылмады.' })
  }
  const key = resource as keyof typeof schemas

  const created = await withTransaction(async (client) => {
    if (key === 'students') {
      const body = await readBodySchema(event, schemas.students)
      const passwordHash = await hash(body.password, 12)
      const user = await client.query<{ id: string }>(
        `INSERT INTO public.users (username, password_hash, role)
         VALUES ($1, $2, 'student') RETURNING id`,
        [body.username, passwordHash]
      )
      const userId = user.rows[0]?.id
      if (!userId) throw createError({ statusCode: 500, message: 'Пайдаланушыны жасау мүмкін болмады.' })
      const student = await client.query<{ id: string }>(
        `INSERT INTO public.students (user_id, full_name, group_id, student_number, national_id)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [userId, body.fullName, body.groupId, `__pending_${randomUUID()}`, body.nationalId]
      )
      const studentId = student.rows[0]?.id
      if (!studentId) throw createError({ statusCode: 500, message: 'Студентті жасау мүмкін болмады.' })
      return client.query(
        `UPDATE public.students SET student_number = $2 WHERE id = $1 RETURNING id`,
        [studentId, `STU-${studentId.padStart(6, '0')}`]
      )
    }
    if (key === 'teachers') {
      const body = await readBodySchema(event, schemas.teachers)
      const passwordHash = await hash(body.password, 12)
      const user = await client.query<{ id: string }>(
        `INSERT INTO public.users (username, password_hash, role)
         VALUES ($1, $2, 'teacher') RETURNING id`,
        [body.username, passwordHash]
      )
      const userId = user.rows[0]?.id
      if (!userId) throw createError({ statusCode: 500, message: 'Пайдаланушыны жасау мүмкін болмады.' })
      return client.query(
        `INSERT INTO public.teachers (user_id, full_name, department)
         VALUES ($1, $2, $3) RETURNING id`,
        [userId, body.fullName, body.department]
      )
    }
    if (key === 'groups') {
      const body = await readBodySchema(event, schemas.groups)
      return client.query(
        `INSERT INTO public.groups (name, course_number)
         VALUES ($1, $2) RETURNING id`,
        [body.name, body.courseNumber]
      )
    }
    if (key === 'subjects') {
      const body = await readBodySchema(event, schemas.subjects)
      return client.query(
        `INSERT INTO public.subjects (name, code) VALUES ($1, $2) RETURNING id`,
        [body.name, body.code]
      )
    }
    if (key === 'semesters') {
      const body = await readBodySchema(event, schemas.semesters)
      return client.query(
        `INSERT INTO public.semesters (academic_year, term, start_date, end_date)
         VALUES ($1, $2, $3, $4) RETURNING id`,
        [body.academicYear, body.term, body.startDate, body.endDate]
      )
    }
    if (key === 'schedule') {
      const body = await readBodySchema(event, schemas.schedule)
      return client.query(
        `INSERT INTO public.schedule_entries
           (teacher_assignment_id, day_of_week, start_time, end_time, classroom)
         VALUES ($1, $2, $3, $4, $5) RETURNING id`,
        [body.assignmentId, body.dayOfWeek, body.startTime, body.endTime, body.room]
      )
    }

    const body = await readBodySchema(event, schemas.assignments)
    const groupSubject = await client.query<{ id: string }>(
      `INSERT INTO public.group_subjects (group_id, subject_id, semester_id)
       VALUES ($1, $2, $3)
       ON CONFLICT (group_id, subject_id, semester_id) DO UPDATE SET group_id = EXCLUDED.group_id
       RETURNING id`,
      [body.groupId, body.subjectId, body.semesterId]
    )
    const groupSubjectId = groupSubject.rows[0]?.id
    if (!groupSubjectId) throw createError({ statusCode: 500, message: 'Топ пен пәнді байланыстыру мүмкін болмады.' })
    return client.query(
      `INSERT INTO public.teacher_assignments (teacher_id, group_subject_id)
       VALUES ($1, $2) RETURNING id`,
      [body.teacherId, groupSubjectId]
    )
  })

  const createdId = created.rows[0]?.id
  if (!createdId) throw createError({ statusCode: 500, message: 'Жазбаны жасау мүмкін болмады.' })
  setResponseStatus(event, 201)
  return { id: createdId }
})
