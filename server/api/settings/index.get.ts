import { requireUser } from '../../utils/auth'
import { query } from '../../utils/db'

export default defineEventHandler(async (event) => {
  const user = await requireUser(event)
  const [profiles, periods] = await Promise.all([
    query<{
      contact_email: string | null
      phone: string | null
      department: string | null
      student_number: string | null
      group_name: string | null
      course_number: number | null
      national_id: string | null
    }>(
      `SELECT settings.contact_email, settings.phone, t.department, s.student_number,
              g.name AS group_name, g.course_number, s.national_id
       FROM public.users u
       LEFT JOIN public.account_settings settings ON settings.user_id = u.id
       LEFT JOIN public.teachers t ON t.user_id = u.id
       LEFT JOIN public.students s ON s.user_id = u.id
       LEFT JOIN public.groups g ON g.id = s.group_id
       WHERE u.id = $1`, [user.id]
    ),
    query<{
      academic_year: string
      term: number
      start_date: string
      end_date: string
      session_end_date: string | null
      in_session: boolean
    }>(
      `WITH today AS (SELECT (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty')::date AS day)
       SELECT sem.academic_year, sem.term, sem.start_date::text, sem.end_date::text,
              sem.session_end_date::text, today.day > sem.end_date AS in_session
       FROM public.semesters sem CROSS JOIN today
       WHERE today.day BETWEEN sem.start_date AND COALESCE(sem.session_end_date, sem.end_date)
       ORDER BY (sem.session_end_date IS NOT NULL) DESC, sem.start_date DESC, sem.id DESC
       LIMIT 1`
    )
  ])
  const profile = profiles.rows[0]
  return {
    contactEmail: profile?.contact_email ?? '',
    phone: profile?.phone ?? '',
    department: profile?.department ?? null,
    studentNumber: profile?.student_number ?? null,
    ...(user.role === 'student' ? {
      groupName: profile?.group_name ?? null,
      courseNumber: profile?.course_number ?? null,
      nationalId: profile?.national_id ?? null
    } : {}),
    academicPeriod: periods.rows[0] ?? null
  }
})
