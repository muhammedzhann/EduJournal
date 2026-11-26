import assert from 'node:assert/strict'
import { randomInt, randomUUID } from 'node:crypto'
import test from 'node:test'
import { hash } from 'bcryptjs'
import { Pool } from 'pg'

const appUrl = process.env.EDUJOURNAL_QA_APP_URL
const databaseUrl = process.env.EDUJOURNAL_QA_DATABASE_URL

async function api(path, { cookie, method = 'GET', body, status = 200 } = {}) {
  const multipart = body instanceof FormData
  const headers = { Origin: appUrl }
  if (cookie) headers.Cookie = cookie
  if (body !== undefined && !multipart) headers['Content-Type'] = 'application/json'
  const response = await fetch(`${appUrl}/api${path}`, {
    method,
    headers,
    body: multipart ? body : body === undefined ? undefined : JSON.stringify(body)
  })
  assert.equal(response.status, status, `${method} ${path}: ${response.status} ${response.statusText}`)
  return { body: await response.json(), session: response.headers.get('set-cookie') }
}

async function login(role, identifier, password) {
  const { body, session } = await api('/auth/login', { method: 'POST', body: { role, identifier, password } })
  assert.equal(body.user.role, role)
  assert.match(session, /\bHttpOnly\b/i)
  assert.match(session, /\bSameSite=Strict\b/i)
  return { user: body.user, cookie: session.split(';')[0] }
}

async function createResource(cookie, resource, body) {
  const created = await api(`/admin/${resource}`, { method: 'POST', cookie, body, status: 201 })
  return String(created.body.id)
}

