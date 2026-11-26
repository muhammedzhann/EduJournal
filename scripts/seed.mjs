import { readFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import bcrypt from 'bcryptjs'
import pg from 'pg'

const { Pool } = pg
const connectionString = process.env.DATABASE_URL
if (!connectionString) {
  throw new Error('DATABASE_URL is missing. Copy .env.example to .env and configure PostgreSQL.')
}

const pool = new Pool({ connectionString, connectionTimeoutMillis: 5000 })
const demoAccounts = [
  { username: 'admin', password: 'DemoAdmin2026!', role: 'admin' },
  { username: 'teacher.one', password: 'DemoTeacher2026!', role: 'teacher', fullName: 'Әлихан Нұрланов', department: 'Ақпараттық жүйелер' },
  { username: 'teacher.two', password: 'DemoTeacher2026!', role: 'teacher', fullName: 'Мадина Серік', department: 'Компьютерлік ғылымдар' },
  { username: 'teacher.three', password: 'DemoTeacher2026!', role: 'teacher', fullName: 'Ержан Қасымов', department: 'Ақпараттық технологиялар' }
]
const course3Groups = ['ИП-24-3к1', 'ИП-24-3к2', 'ИП-24-3к3']
const course4Groups = ['ИП-24-4к1', 'ИП-24-4к2', 'ИП-24-4к3']
const course3Subjects = Array.from({ length: 11 }, (_, index) => `IP3-${String(index + 1).padStart(2, '0')}`)
const course4Subjects = Array.from({ length: 6 }, (_, index) => `IP4-${String(index + 1).padStart(2, '0')}`)
const subjectCodes = [...course3Subjects, ...course4Subjects]
const teacherBySubject = new Map([
  ...course3Subjects.slice(0, 4).map((code) => [code, 'teacher.one']),
  ...course3Subjects.slice(4, 8).map((code) => [code, 'teacher.two']),
  ...course3Subjects.slice(8).map((code) => [code, 'teacher.three']),
  ...course4Subjects.slice(0, 2).map((code) => [code, 'teacher.one']),
  ...course4Subjects.slice(2, 4).map((code) => [code, 'teacher.two']),
  ...course4Subjects.slice(4).map((code) => [code, 'teacher.three'])
])

async function getId(client, sql, values, label) {
  const result = await client.query(sql, values)
  if (!result.rows[0]) throw new Error(`Could not find demo ${label}.`)
  return result.rows[0].id
}

async function seed() {
  const client = await pool.connect()
  try {
    await client.query('BEGIN')
    const seedSql = await readFile(resolve('database/seed.sql'), 'utf8')
    await client.query(seedSql)

    const users = new Map()
    for (const account of demoAccounts) {
      const passwordHash = await bcrypt.hash(account.password, 12)
      await client.query(
        `INSERT INTO public.users (username, password_hash, role)
         VALUES ($1, $2, $3)
         ON CONFLICT (username) DO NOTHING`,
        [account.username, passwordHash, account.role]
      )
      const existing = await client.query(
        `SELECT id, password_hash, role FROM public.users WHERE username = $1`,
        [account.username]
      )
      const user = existing.rows[0]
      if (!user || user.role !== account.role) {
        throw new Error(`Demo account "${account.username}" already exists with a different role; no data was overwritten.`)
      }
      users.set(account.username, user.id)
    }

    const groupIds = new Map()
    const groupNames = [...course3Groups, ...course4Groups]
    for (const groupName of groupNames) {
      groupIds.set(groupName, await getId(
        client,
        `SELECT id FROM public.groups WHERE name = $1`,
        [groupName],
        `group ${groupName}`
      ))
    }

    const teacherIds = new Map()
    for (const account of demoAccounts.filter((item) => item.role === 'teacher')) {
      await client.query(
        `INSERT INTO public.teachers (user_id, full_name, department)
         VALUES ($1, $2, $3)
         ON CONFLICT (user_id) DO NOTHING`,
        [users.get(account.username), account.fullName, account.department]
      )
      teacherIds.set(account.username, await getId(
        client,
        `SELECT id FROM public.teachers WHERE user_id = $1`,
        [users.get(account.username)],
        `teacher ${account.username}`
      ))
    }

    const semesterId = await getId(
      client,
      `SELECT id FROM public.semesters
       WHERE academic_year = $1 AND term = $2 AND start_date = $3`,
      ['2026-2027', 2, '2027-03-01'],
      'semester'
    )
    const subjectRows = await client.query(
      `SELECT id, code FROM public.subjects WHERE code = ANY($1)`,
      [subjectCodes]
    )
    const subjectIds = new Map(subjectRows.rows.map((subject) => [subject.code, subject.id]))
    if (subjectIds.size !== subjectCodes.length) throw new Error('A demo subject is missing.')

    for (const groupName of groupNames) {
      const groupSubjects = course3Groups.includes(groupName) ? course3Subjects : course4Subjects
      for (const subjectCode of groupSubjects) {
        const teacherUsername = teacherBySubject.get(subjectCode)
        if (!teacherUsername) throw new Error(`No demo teacher is assigned to ${subjectCode}.`)
        await client.query(
          `INSERT INTO public.group_subjects (group_id, subject_id, semester_id)
           VALUES ($1, $2, $3)
           ON CONFLICT (group_id, subject_id, semester_id) DO NOTHING`,
          [groupIds.get(groupName), subjectIds.get(subjectCode), semesterId]
        )
        const groupSubjectId = await getId(
          client,
          `SELECT id FROM public.group_subjects
           WHERE group_id = $1 AND subject_id = $2 AND semester_id = $3`,
          [groupIds.get(groupName), subjectIds.get(subjectCode), semesterId],
          `group subject ${groupName}/${subjectCode}`
        )
        const existingAssignment = await client.query(
          `SELECT id, teacher_id FROM public.teacher_assignments
           WHERE group_subject_id = $1 ORDER BY id`,
          [groupSubjectId]
        )
        if (existingAssignment.rows.length > 1) {
          throw new Error(`Group subject ${groupName}/${subjectCode} has multiple teacher assignments; resolve them before reseeding.`)
        }
        let assignmentId
        if (existingAssignment.rows[0]) {
          assignmentId = existingAssignment.rows[0].id
          if (String(existingAssignment.rows[0].teacher_id) !== String(teacherIds.get(teacherUsername))) {
            await client.query(
              `UPDATE public.teacher_assignments SET teacher_id = $2 WHERE id = $1`,
              [assignmentId, teacherIds.get(teacherUsername)]
            )
          }
        } else {
          assignmentId = await getId(
            client,
            `INSERT INTO public.teacher_assignments (teacher_id, group_subject_id)
             VALUES ($1, $2) RETURNING id`,
            [teacherIds.get(teacherUsername), groupSubjectId],
            'teacher assignment'
          )
        }
      }
    }

    const demoTeacherIds = [...teacherIds.values()]
    const duplicateAssignments = await client.query(
      `SELECT ta.group_subject_id
       FROM public.teacher_assignments ta
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       JOIN public.subjects sub ON sub.id = gs.subject_id
       WHERE ta.teacher_id = ANY($1::bigint[]) AND sub.code = ANY($2::text[])
       GROUP BY ta.group_subject_id
       HAVING count(*) > 1`,
      [demoTeacherIds, subjectCodes]
    )
    if (duplicateAssignments.rows.length) {
      throw new Error('Some demo group subjects have multiple demo teachers; resolve those assignments before reseeding.')
    }
    for (const subjectCode of subjectCodes) {
      await client.query(
        `UPDATE public.teacher_assignments ta
         SET teacher_id = $1
         FROM public.group_subjects gs
         WHERE ta.group_subject_id = gs.id
           AND gs.subject_id = $2
           AND ta.teacher_id = ANY($3::bigint[])`,
        [teacherIds.get(teacherBySubject.get(subjectCode)), subjectIds.get(subjectCode), demoTeacherIds]
      )
    }

    await client.query('COMMIT')
    console.log(`Seed complete: ${demoAccounts.length} local staff accounts, ${groupNames.length} course groups, ${subjectCodes.length} course subjects, semester 2 teacher assignments.`)
  } catch (error) {
    await client.query('ROLLBACK')
    throw error
  } finally {
    client.release()
  }
}

try {
  await seed()
} catch (error) {
  console.error('Demo seed failed:', error)
  process.exitCode = 1
} finally {
  await pool.end()
}