test('academic workflow persists grades and audit events with server role checks', {
  skip: !appUrl || !databaseUrl ? 'requires an isolated application and QA database' : false,
  timeout: 30_000
}, async () => {
  const localHosts = new Set(['localhost', '127.0.0.1', '[::1]'])
  const url = new URL(databaseUrl)
  assert.equal(url.pathname, '/edujournal_qa', 'The test adds fixtures to the disposable edujournal_qa database.')
  assert.ok(localHosts.has(url.hostname))
  assert.ok(localHosts.has(new URL(appUrl).hostname))

  const pool = new Pool({ connectionString: databaseUrl })
  const suffix = randomUUID().slice(0, 8)
  const password = randomUUID().slice(0, 6)
  const usernameStem = `qa${[...suffix].map((digit) => 'abcdefghijklmnop'[Number.parseInt(digit, 16)]).join('')}`
  const adminUsername = `qa-admin-${suffix}`
  const teacherName = `QA Teacher ${suffix}`
  const nationalId = String(randomInt(100_000_000_000, 999_999_999_998))

  try {
    await pool.query('INSERT INTO public.users (username, password_hash, role) VALUES ($1, $2, $3)', [
      adminUsername, await hash(password, 4), 'admin'
    ])
    await api('/student/grades', { status: 401 })
    const { cookie: admin } = await login('admin', adminUsername, password)
    const semesters = await api('/admin/semesters', { cookie: admin })
    const calendar = semesters.body.items.filter((item) => item.academic_year === '2026-2027').sort((a, b) => a.term - b.term)
    assert.deepEqual(calendar.map(({ start_date, end_date, session_end_date }) => [start_date, end_date, session_end_date]), [
      ['2026-09-01', '2026-12-14', '2027-01-28'],
      ['2027-03-01', '2027-06-13', '2027-07-28']
    ])
    const rejectedWrite = await fetch(`${appUrl}/api/admin/groups`, {
      method: 'POST',
      headers: { Cookie: admin, Origin: 'https://unrelated.example', 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: `QA rejected ${suffix}`, courseNumber: 1 })
    })
    assert.equal(rejectedWrite.status, 403)
    const groupId = await createResource(admin, 'groups', { name: `QA ${suffix}`, courseNumber: 1 })
    await api('/admin/teachers', {
      method: 'POST', cookie: admin, status: 400,
      body: { username: `qa-short-${suffix}`, password: 'abc12', fullName: teacherName, department: 'QA Faculty' }
    })
    const teacherId = await createResource(admin, 'teachers', {
      username: `qa-teacher-${suffix}`, password, fullName: teacherName, department: 'QA Faculty'
    })
    const { cookie: teacher, user: teacherUser } = await login('teacher', teacherName, password)
    const colleagueUsername = `qa-colleague-${suffix}`
    const colleagueId = await createResource(admin, 'teachers', {
      username: colleagueUsername, password, fullName: 'QA Colleague', department: 'QA Faculty'
    })
    const { cookie: colleague, user: colleagueUser } = await login('teacher', colleagueUsername, password)
    const subjectId = await createResource(admin, 'subjects', { name: `QA subject ${suffix}`, code: `QA${suffix}` })
    const academicYear = randomInt(2100, 9100)
    const semesterId = await createResource(admin, 'semesters', {
      academicYear: `${academicYear}-${academicYear + 1}`, term: 1,
      startDate: `${academicYear}-09-01`, endDate: `${academicYear}-12-31`
    })
    const assignmentId = await createResource(admin, 'assignments', { teacherId, groupId, subjectId, semesterId })
    const directory = (await api('/admin/teachers', { cookie: admin })).body.items
    assert.deepEqual(directory.find(({ id }) => String(id) === teacherId)?.subject_ids, [subjectId])
    assert.deepEqual(directory.find(({ id }) => String(id) === colleagueId)?.subject_ids, [])
    const firstStudent = { username: `${usernameStem}@1`, password, fullName: 'QA Student', nationalId, groupId }
    const secondStudent = { ...firstStudent, username: `${usernameStem}@181`, fullName: 'QA Classmate', nationalId: String(Number(nationalId) + 1) }
    await api('/admin/students', {
      method: 'POST', cookie: admin, status: 400, body: { ...firstStudent, password: 'abc12' }
    })
    for (const username of ['жасик@17', 'zhasik', 'zhasik@', 'zhasik@17a']) {
      await api('/admin/students', {
        method: 'POST', cookie: admin, status: 400, body: { ...firstStudent, username }
      })
    }
    const [studentId, classmateId] = await Promise.all([
      createResource(admin, 'students', firstStudent),
      createResource(admin, 'students', secondStudent)
    ])
    const registrationNumbers = await pool.query(
      `SELECT student_number, EXTRACT(YEAR FROM now() AT TIME ZONE 'Asia/Almaty')::integer AS year
       FROM public.students WHERE id = ANY($1::bigint[]) ORDER BY length(student_number), student_number`,
      [[studentId, classmateId]]
    )
    assert.equal(registrationNumbers.rowCount, 2)
    const [firstNumber, secondNumber] = registrationNumbers.rows.map(({ student_number, year }) => {
      assert.match(student_number, new RegExp(`^EDJ-${year}-[0-9]{2,}$`))
      return BigInt(student_number.split('-')[2])
    })
    assert.equal(secondNumber, firstNumber + 1n)
    await assert.rejects(
      pool.query("UPDATE public.students SET student_number = 'CHANGED' WHERE id = $1", [studentId]),
      { code: '23514' }
    )
    const { cookie: student, user: studentUser } = await login('student', nationalId, password)
    const { cookie: classmate } = await login('student', String(Number(nationalId) + 1), password)
    assert.equal(String(studentUser.studentId), studentId)

    const guests = await fetch(`${appUrl}/student/dashboard`, { redirect: 'manual' })
    assert.equal(guests.status, 302)
    assert.equal(guests.headers.get('location'), '/login')
    const workspaces = [
      ['student', student, ['assignments', 'dashboard', 'examinations', 'grades', 'schedule']],
      ['teacher', teacher, ['assessments', 'dashboard', 'documents', 'examinations', 'grade-audit', 'gradebook', 'groups']],
      ['admin', admin, ['assignments', 'dashboard', 'documents', 'examinations', 'grade-audit', 'groups', 'schedule', 'semesters', 'students', 'subjects', 'teachers']]
    ]
    for (const [role, cookie, pages] of workspaces) {
      const routes = [`/${role}`, ...pages.map((page) => `/${role}/${page}`), '/announcements', '/settings']
      for (const route of routes) {
        const response = await fetch(`${appUrl}${route}`, { redirect: 'manual', headers: { Cookie: cookie } })
        assert.equal(response.status, 200, `SSR ${route}`)
        assert.match(response.headers.get('content-type'), /text\/html/)
        const html = await response.text()
        const main = html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1]
        assert.ok(main?.trim(), `Main content ${route}`)
        assert.doesNotMatch(main, /<(?:header|h1)\b/i, `No page heading ${route}`)
        assert.match(html, /<header[^>]*class="workspace-header\b/, `Navigation header ${route}`)
        assert.match(html, /class="workspace-sidebar\b/, `Sidebar ${route}`)
        assert.match(html, /aria-keyshortcuts=/, `Search ${route}`)
        if (role === 'teacher') assert.doesNotMatch(html, /href="\/teacher\/profile"/, `Teacher profile link ${route}`)
      }
    }
    const loginPage = await fetch(`${appUrl}/login`)
    assert.equal(loginPage.status, 200)
    const loginHtml = await loginPage.text()
    assert.match(loginHtml, /<h1\b[^>]*\bid="login-title"/)
    assert.match(loginHtml, /<form\b[^>]*\baria-labelledby="login-title"/)

    await api('/admin/groups', { cookie: student, status: 403 })
    const oldProfile = await fetch(`${appUrl}/student/profile`, { redirect: 'manual', headers: { Cookie: student } })
    assert.equal(oldProfile.status, 302)
    assert.equal(oldProfile.headers.get('location'), '/settings')
    const oldTeacherProfile = await fetch(`${appUrl}/teacher/profile`, { redirect: 'manual', headers: { Cookie: teacher } })
    assert.equal(oldTeacherProfile.status, 302)
    assert.equal(oldTeacherProfile.headers.get('location'), '/settings')
    const settingsPage = await fetch(`${appUrl}/settings`, { headers: { Cookie: student } })
    assert.equal(settingsPage.status, 200)
    assert.match(await settingsPage.text(), /profile-settings-title/)
    await api('/settings', { status: 401 })
    await api('/settings', { method: 'PATCH', cookie: student, body: {
      contactEmail: 'qa-contact@example.com', phone: '+7 700 000 00 00', showNotifications: false
    } })
    const studentSettings = (await api('/settings', { cookie: student })).body
    assert.equal(studentSettings.contactEmail, 'qa-contact@example.com')
    assert.equal(studentSettings.groupName, `QA ${suffix}`)
    assert.equal(studentSettings.courseNumber, 1)
    const teacherSettings = (await api('/settings', { cookie: teacher })).body
    assert.equal(teacherSettings.contactEmail, '')
    assert.equal(teacherSettings.department, 'QA Faculty')
    assert.ok(!('nationalId' in teacherSettings))
    assert.equal((await api('/auth/me', { cookie: student })).body.user.showNotifications, false)
    await api('/settings/locale', { method: 'PATCH', body: { locale: 'ru' }, status: 401 })
    await api('/settings/locale', { method: 'PATCH', cookie: student, body: { locale: 'unsupported' }, status: 400 })
    await api('/settings/locale', { method: 'PATCH', cookie: student, body: { locale: 'ru' } })
    assert.equal((await api('/auth/me', { cookie: student })).body.user.locale, 'ru')
    assert.equal((await api('/auth/me', { cookie: teacher })).body.user.locale, null)
    assert.equal((await api('/settings', { cookie: student })).body.contactEmail, 'qa-contact@example.com')
    const russianSettings = await fetch(`${appUrl}/settings`, { headers: { Cookie: student } })
    assert.match(await russianSettings.text(), /<html[^>]*lang="ru"/)
    const avatarPath = `${appUrl}/api/settings/avatar`
    const avatarHeaders = { Cookie: student, Origin: appUrl, 'Content-Type': 'image/png' }
    assert.equal((await fetch(avatarPath, { method: 'PUT', headers: avatarHeaders, body: 'invalid' })).status, 415)
    const avatar = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jOJ0AAAAASUVORK5CYII=', 'base64')
    assert.equal((await fetch(avatarPath, { method: 'PUT', headers: avatarHeaders, body: avatar })).status, 200)
    const avatarResponse = await fetch(avatarPath, { headers: { Cookie: student } })
    assert.equal(avatarResponse.headers.get('content-type'), 'image/png')
    assert.deepEqual(Buffer.from(await avatarResponse.arrayBuffer()), avatar)
    await api('/settings/avatar', { cookie: teacher, status: 404 })
    const documentsPath = '/admin/documents'
    const documentForm = (contents, category = 'academic', linkedStudentId = studentId) => {
      const form = new FormData()
      form.set('metadata', JSON.stringify({ category, description: 'QA file', studentId: linkedStudentId }))
      form.set('document', new Blob([contents]), 'qa.pdf')
      return form
    }
    await api(documentsPath, { cookie: student, status: 403 })
    await api(documentsPath, { method: 'POST', cookie: admin, body: documentForm('text only'), status: 415 })
    const documentBytes = '%PDF-1.4\n%%EOF\n'
    const { body: document } = await api(documentsPath, { method: 'POST', cookie: admin, body: documentForm(documentBytes), status: 201 })
    const documentItemPath = `${documentsPath}/${document.id}`
    const documentItem = (await api(documentsPath, { cookie: admin })).body.items.find(({ id }) => id === document.id)
    assert.equal(documentItem.student_name, 'QA Student')
    assert.equal(documentItem.category, 'academic')
    assert.ok(!('file_data' in documentItem))
    await api(documentsPath, { cookie: teacher, status: 403 })
    await api(`${documentItemPath}/sharing`, { method: 'PATCH', cookie: admin, body: { teacherIds: [teacherId] }, status: 403 })
    await api(documentItemPath, { cookie: student, status: 403 })
    const documentResponse = await fetch(`${appUrl}/api${documentItemPath}`, { headers: { Cookie: admin } })
    assert.equal(documentResponse.status, 200)
    assert.match(documentResponse.headers.get('content-disposition'), /^attachment;/)
    assert.equal(await documentResponse.text(), documentBytes)
    await api(documentItemPath, { method: 'DELETE', cookie: admin })
    await api(documentItemPath, { cookie: admin, status: 404 })
    const teacherDocumentsPath = '/teacher/documents'
    await api(teacherDocumentsPath, { status: 401 })
    await api(teacherDocumentsPath, { cookie: student, status: 403 })
    assert.deepEqual((await api(teacherDocumentsPath, { cookie: colleague })).body, { items: [], students: [] })
    const { body: systemDocument } = await api(documentsPath, {
      method: 'POST', cookie: admin, body: documentForm(documentBytes, 'system', null), status: 201
    })
    const sharingPath = `${documentsPath}/${systemDocument.id}/sharing`
    const sharedPath = `${teacherDocumentsPath}/shared/${systemDocument.id}`
    await api(sharedPath, { cookie: teacher, status: 404 })
    await api(sharingPath, { method: 'PATCH', cookie: teacher, body: { teacherIds: [teacherId] }, status: 403 })
    await api(sharingPath, { method: 'PATCH', cookie: admin, body: { teacherIds: [teacherId] } })
    const sharedFile = (await api(teacherDocumentsPath, { cookie: teacher })).body.items.find(({ source }) => source === 'shared')
    assert.equal(sharedFile.id, systemDocument.id)
    assert.equal(sharedFile.category, 'system')
    assert.deepEqual((await api(teacherDocumentsPath, { cookie: colleague })).body.items, [])
    await api(sharedPath, { cookie: colleague, status: 404 })
    await api(sharedPath, { cookie: student, status: 403 })
    const sharedDownload = await fetch(`${appUrl}/api${sharedPath}`, { headers: { Cookie: teacher } })
    assert.equal(sharedDownload.status, 200)
    assert.equal(await sharedDownload.text(), documentBytes)
    await api(sharingPath, { method: 'PATCH', cookie: admin, body: { teacherIds: [] } })
    await api(sharedPath, { cookie: teacher, status: 404 })
    await api(`${documentsPath}/${systemDocument.id}`, { method: 'DELETE', cookie: admin })
    await api(teacherDocumentsPath, { method: 'POST', cookie: teacher, body: documentForm('text only'), status: 415 })
    await api(teacherDocumentsPath, { method: 'POST', cookie: teacher, body: documentForm(documentBytes, 'identity'), status: 400 })
    await api(teacherDocumentsPath, { method: 'POST', cookie: colleague, body: documentForm(documentBytes), status: 403 })
    const { body: teacherDocument } = await api(teacherDocumentsPath, { method: 'POST', cookie: teacher, body: documentForm(documentBytes), status: 201 })
    const teacherDocumentPath = `${teacherDocumentsPath}/${teacherDocument.id}`
    const teacherLibrary = (await api(teacherDocumentsPath, { cookie: teacher })).body
    assert.deepEqual(new Set(teacherLibrary.students.map(({ id }) => id)), new Set([studentId, classmateId]))
    assert.equal(teacherLibrary.items[0].student_name, 'QA Student')
    assert.equal(teacherLibrary.items[0].source, 'library')
    assert.ok(!('file_data' in teacherLibrary.items[0]))
    await api(teacherDocumentPath, { cookie: colleague, status: 404 })
    await api(teacherDocumentPath, { method: 'DELETE', cookie: colleague, status: 404 })
    const teacherDownload = await fetch(`${appUrl}/api${teacherDocumentPath}`, { headers: { Cookie: teacher } })
    assert.equal(teacherDownload.status, 200)
    assert.match(teacherDownload.headers.get('content-disposition'), /^attachment;/)
    assert.equal(await teacherDownload.text(), documentBytes)
    const examPath = '/admin/examinations'
    const { body: examList } = await api(examPath, { cookie: admin })
    const examCourse = examList.courses.find((item) => item.group_name === `QA ${suffix}`)
    assert.equal(examCourse.session_start, `${academicYear}-12-15`)
    const exam = {
      courseId: examCourse.id, examDate: examCourse.session_start, startTime: '09:00',
      durationMinutes: 180, classroom: 'QA Exam Hall', examType: 'written'
    }
    await api(examPath, { cookie: student, status: 403 })
    await api(examPath, { method: 'POST', cookie: teacher, body: exam, status: 403 })
    await api(examPath, { method: 'POST', cookie: admin, body: { ...exam, examDate: `${academicYear}-12-14` }, status: 400 })
    await api(examPath, { method: 'POST', cookie: admin, body: { ...exam, startTime: '23:00' }, status: 400 })
    await api(examPath, { method: 'POST', cookie: admin, body: { ...exam, instructions: 'a'.repeat(2001) }, status: 400 })
    const instructions = 'Bring a pencil.\nShow your work.'
    const { body: examResult } = await api(examPath, { method: 'POST', cookie: admin, body: { ...exam, instructions }, status: 201 })
    await api(examPath, { method: 'POST', cookie: admin, body: exam, status: 409 })
    await api(`${examPath}/${examResult.id}`, {
      method: 'PATCH', cookie: admin, body: { ...exam, classroom: 'QA Exam Hall B', examType: 'oral' }
    })
    const savedExam = (await api(examPath, { cookie: admin })).body.items.find(({ id }) => id === examResult.id)
    assert.equal(savedExam.classroom, 'QA Exam Hall B')
    assert.equal(savedExam.duration_minutes, 180)
    assert.equal(savedExam.exam_type, 'oral')
    assert.equal(savedExam.instructions, instructions)
    const upcoming = '/announcements/upcoming-exams'
    assert.ok((await api(upcoming, { cookie: admin })).body.items.some(({ id }) => id === examResult.id))
    assert.ok((await api(upcoming, { cookie: teacher })).body.items.some(({ id }) => id === examResult.id))
    assert.deepEqual((await api(upcoming, { cookie: colleague })).body.items, [])
    assert.ok((await api(upcoming, { cookie: student })).body.items.some(({ id }) => id === examResult.id))
    const studentExamsPath = '/student/examinations'
    await api(studentExamsPath, { status: 401 })
    await api(studentExamsPath, { cookie: teacher, status: 403 })
    const studentExam = (await api(studentExamsPath, { cookie: student })).body.items.find(({ id }) => id === examResult.id)
    assert.equal(studentExam.is_upcoming, true)
    assert.equal(studentExam.classroom, savedExam.classroom)
    assert.equal(studentExam.exam_type, savedExam.exam_type)
    assert.equal(studentExam.instructions, instructions)
    const teacherExamsPath = '/teacher/examinations'
    await api(teacherExamsPath, { status: 401 })
    await api(teacherExamsPath, { cookie: student, status: 403 })
    assert.deepEqual((await api(teacherExamsPath, { cookie: teacher })).body.items, [studentExam])
    assert.deepEqual((await api(teacherExamsPath, { cookie: colleague })).body.items, [])
    assert.deepEqual(savedExam.teacher_names, [teacherName])
    const otherSubject = await createResource(admin, 'subjects', { name: `QA other exam ${suffix}`, code: `OTHER${suffix}` })
    const { rows: [otherCourse] } = await pool.query(
      `INSERT INTO public.group_subjects (group_id, subject_id, semester_id) VALUES ($1, $2, $3) RETURNING id`,
      [groupId, otherSubject, semesterId]
    )
    const { body: groupExam } = await api(examPath, {
      method: 'POST', cookie: admin, status: 201,
      body: { ...exam, courseId: otherCourse.id, startTime: '13:00' }
    })
    assert.ok((await api(teacherExamsPath, { cookie: teacher })).body.items.some(({ id }) => id === groupExam.id))
    assert.ok((await api(upcoming, { cookie: teacher })).body.items.some(({ id }) => id === groupExam.id))
    assert.deepEqual((await api(teacherExamsPath, { cookie: colleague })).body.items, [])
    await pool.query('DELETE FROM public.examinations WHERE id = $1', [groupExam.id])
    const notice = { title: 'QA session notice', message: 'QA exam calendar is available.', groupId, expiresOn: null, important: true }
    await api('/announcements', { method: 'POST', cookie: teacher, body: { ...notice, groupId: null }, status: 400 })
    await api('/announcements', { method: 'POST', cookie: colleague, body: notice, status: 400 })
    const { body: published } = await api('/announcements', { method: 'POST', cookie: teacher, body: notice, status: 201 })
    assert.ok((await api('/announcements', { cookie: student })).body.items.some(({ id }) => id === published.id))
    assert.ok(!(await api('/announcements', { cookie: colleague })).body.items.some(({ id }) => id === published.id))
    const feedPath = '/notifications/feed'
    const readPath = '/notifications/read'
    const readPublished = { source: 'announcement', id: published.id }
    await api(feedPath, { status: 401 })
    await api(readPath, { method: 'PATCH', body: readPublished, status: 401 })
    assert.equal((await api(feedPath, { cookie: student })).body.unread, 1)
    assert.deepEqual((await api(feedPath, { cookie: colleague })).body.items, [])
    await api(readPath, { method: 'PATCH', cookie: colleague, body: readPublished })
    assert.equal((await pool.query('SELECT * FROM public.announcement_reads WHERE announcement_id = $1', [published.id])).rowCount, 0)
    await api(readPath, { method: 'PATCH', cookie: student, body: readPublished })
    const studentFeed = (await api(feedPath, { cookie: student })).body
    assert.equal(studentFeed.unread, 0)
    assert.ok(studentFeed.items[0].read_at)
    assert.equal((await api(feedPath, { cookie: admin })).body.unread, 1)
    await api(readPath, { method: 'PATCH', cookie: admin, body: { source: 'all' } })
    assert.equal((await api(feedPath, { cookie: admin })).body.unread, 0)
    await api(`/announcements/${published.id}`, { method: 'DELETE', cookie: admin })
    await api('/teacher/profile', { status: 401 })
    await api('/teacher/profile', { cookie: student, status: 403 })
    assert.deepEqual((await api('/teacher/profile', { cookie: teacher })).body, {
      full_name: teacherName, username: `qa-teacher-${suffix}`, department: 'QA Faculty'
    })
    assert.deepEqual((await api(`/teacher/profile?teacherId=${teacherId}`, { cookie: colleague })).body, {
      full_name: 'QA Colleague', username: colleagueUsername, department: 'QA Faculty'
    })
    await api('/teacher/gradebook', { cookie: student, status: 403 })
    const gradebookPath = `/teacher/gradebook?assignmentId=${assignmentId}`
    await api(gradebookPath, { cookie: colleague, status: 404 })
    const gradebook = await api(gradebookPath, { cookie: teacher })
    assert.equal(String(gradebook.body.selectedAssignment.id), assignmentId)
    assert.deepEqual(new Set(gradebook.body.students.map(({ id }) => String(id))), new Set([studentId, classmateId]))

    const assessment = await api('/teacher/assessments', {
      method: 'POST', cookie: teacher, status: 201,
      body: { assignmentId, title: 'QA assignment', assessmentDate: `${academicYear}-10-01` }
    })
    const assessmentId = String(assessment.body.id)
    const scheduleEntry = { assignmentId, dayOfWeek: 4, startTime: '09:00', endTime: '10:30', room: 'QA 101' }
    const scheduleId = await createResource(admin, 'schedule', { ...scheduleEntry, lessonType: 'lecture' })
    const timetableRow = async () => (await api('/admin/schedule', { cookie: admin })).body.items
      .find(({ id }) => String(id) === scheduleId)
    assert.equal((await timetableRow())?.lesson_type, 'lecture')
    assert.equal(String((await timetableRow())?.subject_id), subjectId)
    assert.equal(String((await timetableRow())?.teacher_id), teacherId)
    const timetablePath = `/admin/schedule/${scheduleId}`
    await api(timetablePath, { method: 'PATCH', cookie: admin, body: scheduleEntry })
    assert.equal((await timetableRow())?.lesson_type, 'lecture')
    await api(timetablePath, { method: 'PATCH', cookie: admin, body: { ...scheduleEntry, lessonType: null } })
    assert.equal((await timetableRow())?.lesson_type, null)
    await api(timetablePath, { method: 'PATCH', cookie: admin, body: { ...scheduleEntry, lessonType: 'lab' }, status: 400 })
    await api(timetablePath, { method: 'PATCH', cookie: admin, body: { ...scheduleEntry, lessonType: 'practical' } })
    assert.equal((await timetableRow())?.lesson_type, 'practical')
    const schedule = await api('/student/schedule', { cookie: student })
    assert.ok(schedule.body.items.some((item) => item.room === 'QA 101'))
    const postGrade = (body, status = 200) => api('/teacher/grades', { method: 'POST', cookie: teacher, body, status })
    await api('/teacher/grades', {
      method: 'POST', cookie: colleague, body: { studentId, assessmentId, score: 50 }, status: 403
    })
    await postGrade({ studentId, assessmentId, score: 101 }, 400)
    await postGrade({ studentId, assessmentId, score: 80 })
    await postGrade({ studentId: classmateId, assessmentId, score: 12 })

    const studentGrades = async () => (await api('/student/grades', { cookie: student })).body.items
    assert.deepEqual((await studentGrades()).map(({ score }) => Number(score)), [80])
    const gradeOverview = (await api('/student/grades', { cookie: student })).body.subjectAverages[0]
    assert.equal(String(gradeOverview.semester_id), semesterId)
    assert.equal(gradeOverview.has_started, false)
    assert.equal(gradeOverview.is_current, false)
    assert.equal(Number(gradeOverview.period_average), 80)
    await postGrade({ studentId, assessmentId, score: 93.25 })
    assert.deepEqual((await studentGrades()).map(({ score }) => Number(score)), [93.25])
    const persisted = await pool.query('SELECT score FROM public.grades WHERE student_id = $1 AND assessment_id = $2', [studentId, assessmentId])
    assert.equal(Number(persisted.rows[0].score), 93.25)

    const deletion = await api(`/teacher/grades/${assessmentId}?studentId=${studentId}`, { method: 'DELETE', cookie: teacher })
    assert.equal(deletion.body.removed, true)
    assert.deepEqual((await studentGrades()).map(({ score }) => score), [null])
    const { rows: audit } = await pool.query(
      `SELECT actor_user_id, operation, previous_score::double precision, next_score::double precision
       FROM public.grade_audit_events WHERE student_id = $1 AND assessment_id = $2 ORDER BY id`,
      [studentId, assessmentId]
    )
    assert.deepEqual(audit, [
      { actor_user_id: teacherUser.id, operation: 'INSERT', previous_score: null, next_score: 80 },
      { actor_user_id: teacherUser.id, operation: 'UPDATE', previous_score: 80, next_score: 93.25 },
      { actor_user_id: teacherUser.id, operation: 'DELETE', previous_score: 93.25, next_score: null }
    ])
    const teacherAudit = await api(`/teacher/grade-audit?assessmentId=${assessmentId}`, { cookie: teacher })
    const adminAudit = await api(`/admin/grade-audit?assessmentId=${assessmentId}`, { cookie: admin })
    const colleagueAudit = await api(`/teacher/grade-audit?assessmentId=${assessmentId}`, { cookie: colleague })
    assert.equal(teacherAudit.body.events.length, 4)
    assert.equal(adminAudit.body.events.length, 4)
    assert.deepEqual(colleagueAudit.body.events, [])
    await api('/teacher/grade-audit', { cookie: student, status: 403 })
    await api('/admin/grade-audit', { cookie: teacher, status: 403 })
    await api('/admin/grade-audit/groups', { cookie: teacher, status: 403 })

    const registration = adminAudit.body.events.find((event) => event.student_id === studentId)?.student_number
    assert.ok(registrationNumbers.rows.some(({ student_number }) => student_number === registration))
    const filteredAudit = async (filters, status = 200) =>
      (await api(`/admin/grade-audit?${new URLSearchParams(filters)}`, { cookie: admin, status })).body
    const filtered = await filteredAudit({ search: registration.toLowerCase(), groupId, operation: 'UPDATE' })
    assert.equal(filtered.events.length, 1)
    const change = filtered.events[0]
    assert.equal(change.student_id, studentId)
    assert.equal(change.student_name, firstStudent.fullName)
    assert.equal(change.group_name, `QA ${suffix}`)
    assert.equal(change.subject_name, `QA subject ${suffix}`)
    assert.equal(change.subject_code, `QA${suffix}`)
    assert.equal(change.academic_year, `${academicYear}-${academicYear + 1}`)
    assert.equal(change.semester_term, 1)
    assert.equal(change.actor_name, teacherName)
    assert.equal(change.actor_username, `qa-teacher-${suffix}`)
    assert.equal(Number(change.previous_score), 80)
    assert.equal(Number(change.next_score), 93.25)
    assert.equal((await filteredAudit({ search: teacherName.toUpperCase(), assessmentId })).events.length, 4)
    assert.deepEqual((await filteredAudit({ search: '%' })).events, [])
    await filteredAudit({ from: '2026-02-30' }, 400)
    await filteredAudit({ from: '2026-02-02', to: '2026-02-01' }, 400)

    const notifications = (cookie) => api('/notifications', { cookie })
    const inbox = (await notifications(student)).body.items
    assert.deepEqual(inbox.map(({ kind }) => kind), [
      'grade_removed', 'grade_changed', 'grade_added',
      'schedule_changed', 'schedule_changed', 'schedule_changed', 'assessment_added'
    ])
    const classmateInbox = (await notifications(classmate)).body.items
    assert.deepEqual(classmateInbox.map(({ kind }) => kind), [
      'grade_added', 'schedule_changed', 'schedule_changed', 'schedule_changed', 'assessment_added'
    ])
    const inboxItem = `/notifications/${inbox[0].id}`
    await api(inboxItem, { cookie: classmate, method: 'PATCH', status: 404 })
    const notificationRead = await api(inboxItem, { cookie: student, method: 'PATCH' })
    assert.ok(notificationRead.body.read_at)
    assert.deepEqual((await api(feedPath, { cookie: student })).body.items, [])
    assert.equal((await api(feedPath, { cookie: classmate })).body.unread, classmateInbox.length)
    await api(readPath, { method: 'PATCH', cookie: student, body: { source: 'all' } })
    assert.equal((await api(feedPath, { cookie: classmate })).body.unread, classmateInbox.length)

    const assignmentDocument = (name, content) => {
      const form = new FormData()
      form.set('assessment', JSON.stringify({
        title: 'QA assignment', assessmentType: 'homework', assessmentDate: `${academicYear}-10-01`
      }))
      form.set('document', new Blob([content]), name)
      return form
    }
    const assessmentPath = `/teacher/assessments/${assessmentId}`
    await api(assessmentPath, { method: 'PATCH', cookie: teacher, body: assignmentDocument('fake.pdf', 'not a PDF'), status: 415 })
    const pdf = '%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n'
    await api(assessmentPath, { method: 'PATCH', cookie: teacher, body: assignmentDocument('тапсырма.pdf', pdf) })
    const attachmentItem = (await api(teacherDocumentsPath, { cookie: teacher })).body.items.find(({ source, id }) => source === 'assessment' && id === assessmentId)
    assert.equal(attachmentItem.file_name, 'тапсырма.pdf')
    assert.equal(attachmentItem.category, 'academic')
    assert.deepEqual((await api(teacherDocumentsPath, { cookie: colleague })).body.items, [])
    const download = (cookie) => fetch(`${appUrl}/api/assessments/${assessmentId}/document`, { headers: { Cookie: cookie } })
    const downloaded = await download(classmate)
    assert.equal(downloaded.status, 200)
    assert.match(downloaded.headers.get('content-disposition'), /^attachment;/)
    assert.equal(await downloaded.text(), pdf)
    assert.equal((await download(colleague)).status, 404)

    const transferGroupId = await createResource(admin, 'groups', { name: `QA transfer ${suffix}`, courseNumber: 1 })
    await api(`/admin/students/${studentId}`, {
      cookie: admin,
      method: 'PATCH',
      body: { fullName: 'QA Student', nationalId, groupId: transferGroupId }
    })
    assert.equal((await notifications(student)).body.items[0].kind, 'group_changed')
    assert.deepEqual((await notifications(classmate)).body.items, classmateInbox)
    assert.equal((await download(student)).status, 404)
    const transferredDocument = (await api(teacherDocumentsPath, { cookie: teacher })).body.items.find(({ source, id }) => source === 'library' && id === teacherDocument.id)
    assert.equal(transferredDocument.student_name, null)
    await api(teacherDocumentPath, { method: 'DELETE', cookie: teacher })
    await api(teacherDocumentPath, { cookie: teacher, status: 404 })
    assert.deepEqual((await api(studentExamsPath, { cookie: student })).body.items, [])
    assert.ok((await api(studentExamsPath, { cookie: classmate })).body.items.some(({ id }) => id === examResult.id))

    const createAssessment = (assessmentCategory, assessmentDate, status, assessmentSlot) =>
      api('/teacher/assessments', {
        method: 'POST', cookie: teacher, status,
        body: { assignmentId, assessmentCategory, assessmentDate, assessmentSlot }
      })
    await createAssessment('midterm', `${academicYear}-10-12`, 400, 1)
    await createAssessment('midterm', `${academicYear}-10-13`, 201, 1)
    await createAssessment('midterm', `${academicYear}-12-08`, 201, 2)
    await createAssessment('session', `${academicYear}-12-14`, 400)
    await createAssessment('session', `${academicYear}-12-15`, 201)

    await api('/auth/logout', { method: 'POST', cookie: student })
    await api('/auth/me', { cookie: student, status: 401 })

    const deleteAccount = (path, cookie, status = 200) =>
      api(`/admin/${path}?permanent=true`, { method: 'DELETE', cookie, status })
    await deleteAccount(`teachers/${colleagueId}`, colleague, 403)
    await deleteAccount(`teachers/${teacherId}`, admin, 409)
    await deleteAccount(`students/${classmateId}`, admin, 409)
    await api('/auth/me', { cookie: teacher })
    await api('/auth/me', { cookie: classmate })
    const linkedGrade = await pool.query(
      'SELECT score FROM public.grades WHERE student_id = $1 AND assessment_id = $2',
      [classmateId, assessmentId]
    )
    assert.equal(Number(linkedGrade.rows[0]?.score), 12)

    const removableUsername = `${usernameStem}@19`
    const removableNationalId = String(Number(nationalId) + 2)
    const removableId = await createResource(admin, 'students', {
      username: removableUsername, password, fullName: 'QA Removable Student',
      nationalId: removableNationalId, groupId
    })
    const removablePath = `/admin/students/${removableId}`
    const editedStudent = { fullName: 'QA Removable Student', nationalId: removableNationalId, groupId }
    await api(removablePath, {
      method: 'PATCH', cookie: admin, body: { ...editedStudent, studentNumber: 'CHANGED' }, status: 400
    })
    await api(removablePath, {
      method: 'PATCH', cookie: admin, body: { ...editedStudent, username: firstStudent.username }, status: 409
    })
    await api(removablePath, {
      method: 'PATCH', cookie: admin, body: { ...editedStudent, username: 'жасик@17' }, status: 400
    })
    await api(removablePath, {
      method: 'PATCH', cookie: admin, body: { ...editedStudent, password: 'abc12' }, status: 400
    })
    const newUsername = `${usernameStem}@gmail.com`
    await pool.query('UPDATE public.students SET national_id = NULL WHERE id = $1', [removableId])
    await api(removablePath, {
      method: 'PATCH', cookie: admin,
      body: { fullName: editedStudent.fullName, groupId, username: newUsername.toUpperCase(), password }
    })
    await api('/auth/login', {
      method: 'POST', body: { role: 'student', identifier: removableUsername, password }, status: 401
    })
    const { cookie: removable, user: removableUser } = await login('student', newUsername.toUpperCase(), password)
    assert.equal(removableUser.username, newUsername)
    assert.equal((await deleteAccount(`students/${removableId}`, admin)).body.deleted, true)
    assert.equal((await deleteAccount(`teachers/${colleagueId}`, admin)).body.deleted, true)
    await deleteAccount(`teachers/${colleagueId}`, admin, 404)
    await api('/auth/me', { cookie: removable, status: 401 })
    await api('/auth/me', { cookie: colleague, status: 401 })
    const removedUsers = await pool.query('SELECT id FROM public.users WHERE id = ANY($1::bigint[])', [
      [removableUser.id, colleagueUser.id]
    ])
    assert.equal(removedUsers.rowCount, 0)

    const groupPath = `/admin/groups/${groupId}`
    await api(groupPath, { method: 'DELETE', cookie: classmate, status: 403 })
    assert.equal((await api(groupPath, { method: 'DELETE', cookie: admin })).body.archived, true)
    assert.equal((await api(groupPath, { method: 'DELETE', cookie: admin })).body.archived, true)
    assert.ok(!(await api('/admin/groups', { cookie: admin })).body.items.some(({ id }) => String(id) === groupId))
    assert.ok((await api('/student/schedule', { cookie: classmate })).body.items.some((item) => item.room === 'QA 101'))
    assert.ok((await api('/student/grades', { cookie: classmate })).body.items.some((item) => Number(item.score) === 12))
    await api('/admin/assignments', {
      method: 'POST', cookie: admin, body: { teacherId, groupId, subjectId, semesterId }, status: 409
    })
    await api(`/admin/assignments/${assignmentId}`, {
      method: 'PATCH', cookie: admin, body: { teacherId, groupId, subjectId, semesterId }
    })
    await api(`/admin/students/${classmateId}`, {
      method: 'PATCH', cookie: admin,
      body: { fullName: 'QA Classmate', nationalId: String(Number(nationalId) + 1), groupId }
    })
    await api(`/admin/students/${studentId}`, {
      method: 'PATCH', cookie: admin,
      body: { fullName: 'QA Student', nationalId, groupId }, status: 409
    })
    const emptyGroupId = await createResource(admin, 'groups', { name: `QA empty ${suffix}`, courseNumber: 1 })
    assert.equal((await api(`/admin/groups/${emptyGroupId}`, { method: 'DELETE', cookie: admin })).body.archived, false)
    assert.equal((await pool.query('SELECT id FROM public.groups WHERE id = $1', [emptyGroupId])).rowCount, 0)

    await api(`/admin/students/${classmateId}/restore`, { method: 'POST', cookie: classmate, status: 403 })
    await api(`/admin/teachers/${teacherId}/restore`, { method: 'POST', cookie: classmate, status: 403 })
    const teacherPath = `/admin/teachers/${teacherId}`
    const updatedTeacher = { fullName: teacherName, department: 'QA Faculty' }
    await api(teacherPath, {
      method: 'PATCH', cookie: admin, body: { ...updatedTeacher, password: 'abc12' }, status: 400
    })
    await api(teacherPath, {
      method: 'PATCH', cookie: admin, body: { ...updatedTeacher, username: adminUsername }, status: 409
    })
    assert.equal((await api('/auth/me', { cookie: teacher })).body.user.username, `qa-teacher-${suffix}`)
    const renamedTeacher = `teacher.${suffix}@gmail.com`
    await api(teacherPath, { method: 'PATCH', cookie: admin, body: { ...updatedTeacher, username: renamedTeacher.toUpperCase(), password } })
    assert.ok((await api('/admin/teachers', { cookie: admin })).body.items.some((item) =>
      String(item.id) === teacherId && item.username === renamedTeacher))
    await api('/auth/me', { cookie: teacher, status: 401 })
    const classmateIdentifier = String(Number(nationalId) + 1)
    for (const [resource, id, role, identifier, oldCookie] of [
      ['students', classmateId, 'student', classmateIdentifier, classmate],
      ['teachers', teacherId, 'teacher', renamedTeacher.toUpperCase(), teacher]
    ]) {
      const path = `/admin/${resource}/${id}`
      await api(path, { method: 'DELETE', cookie: admin })
      await api('/auth/me', { cookie: oldCookie, status: 401 })
      if (role === 'student') {
        await api('/auth/login', { method: 'POST', body: { role, identifier, password }, status: 401 })
      }
      assert.equal((await api(`${path}/restore`, { method: 'POST', cookie: admin })).body.isActive, true)
      await api('/auth/me', { cookie: oldCookie, status: 401 })
      const restored = await login(role, identifier, password)
      assert.equal(restored.user.isActive, true)
    }
    await api(`/admin/teachers/${colleagueId}/restore`, { method: 'POST', cookie: admin, status: 404 })

    const archivedGroups = (await api('/admin/grade-audit/groups', { cookie: admin })).body.groups
    assert.ok(archivedGroups.some(({ id, name }) => id === groupId && name === `QA ${suffix}`))
    const afterRename = await filteredAudit({ search: `qa-teacher-${suffix}`, assessmentId, operation: 'UPDATE' })
    assert.ok(afterRename.events.some((event) => event.id === change.id))
    assert.ok(afterRename.events.every((event) => event.actor_username === `qa-teacher-${suffix}`))

    await pool.query(
      `INSERT INTO public.grade_audit_events
        (grade_id, student_id, assessment_id, group_id, group_name, operation, assessment_title, changed_at)
       SELECT 1, $1, $2, $3, $4, 'INSERT', 'QA bulk history',
              TIMESTAMPTZ '2026-09-30 19:00:00+00' + n * INTERVAL '1 minute'
       FROM generate_series(0, 54) n`,
      [studentId, assessmentId, groupId, `QA ${suffix}`]
    )
    const bulkFilters = { groupId, operation: 'INSERT', search: 'QA bulk history', from: '2026-10-01', to: '2026-10-01' }
    const firstPage = await filteredAudit(bulkFilters)
    assert.equal(firstPage.events.length, 50)
    assert.ok(firstPage.nextCursor)
    const secondPage = await filteredAudit({ ...bulkFilters, before: firstPage.nextCursor })
    assert.equal(secondPage.events.length, 5)
    assert.equal(secondPage.nextCursor, null)
    assert.equal(new Set([...firstPage.events, ...secondPage.events].map(({ id }) => id)).size, 55)
    assert.deepEqual((await filteredAudit({ ...bulkFilters, from: '2026-09-30', to: '2026-09-30' })).events, [])
  } finally {
    await pool.end()
  }
})
