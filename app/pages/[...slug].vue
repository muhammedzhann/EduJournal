<script setup lang="ts">
import {
  ArrowDownRight, ArrowUpRight, BookOpen, Check, ClipboardList, GraduationCap,
  Layers3, Menu, Plus, Search, Users, X
} from '@lucide/vue'
import type { Component } from 'vue'
import type { AuthUser } from '../../server/utils/auth'

type Row = Record<string, unknown>
type Field = {
  key: string
  label: string
  type?: 'text' | 'number' | 'password' | 'date' | 'time' | 'select'
  required?: boolean
  readonly?: boolean
  options?: Array<{ value: string; label: string }>
}

class ApiResponseError extends Error {
  readonly data: { message: string }

  constructor(readonly statusCode: number, message: string) {
    super(message)
    this.data = { message }
  }
}

function getErrorMessage(error: unknown, fallback: string) {
  if (!error || typeof error !== 'object' || !('data' in error)) return fallback
  const data = error.data
  if (!data || typeof data !== 'object') return fallback
  if ('message' in data && typeof data.message === 'string') return data.message
  if ('statusMessage' in data && typeof data.statusMessage === 'string') return data.statusMessage
  return fallback
}

async function apiFetch<T>(url: string, options: { method?: string; body?: unknown } = {}): Promise<T> {
  const response = await fetch(url, {
    method: options.method ?? 'GET',
    credentials: 'same-origin',
    headers: options.body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: options.body === undefined ? undefined : JSON.stringify(options.body)
  })
  const payload: unknown = await response.json()
  if (!response.ok) {
    const message = payload && typeof payload === 'object' && 'message' in payload && typeof payload.message === 'string'
      ? payload.message
      : payload && typeof payload === 'object' && 'statusMessage' in payload && typeof payload.statusMessage === 'string'
        ? payload.statusMessage
        : 'Сұранысты орындау мүмкін болмады.'
    throw new ApiResponseError(response.status, message)
  }
  return payload as T
}

const route = useRoute()
const { user, ready, refresh } = useSession()
const { message: toastMessage, show: showToast } = useToast()
const { locale, t, formatDate: formatLocalizedDate, formatMonthYear } = useLocale()
const loading = ref(true)
const saving = ref(false)
const mobileMenuOpen = ref(false)
const sidebarOpen = ref(true)
const errorMessage = ref('')
const search = ref('')
const data = ref<Row>({})
const formOpen = ref(false)
const editingId = ref<string | null>(null)
const studentSemesterId = ref('')
const activeSubject = ref<Row | null>(null)
const expandedTeacherGroups = ref<Record<string, boolean>>({})
const form = reactive<Record<string, string>>({})

const role = computed(() => String(route.params.slug?.[0] ?? ''))
const page = computed(() => String(route.params.slug?.[1] ?? 'dashboard'))
const studentSubjects = computed(() => rows('subjects').filter((subject) =>
  !studentSemesterId.value || String(subject.semester_id) === studentSemesterId.value))
const studentScheduleItems = computed(() => rows().filter((item) =>
  !studentSemesterId.value || String(item.semester_id) === studentSemesterId.value))
const studentScheduleDays = computed(() => Array.from({ length: 7 }, (_, index) => ({
  day: index + 1,
  items: studentScheduleItems.value.filter((item) => Number(item.day_of_week) === index + 1)
})).filter((entry) => entry.items.length))
const activeSubjectGrades = computed(() => {
  if (!activeSubject.value) return []
  return rows('grades').filter((grade) =>
    String(grade.group_subject_id) === String(activeSubject.value?.group_subject_id))
})
const activeSubjectAssignments = computed(() => {
  const assignments = new Map<string, { id: string; teacherName: string; months: Map<string, Row[]> }>()
  for (const grade of activeSubjectGrades.value) {
    const assignmentId = String(grade.teacher_assignment_id ?? grade.teacher_name)
    let assignment = assignments.get(assignmentId)
    if (!assignment) {
      assignment = { id: assignmentId, teacherName: text(grade.teacher_name), months: new Map() }
      assignments.set(assignmentId, assignment)
    }
    const date = String(grade.assessment_date)
    const monthKey = date.slice(0, 7)
    const monthGrades = assignment.months.get(monthKey) ?? []
    monthGrades.push(grade)
    assignment.months.set(monthKey, monthGrades)
  }
  return [...assignments.values()].map((assignment) => ({
    ...assignment,
    months: [...assignment.months.entries()]
      .sort(([first], [second]) => first.localeCompare(second))
      .map(([key, grades]) => ({ key, label: monthLabel(key), grades: grades.sort((a, b) => String(a.assessment_date).localeCompare(String(b.assessment_date))) }))
  }))
})
const ownPath = computed(() => `/${user.value?.role ?? 'student'}/dashboard`)
const pageTitle = computed(() => {
  const titles: Record<string, string> = {
    dashboard: 'Басты бет', grades: 'Бағаларым', profile: 'Менің профилім',
    schedule: 'Сабақ кестесі',
    groups: 'Топтарым', gradebook: 'Баға журналы', assessments: 'Тапсырмалар',
    students: 'Студенттер', teachers: 'Оқытушылар', subjects: 'Пәндер',
    assignments: 'Бекітулер', semesters: 'Семестрлер'
  }
  return t(titles[page.value] ?? 'EduJournal')
})
const roleLabel = computed(() => t(user.value?.role === 'admin' ? 'Клиенттерді қолдау қызметі'
  : user.value?.role === 'teacher' ? 'Оқытушы кеңістігі' : 'Студент кеңістігі'))
const formattedDate = computed(() => {
  return formatLocalizedDate(new Date())
})
const pageMessage = computed(() => t(({
  dashboard: 'Оқу үдерісіне қысқаша шолу',
  grades: 'Пәндер бойынша оқу жетістігіңіз',
  schedule: role.value === 'admin'
    ? 'Топ, пән, күн, уақыт және аудитория бойынша кестені басқару'
    : 'Тобыңыздың апталық сабақ кестесі',
  profile: 'Жеке оқу ақпараты',
  groups: 'Сізге бекітілген оқу топтары',
  gradebook: 'Студенттер үлгерімін басқару',
  assessments: 'Оқу тапсырмаларын жоспарлау',
  students: 'Студенттер мен аккаунттар тізімі',
  teachers: 'Оқытушылар мен аккаунттар тізімі',
  groupsAdmin: 'Оқу топтарының анықтамалығы',
  semesters: 'Оқу жылдары мен семестрлер',
  subjects: 'Пәндер анықтамалығы',
  assignments: 'Оқытушы, топ және пән байланыстары'
}[page.value === 'groups' && role.value === 'admin' ? 'groupsAdmin' : page.value] ?? 'Оқу үдерісін басқару')))

const sectionResource = computed(() => {
  if (role.value !== 'admin') return ''
  return ({
    students: 'students', teachers: 'teachers', groups: 'groups',
    subjects: 'subjects', assignments: 'assignments', semesters: 'semesters',
    schedule: 'schedule'
  } as Record<string, string>)[page.value] ?? ''
})

const resourceNames: Record<string, string> = {
  students: 'Студент', teachers: 'Оқытушы', groups: 'Топ',
  subjects: 'Пән', assignments: 'Бекітулер', semesters: 'Семестр', schedule: 'Сабақ кестесі'
}
const navItems = computed<Array<{ label: string; path: string }>>(() => {
  const links: Record<string, Array<{ label: string; path: string }>> = {
    student: [
      { label: 'Басты бет', path: '/student/dashboard' },
      { label: 'Сабақ кестесі', path: '/student/schedule' },
      { label: 'Бағаларым', path: '/student/grades' },
      { label: 'Профиль', path: '/student/profile' }
    ],
    teacher: [
      { label: 'Басты бет', path: '/teacher/dashboard' },
      { label: 'Топтарым', path: '/teacher/groups' },
      { label: 'Баға журналы', path: '/teacher/gradebook' },
      { label: 'Тапсырмалар', path: '/teacher/assessments' }
    ],
    admin: [
      { label: 'Басты бет', path: '/admin/dashboard' },
      { label: 'Студенттер', path: '/admin/students' },
      { label: 'Оқытушылар', path: '/admin/teachers' },
      { label: 'Топтар', path: '/admin/groups' },
      { label: 'Пәндер', path: '/admin/subjects' },
      { label: 'Бекітулер', path: '/admin/assignments' },
      { label: 'Сабақ кестесі', path: '/admin/schedule' },
      { label: 'Семестрлер', path: '/admin/semesters' }
    ]
  }
  return (links[user.value?.role ?? 'student'] ?? []).map((item) => ({ ...item, label: t(item.label) }))
})

const fields = computed<Field[]>(() => {
  const groupOptions = rows('groups').map((item) => ({ value: String(item.id), label: String(item.name) }))
  const teacherOptions = rows('teachers').map((item) => ({ value: String(item.id), label: String(item.full_name) }))
  const subjectOptions = rows('subjects').map((item) => ({ value: String(item.id), label: `${item.name} (${item.code})` }))
  const semesterOptions = rows('semesters').map((item) => ({
    value: String(item.id),
    label: `${item.academic_year} · ${item.term}-${t('семестр')} · ${String(item.start_date).slice(0, 10)} – ${String(item.end_date).slice(0, 10)}`
  }))
  if (sectionResource.value === 'students') return [
    ...(!editingId.value ? [{ key: 'username', label: t('Логин'), type: 'text' as const }] : []),
    ...(!editingId.value ? [{ key: 'password', label: t('Бастапқы құпиясөз'), type: 'password' as const }] : []),
    ...(editingId.value ? [{ key: 'password', label: t('Жаңа құпиясөз (бос қалдырсаңыз өзгермейді)'), type: 'password' as const, required: false }] : []),
    { key: 'fullName', label: t('Аты-жөні'), type: 'text' },
    ...(editingId.value ? [{ key: 'studentNumber', label: t('Студент нөмірі'), type: 'text' as const, readonly: true }] : []),
    { key: 'nationalId', label: t('Демо ЖСН (12 цифр)'), type: 'text' },
    { key: 'groupId', label: t('Тобы'), type: 'select', options: groupOptions }
  ]
  if (sectionResource.value === 'teachers') return [
    { key: 'username', label: t('Логин'), type: 'text' },
    ...(!editingId.value ? [{ key: 'password', label: t('Бастапқы құпиясөз'), type: 'password' as const }] : []),
    ...(editingId.value ? [{ key: 'password', label: t('Жаңа құпиясөз (бос қалдырсаңыз өзгермейді)'), type: 'password' as const, required: false }] : []),
    { key: 'fullName', label: t('Аты-жөні'), type: 'text' },
    { key: 'department', label: t('Кафедра'), type: 'text' }
  ]
  if (sectionResource.value === 'groups') return [
    { key: 'name', label: t('Топ атауы'), type: 'text' },
    { key: 'courseNumber', label: t('Курс'), type: 'number' }
  ]
  if (sectionResource.value === 'subjects') return [
    { key: 'name', label: t('Пән атауы'), type: 'text' },
    { key: 'code', label: t('Пән коды'), type: 'text' }
  ]
  if (sectionResource.value === 'semesters') return [
    { key: 'academicYear', label: t('Оқу жылы (мысалы, 2026-2027)'), type: 'text' },
    { key: 'term', label: t('Семестр (1 немесе 2)'), type: 'number' },
    { key: 'startDate', label: t('Басталу күні'), type: 'date' },
    { key: 'endDate', label: t('Аяқталу күні'), type: 'date' }
  ]
  if (sectionResource.value === 'assignments') return [
    { key: 'teacherId', label: t('Оқытушы'), type: 'select', options: teacherOptions },
    { key: 'groupId', label: t('Топ'), type: 'select', options: groupOptions },
    { key: 'subjectId', label: t('Пән'), type: 'select', options: subjectOptions },
    { key: 'semesterId', label: t('Семестр'), type: 'select', options: semesterOptions }
  ]
  if (sectionResource.value === 'schedule') return [
    {
      key: 'assignmentId',
      label: t('Топ · пән · оқытушы · семестр'),
      type: 'select',
      options: rows('assignments').map((item) => ({
        value: String(item.id),
        label: `${item.group_name} · ${item.subject_name} · ${item.teacher_name} · ${item.term}-семестр · ${String(item.start_date).slice(0, 10)} – ${String(item.end_date).slice(0, 10)}`
      }))
    },
    {
      key: 'dayOfWeek',
      label: t('Апта күні'),
      type: 'select',
      options: ['Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі', 'Жексенбі']
        .map((label, index) => ({ value: String(index + 1), label: t(label) }))
    },
    { key: 'startTime', label: t('Басталу уақыты'), type: 'time' },
    { key: 'endTime', label: t('Аяқталу уақыты'), type: 'time' },
    { key: 'room', label: t('Аудитория'), type: 'text' }
  ]
  return []
})

const columns = computed(() => {
  const specs: Record<string, Array<{ key: string; label: string }>> = {
    students: [
      { key: 'full_name', label: 'Студент' }, { key: 'student_number', label: 'Студент нөмірі' },
      { key: 'national_id', label: 'Демо ЖСН' }, { key: 'group_name', label: 'Тобы' },
      { key: 'username', label: 'Логин' }, { key: 'is_active', label: 'Күйі' }
    ],
    teachers: [
      { key: 'full_name', label: 'Оқытушы' }, { key: 'department', label: 'Кафедра' },
      { key: 'username', label: 'Логин' }, { key: 'is_active', label: 'Күйі' }
    ],
    groups: [
      { key: 'name', label: 'Топ атауы' }, { key: 'course_number', label: 'Курс' },
      { key: 'student_count', label: 'Студенттер' }
    ],
    subjects: [{ key: 'name', label: 'Пән атауы' }, { key: 'code', label: 'Пән коды' }],
    semesters: [
      { key: 'academic_year', label: 'Оқу жылы' },
      { key: 'term', label: 'Семестр' },
      { key: 'start_date', label: 'Басталуы' },
      { key: 'end_date', label: 'Аяқталуы' }
    ],
    assignments: [
      { key: 'group_name', label: 'Топ' }, { key: 'subject_name', label: 'Пән' },
      { key: 'teacher_name', label: 'Оқытушы' }, { key: 'academic_year', label: 'Оқу жылы' },
      { key: 'term', label: 'Семестр' }, { key: 'start_date', label: 'Басталуы' },
      { key: 'end_date', label: 'Аяқталуы' }
    ],
    schedule: [
      { key: 'group_name', label: 'Топ' }, { key: 'subject_name', label: 'Пән' },
      { key: 'teacher_name', label: 'Оқытушы' }, { key: 'term', label: 'Семестр' },
      { key: 'start_date', label: 'Басталуы' }, { key: 'end_date', label: 'Аяқталуы' },
      { key: 'day_of_week', label: 'Күн' }, { key: 'start_time', label: 'Уақыты' },
      { key: 'end_time', label: 'Аяқталуы' }, { key: 'room', label: 'Аудитория' }
    ]
  }
  return (specs[sectionResource.value] ?? []).map((column) => ({ ...column, label: t(column.label) }))
})

const filteredRows = computed(() => {
  const needle = search.value.trim().toLocaleLowerCase(locale.value)
  if (!needle) return rows()
  return rows().filter((row) => Object.values(row).some((value) => String(value ?? '').toLocaleLowerCase(locale.value).includes(needle)))
})

const dashboardMetrics = computed(() => {
  const info = (data.value.stats ?? data.value.overview ?? {}) as Row
  if (role.value === 'admin') return [
    { label: t('Студенттер'), value: metricValue(info.students), detail: t('Тіркелген студент саны'), icon: GraduationCap, tone: 'blue' as const },
    { label: t('Оқытушылар'), value: metricValue(info.teachers), detail: t('Белсенді оқытушылар'), icon: Users, tone: 'violet' as const },
    { label: t('Пәндер'), value: metricValue(info.subjects), detail: t('Оқу жоспарындағы пәндер'), icon: BookOpen, tone: 'green' as const },
    { label: t('Орташа балл'), value: metricValue(info.average_score, '—'), detail: t('Салмақталған пән бағалары'), icon: ClipboardList, tone: 'orange' as const }
  ]
  if (role.value === 'teacher') return [
    { label: t('Топтарым'), value: metricValue(info.group_count), detail: t('Сізге бекітілген топ'), icon: Users, tone: 'blue' as const },
    { label: t('Пәндер'), value: metricValue(info.subject_count), detail: t('Оқытатын пәндер'), icon: BookOpen, tone: 'violet' as const },
    { label: t('Тапсырмалар'), value: metricValue(info.assessment_count), detail: t('Жоспарланған тапсырма'), icon: Layers3, tone: 'green' as const },
    { label: t('Орташа балл'), value: metricValue(info.average_score, '—'), detail: t('Салмақталған пән бағалары'), icon: ClipboardList, tone: 'orange' as const }
  ]
  const student = data.value.profile as Row | undefined
  return [
    { label: t('Орташа балл'), value: metricValue(student?.average_score, '—'), detail: t('Семестрдің салмақталған бағасы'), icon: ClipboardList, tone: 'blue' as const },
    { label: t('Пәндер'), value: metricValue(student?.subject_count), detail: t('Осы семестрдегі пәндер'), icon: BookOpen, tone: 'violet' as const },
    { label: t('Тапсырмалар'), value: metricValue(student?.assessment_count), detail: t('Тобыңыздағы тапсырмалар'), icon: Layers3, tone: 'green' as const },
    { label: t('Курс'), value: metricValue(student?.course_number, '—'), detail: String(student?.group_name ?? t('Оқу тобы')), icon: GraduationCap, tone: 'orange' as const }
  ]
})

function metricValue(value: unknown, fallback: string | number = 0): string | number {
  return typeof value === 'string' || typeof value === 'number' ? value : fallback
}

function rows(key = 'items'): Row[] {
  const value = data.value[key]
  return Array.isArray(value) ? value as Row[] : []
}

function text(value: unknown) {
  return value === null || value === undefined || value === '' ? '—' : String(value)
}

function displayCell(row: Row, key: string) {
  if (key === 'is_active') return t(row.is_active ? 'Белсенді' : 'Бұғатталған')
  if (key === 'term') return `${row.term}- ${t('семестр')}`
  if (key === 'day_of_week') return dayOfWeekLabel(row.day_of_week)
  if (key === 'start_date' || key === 'end_date') return String(row[key]).slice(0, 10)
  return text(row[key])
}

function dayOfWeekLabel(value: unknown) {
  return t(['Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі', 'Жексенбі'][Number(value) - 1] ?? '—')
}

function monthLabel(value: string) {
  const [yearValue, monthValue] = value.split('-').map(Number)
  const year = yearValue ?? 0
  const month = monthValue ?? 1
  return formatMonthYear(new Date(Date.UTC(year, month - 1, 1))).replace(/\s+\d{4}$/, '')
}

function blockClipboardAction(event: Event) {
  if (user.value?.role === 'student' || user.value?.role === 'teacher') {
    event.preventDefault()
  }
}

function toggleNavigationMenu() {
  if (window.matchMedia('(min-width: 1024px)').matches) {
    sidebarOpen.value = !sidebarOpen.value
  } else {
    mobileMenuOpen.value = !mobileMenuOpen.value
  }
}

function averageGrades(grades: Row[]) {
  const scores = grades.filter((grade) => grade.score !== null && grade.score !== undefined)
  const total = scores.reduce((sum, grade) => sum + Number(grade.score) * (grade.is_absent ? 2 : 1), 0)
  const count = scores.reduce((sum, grade) => sum + (grade.is_absent ? 2 : 1), 0)
  return count ? (total / count).toFixed(2) : '—'
}

function subjectGradeSummary(subject: Row) {
  const grades = rows('grades').filter((grade) =>
    String(grade.subject_id) === String(subject.id)
    && String(grade.semester_id) === String(subject.semester_id))
  const midpoint = (Date.parse(`${String(subject.start_date)}T00:00:00Z`)
    + Date.parse(`${String(subject.end_date)}T00:00:00Z`)) / 2
  const dailyFirst = grades.filter((grade) =>
    grade.assessment_category === 'daily'
    && Date.parse(`${String(grade.assessment_date)}T00:00:00Z`) <= midpoint)
  const dailySecond = grades.filter((grade) =>
    grade.assessment_category === 'daily'
    && Date.parse(`${String(grade.assessment_date)}T00:00:00Z`) > midpoint)
  const midterm1 = grades.filter((grade) => grade.assessment_category === 'midterm' && Number(grade.assessment_slot) === 1)
  const midterm2 = grades.filter((grade) => grade.assessment_category === 'midterm' && Number(grade.assessment_slot) === 2)
  const session = grades.find((grade) => grade.assessment_category === 'session' && grade.score !== null)
  return [
    { label: t('Орта.ағым. 1'), value: averageGrades(dailyFirst) },
    { label: t('Орта.ағым. 2'), value: averageGrades(dailySecond) },
    { label: t('АБ 1'), value: averageGrades(midterm1) },
    { label: t('АБ 2'), value: averageGrades(midterm2) },
    { label: t('Рейтинг'), value: text(subject.average_score) },
    { label: t('Емт.'), value: session ? (session.is_absent ? 'НБ · 0' : text(session.score)) : t('Жіберілмеген') }
  ]
}

function toggleTeacherGroup(groupId: unknown) {
  const key = String(groupId)
  expandedTeacherGroups.value[key] = !expandedTeacherGroups.value[key]
}

function teacherGroupTerms(group: Row) {
  const subjects = Array.isArray(group.subjects) ? group.subjects as Row[] : []
  return [...new Set(subjects.map((subject) => String(subject.term)).filter((term) => term && term !== 'undefined'))]
    .sort()
}

function ownPagePath(currentUser: AuthUser) {
  return `/${currentUser.role}/${currentUser.role === 'student' ? 'dashboard' : 'dashboard'}`
}

async function loadPage() {
  loading.value = true
  errorMessage.value = ''
  search.value = ''
  try {
    if (!user.value) {
      const currentUser = await refresh()
      if (!currentUser) return await navigateTo('/login')
    }
    if (role.value !== user.value?.role) return await navigateTo(ownPagePath(user.value!))

    if (role.value === 'admin') {
      if (page.value === 'dashboard') {
        data.value = { stats: await $fetch('/api/admin/stats') }
      } else if (sectionResource.value) {
        const [result, groups, teachers, subjects, semesters, assignments] = await Promise.all([
          apiFetch<{ items: Row[] }>(`/api/admin/${sectionResource.value}`),
          apiFetch<{ items: Row[] }>('/api/admin/groups'),
          apiFetch<{ items: Row[] }>('/api/admin/teachers'),
          apiFetch<{ items: Row[] }>('/api/admin/subjects'),
          apiFetch<{ items: Row[] }>('/api/admin/semesters'),
          sectionResource.value === 'schedule'
            ? apiFetch<{ items: Row[] }>('/api/admin/assignments')
            : Promise.resolve({ items: [] as Row[] })
        ])
        data.value = {
          ...result, groups: groups.items, teachers: teachers.items,
          subjects: subjects.items, semesters: semesters.items,
          assignments: assignments.items
        }
      }
    } else if (role.value === 'student') {
      if (page.value === 'dashboard') {
        const [dashboard, grades] = await Promise.all([
          apiFetch<Row>('/api/student/dashboard'),
          apiFetch<Row>('/api/student/grades')
        ])
        data.value = { ...dashboard, grades: grades.items, averageScore: grades.averageScore }
        const semesters = rows('semesters')
        if (!studentSemesterId.value && semesters[0]) studentSemesterId.value = String(semesters[0].id)
      }
      else if (page.value === 'grades') {
        data.value = await apiFetch<Row>('/api/student/grades')
      }
      else if (page.value === 'schedule') {
        data.value = await apiFetch<Row>('/api/student/schedule')
        const semesters = rows('semesters')
        if (!studentSemesterId.value && semesters[0]) studentSemesterId.value = String(semesters[0].id)
      }
      else if (page.value === 'profile') data.value = { profile: await apiFetch<Row>('/api/student/profile') }
    } else if (role.value === 'teacher') {
      if (page.value === 'dashboard') {
        const [overview, groupResult] = await Promise.all([
          apiFetch<Row>('/api/teacher/dashboard'),
          apiFetch<{ items: Row[] }>('/api/teacher/groups')
        ])
        data.value = { overview, items: groupResult.items }
      } else if (page.value === 'groups') {
        data.value = await apiFetch<Row>('/api/teacher/groups')
      } else if (page.value === 'assessments') {
        data.value = await apiFetch<Row>('/api/teacher/assessments')
      } else if (page.value === 'gradebook') {
        data.value = {}
      }
    }
  } catch (error) {
    errorMessage.value = getErrorMessage(error, 'Серверге қосылу мүмкін болмады. .env пен PostgreSQL байланысын тексеріңіз.')
  } finally {
    loading.value = false
  }
}

watch(() => route.path, () => {
  if (user.value) void loadPage()
}, { flush: 'post' })

onMounted(async () => {
  const currentUser = await refresh()
  if (!currentUser) {
    await navigateTo('/login')
    return
  }
  await loadPage()
})

function openCreate() {
  editingId.value = null
  Object.keys(form).forEach((key) => delete form[key])
  if (sectionResource.value === 'groups') form.courseNumber = '1'
  if (sectionResource.value === 'schedule') {
    form.dayOfWeek = '1'
    form.startTime = '08:30'
    form.endTime = '09:30'
  }
  formOpen.value = true
}

function openSubjectGrades(subject: Row) {
  activeSubject.value = subject
}

function openEdit(row: Row) {
  editingId.value = String(row.id)
  Object.keys(form).forEach((key) => delete form[key])
  if (sectionResource.value === 'students') {
    Object.assign(form, {
      fullName: text(row.full_name),
      studentNumber: text(row.student_number),
      nationalId: text(row.national_id),
      groupId: String(row.group_id)
    })
  } else if (sectionResource.value === 'teachers') {
    Object.assign(form, { fullName: text(row.full_name), department: text(row.department) })
  } else if (sectionResource.value === 'groups') {
    Object.assign(form, { name: text(row.name), courseNumber: String(row.course_number) })
  } else if (sectionResource.value === 'subjects') {
    Object.assign(form, { name: text(row.name), code: text(row.code) })
  } else if (sectionResource.value === 'semesters') {
    Object.assign(form, {
      academicYear: text(row.academic_year),
      term: String(row.term),
      startDate: String(row.start_date).slice(0, 10),
      endDate: String(row.end_date).slice(0, 10)
    })
  } else if (sectionResource.value === 'assignments') {
    Object.assign(form, {
      teacherId: String(row.teacher_id),
      groupId: String(row.group_id),
      subjectId: String(row.subject_id),
      semesterId: String(row.semester_id)
    })
  } else if (sectionResource.value === 'schedule') {
    Object.assign(form, {
      assignmentId: String(row.assignment_id),
      dayOfWeek: String(row.day_of_week),
      startTime: text(row.start_time),
      endTime: text(row.end_time),
      room: text(row.room)
    })
  }
  formOpen.value = true
}

async function saveAdmin() {
  if (!sectionResource.value) return
  saving.value = true
  try {
    const body: Record<string, string | number> = {}
    for (const field of fields.value) {
      if (field.readonly) continue
      const value = form[field.key]
      if (value) body[field.key] = field.type === 'number' || field.type === 'select' ? Number(value) : value
    }
    const endpoint: string = `/api/admin/${sectionResource.value}${editingId.value ? `/${editingId.value}` : ''}`
    const method: 'PATCH' | 'POST' = editingId.value ? 'PATCH' : 'POST'
    await apiFetch(endpoint, {
      method,
      body
    })
    formOpen.value = false
    showToast(t(editingId.value ? 'Өзгерістер сақталды.' : 'Жаңа жазба қосылды.'))
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Сақтау мүмкін болмады. Мәліметтерді тексеріңіз.')))
  } finally {
    saving.value = false
  }
}

async function deactivate(row: Row) {
  if (!confirm(`${text(row.full_name)} ${t('аккаунтын бұғаттайсыз ба?')}`)) return
  try {
    await apiFetch(`/api/admin/${sectionResource.value}/${row.id}`, { method: 'DELETE' })
    showToast(t('Аккаунт бұғатталды. Деректері сақталды.'))
    await loadPage()
  } catch {
    showToast(t('Аккаунтты бұғаттау мүмкін болмады.'))
  }
}

async function deleteAssignment(row: Row) {
  if (!confirm(t('Бұл бекітуді өшіруге сенімдісіз бе?'))) return
  try {
    await apiFetch(`/api/admin/assignments/${row.id}`, { method: 'DELETE' })
    showToast(t('Бекіту өшірілді.'))
    await loadPage()
  } catch {
    showToast(t('Бекітуді өшіру мүмкін болмады.'))
  }
}

async function deleteScheduleEntry(row: Row) {
  if (!confirm(t('Осы сабақ кестесін өшіресіз бе?'))) return
  try {
    await apiFetch(`/api/admin/schedule/${row.id}`, { method: 'DELETE' })
    showToast(t('Сабақ кестесі өшірілді.'))
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Сабақ кестесін өшіру мүмкін болмады.')))
  }
}

async function deleteCatalogEntry(row: Row) {
  const label = sectionResource.value === 'groups' ? t('топты') : t('пәнді')
  if (!confirm(`${text(row.name)} ${label} ${t('өшіруге сенімдісіз бе? Байланысқан оқу деректері сақталады және өшіруге кедергі келтіруі мүмкін.')}`)) return
  try {
    await apiFetch(`/api/admin/${sectionResource.value}/${row.id}`, { method: 'DELETE' })
    showToast(t('Жазба өшірілді.'))
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Бұл жазбаға басқа деректер байланысқан.')))
  }
}

async function saveAssessment() {
  saving.value = true
  try {
    const body = {
      assignmentId: Number(form.assignmentId),
      title: form.title,
      assessmentType: form.assessmentType,
      assessmentDate: form.assessmentDate
    }
    const endpoint: string = `/api/teacher/assessments${editingId.value ? `/${editingId.value}` : ''}`
    const method: 'PATCH' | 'POST' = editingId.value ? 'PATCH' : 'POST'
    await apiFetch(endpoint, {
      method,
      body
    })
    formOpen.value = false
    showToast(t(editingId.value ? 'Тапсырма жаңартылды.' : 'Тапсырма қосылды.'))
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Тапсырма сақталмады.')))
  } finally {
    saving.value = false
  }
}

function openAssessmentEdit(row: Row) {
  editingId.value = String(row.id)
  Object.assign(form, {
    assignmentId: String(row.assignment_id),
    title: formatAssessmentTitle(row.title),
    assessmentType: text(row.assessment_type),
    assessmentDate: String(row.assessment_date).slice(0, 10)
  })
  formOpen.value = true
}

async function removeAssessment(row: Row) {
  if (!confirm(t('Осы бағалау бағанындағы студенттердің бағаларын тазартасыз ба? Күн мен бағалау журналда қалады.'))) return
  try {
    const result = await apiFetch<{ clearedGrades: number }>(`/api/teacher/assessments/${row.id}`, { method: 'DELETE' })
    showToast(`${result.clearedGrades} ${t('баға тазартылды. Бағалау журналда сақталды.')}`)
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Бағаларды тазарту мүмкін болмады.')))
  }
}

function formatAssessmentTitle(title: unknown) {
  return text(title).replace(/^\d+-сабақ\s*·\s*/, '')
}

function assessmentCategoryLabel(category: unknown, slot: unknown) {
  if (category === 'midterm') return `${t('Рубежка')} ${text(slot)}`
  if (category === 'session') return t('Сессия')
  return t('Күнделікті')
}

const profile = computed(() => (data.value.profile ?? {}) as Row)
const gradeList = computed(() => rows())
const studentAverage = computed(() => {
  const value = data.value.averageScore
  return value === null || value === undefined ? '—' : `${value}`
})
</script>

<template>
  <div
    class="min-h-screen bg-[#f5f7fb] text-slate-800"
    :class="{ 'protected-page': user?.role === 'student' || user?.role === 'teacher' }"
    @copy="blockClipboardAction"
    @cut="blockClipboardAction"
    @paste="blockClipboardAction"
    @contextmenu="blockClipboardAction"
  >
    <div v-if="!ready || !user" class="grid min-h-screen place-items-center text-sm text-slate-500">Жүйеге қосылуда…</div>
    <div v-else class="min-h-screen lg:grid" :class="sidebarOpen ? 'lg:grid-cols-[244px_1fr]' : 'lg:grid-cols-1'">
      <AppSidebar v-if="sidebarOpen" class="!fixed inset-y-0 left-0 z-30 hidden w-[244px] lg:flex" :role="user.role" :current-path="route.path" />
      <div class="min-w-0" :class="{ 'lg:col-start-2': sidebarOpen }">
        <AppHeader :user="user" :title="pageTitle" :subtitle="roleLabel" @toggle-menu="toggleNavigationMenu" />
        <nav class="flex gap-2 overflow-x-auto border-b border-slate-200/80 bg-white px-4 py-2.5 lg:hidden">
          <button
            class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-600 hover:bg-slate-100"
            :title="t('Мәзірді ашу')"
            :aria-label="t('Мәзірді ашу')"
            @click="mobileMenuOpen = true"
          ><Menu :size="19" /></button>
          <NuxtLink
            v-for="item in navItems"
            :key="item.path"
            :to="item.path"
            class="shrink-0 rounded-lg px-3 py-2 text-xs font-semibold"
            :class="route.path === item.path ? 'bg-blue-50 text-blue-700' : 'text-slate-500'"
            @click="mobileMenuOpen = false"
          >{{ item.label }}</NuxtLink>
        </nav>
        <div v-if="mobileMenuOpen" class="fixed inset-0 z-40 bg-slate-950/40 lg:hidden" @click="mobileMenuOpen = false">
          <AppSidebar
            class="h-full w-[260px] shadow-xl"
            :role="user.role"
            :current-path="route.path"
          />
        </div>
        <main class="mx-auto max-w-[1440px] px-4 py-6 md:px-8 md:py-8">
          <div class="mb-6 flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-slate-400">{{ formattedDate }}</p>
              <h2 class="mt-1 text-[23px] font-extrabold tracking-tight text-slate-900">
                {{ t('Сәлем,') }} {{ user.fullName }} <span class="inline-block origin-bottom animate-pulse">✦</span>
              </h2>
              <p class="mt-1 text-xs text-slate-500">{{ pageMessage }}</p>
            </div>
            <button
              v-if="sectionResource || page === 'assessments'"
              class="btn-primary"
              @click="page === 'assessments' ? (editingId = null, Object.keys(form).forEach((key) => delete form[key]), formOpen = true) : openCreate()"
            >
              <Plus :size="16" /> {{ t(page === 'assessments' ? 'Тапсырма қосу' : `${resourceNames[sectionResource]} қосу`) }}
            </button>
          </div>

          <div v-if="loading" class="surface grid min-h-64 place-items-center text-sm text-slate-400">
            <span class="flex items-center gap-3"><span class="h-5 w-5 animate-spin rounded-full border-2 border-blue-100 border-t-blue-600" />{{ t('Ақпарат жүктелуде…') }}</span>
          </div>
          <div v-else-if="errorMessage" class="surface grid min-h-56 place-items-center p-8 text-center">
            <div><p class="font-bold text-slate-800">{{ t('Ақпаратты жүктеу мүмкін болмады') }}</p><p class="mt-2 text-sm text-slate-500">{{ t(errorMessage) }}</p><button class="btn-secondary mt-4" @click="loadPage">{{ t('Қайталап көру') }}</button></div>
          </div>
          <template v-else>
            <template v-if="page === 'dashboard'">
              <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <MetricCard v-for="metric in dashboardMetrics" :key="metric.label" v-bind="metric" />
              </div>
              <div class="mt-6 grid gap-5 xl:grid-cols-[1.4fr_.8fr]">
                <section v-if="role === 'teacher'" class="surface overflow-hidden">
                  <div class="flex items-center justify-between px-5 py-4">
                    <div><h3 class="text-sm font-bold text-slate-900">{{ t('Топтарым') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ t('EduJournal деректері') }}</p></div>
                    <Layers3 :size="18" class="text-blue-500" />
                  </div>
                  <div class="table-wrap">
                    <table>
                      <thead><tr><th>{{ t('Топ / курс') }}</th><th>{{ t('Пән · семестр') }}</th><th>{{ t('Студент') }}</th></tr></thead>
                      <tbody>
                        <tr v-for="item in rows().slice(0, 5)" :key="String(item.id)">
                          <td class="font-semibold text-slate-700">{{ item.group_name }} · {{ item.course_number }} {{ t('курс') }}</td>
                          <td>
                            <ul v-if="Array.isArray(item.subjects) && item.subjects.length" class="space-y-1">
                              <li v-for="subject in (item.subjects as Row[])" :key="`${subject.id}:${subject.term}`">
                                {{ subject.name }} · {{ subject.term }}-{{ t('семестр') }}
                              </li>
                            </ul>
                            <span v-else class="text-slate-400">{{ t('Пән бекітілмеген') }}</span>
                          </td>
                          <td>{{ item.student_count ?? 0 }}</td>
                        </tr>
                        <tr v-if="!rows().length"><td colspan="3" class="py-10 text-center text-slate-400">{{ t('Сізге топтар бекітілмеген.') }}</td></tr>
                      </tbody>
                    </table>
                  </div>
                </section>
                <section v-else-if="role === 'admin'" class="surface p-5">
                  <div class="flex items-center justify-between">
                    <div><h3 class="text-sm font-bold text-slate-900">{{ t('Әкімші әрекеттері') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ t('Негізгі бөлімдерге өтіңіз') }}</p></div>
                    <Layers3 :size="18" class="text-blue-500" />
                  </div>
                  <div class="mt-4 grid grid-cols-2 gap-2">
                    <NuxtLink v-for="item in navItems.filter((link) => link.path !== '/admin/dashboard').slice(0, 4)" :key="item.path" :to="item.path" class="rounded-xl border border-slate-100 p-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">{{ item.label }} <ArrowUpRight :size="13" class="ml-1 inline text-blue-600" /></NuxtLink>
                  </div>
                </section>
                <section v-else class="surface px-5 pb-5">
                  <div class="flex items-center justify-between py-4"><div><h3 class="text-sm font-bold text-slate-900">{{ t('Менің пәндерім') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ rows('subjects').length }} {{ t('пән бекітілген') }}</p></div><BookOpen :size="18" class="text-blue-500" /></div>
                    <div class="flex items-center gap-4 rounded-2xl bg-gradient-to-r from-blue-50 to-indigo-50 p-5">
                      <div class="grid h-12 w-12 place-items-center rounded-2xl bg-white text-blue-600 shadow-sm"><GraduationCap :size="23" /></div>
                      <div><p class="text-sm font-bold text-slate-800">{{ text(profile.full_name || user.fullName) }}</p><p class="mt-1 text-xs text-slate-500">{{ text(profile.group_name) }} · {{ text(profile.student_number) }}</p></div>
                    </div>
                    <div v-if="rows('subjects').length" class="mt-4 space-y-2">
                      <div v-for="subject in rows('subjects').slice(0, 4)" :key="String(subject.id)" class="flex items-center justify-between rounded-xl border border-slate-100 px-3 py-2.5">
                        <div><p class="text-xs font-semibold text-slate-700">{{ subject.name }}</p><p class="mt-1 text-[10px] text-slate-400">{{ subject.code }} · {{ t(subject.teacher_name ? String(subject.teacher_name) : 'Оқытушы бекітілмеген') }}</p></div>
                        <span class="status-pill">{{ subject.term }}-{{ t('семестр') }}</span>
                      </div>
                    </div>
                    <p v-else class="mt-4 rounded-xl bg-slate-50 p-4 text-xs text-slate-400">{{ t('Бұл топқа пән әзірге бекітілмеген.') }}</p>
                    <NuxtLink to="/student/grades" class="mt-4 flex items-center justify-between rounded-xl border border-slate-100 p-4 text-xs font-semibold text-slate-600 hover:bg-slate-50">
                      {{ t('Бағаларымды қарау') }} <ArrowUpRight :size="15" class="text-blue-600" />
                    </NuxtLink>
                </section>
                <section class="surface p-5">
                  <div class="flex items-center justify-between"><div><h3 class="text-sm font-bold text-slate-900">{{ t('Оқу белсенділігі') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ t('Ағымдағы семестр') }}</p></div><div class="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><ArrowUpRight :size="17" /></div></div>
                  <div class="mt-7 flex items-end gap-2">
                    <span class="text-4xl font-extrabold tracking-tight text-slate-900">{{ role === 'admin' ? text((data.stats as Row | undefined)?.active_accounts ?? 0) : role === 'teacher' ? text((data.overview as Row | undefined)?.graded_count ?? 0) : text(profile.assessment_count ?? 0) }}</span>
                    <span class="pb-1 text-xs text-slate-400">{{ t(role === 'admin' ? 'белсенді аккаунт' : role === 'teacher' ? 'баға қойылды' : 'тапсырма') }}</span>
                  </div>
                  <div class="mt-5 h-2 overflow-hidden rounded-full bg-slate-100"><div class="h-full w-[68%] rounded-full bg-gradient-to-r from-blue-500 to-indigo-500" /></div>
                  <p class="mt-3 text-[11px] text-slate-400">{{ role === 'admin' ? `${text((data.stats as Row | undefined)?.groups ?? 0)} ${t('оқу тобы жүйеде бар')}` : role === 'teacher' ? t('Бағалар PostgreSQL базасына сақталады') : `${text(profile.group_name)} ${t('тобындағы үлгерім')}` }}</p>
                </section>
              </div>
              <section v-if="role === 'student'" class="mt-6">
                <div class="mb-4 flex flex-wrap items-end justify-between gap-3">
                  <div><h3 class="text-lg font-extrabold text-slate-900">{{ t('Менің пәндерім') }}</h3><p class="mt-1 text-xs text-slate-500">{{ t('Пәнді басып, күндер бойынша бағаларды ашыңыз') }}</p></div>
                  <label class="text-xs font-semibold text-slate-600">{{ t('Оқу жылы және семестр') }}
                    <select v-model="studentSemesterId" class="input-field mt-1.5 min-w-56">
                      <option v-for="semester in rows('semesters')" :key="String(semester.id)" :value="String(semester.id)">{{ semester.academic_year }} · {{ semester.term }}-{{ t('семестр') }} · {{ String(semester.start_date).slice(0, 10) }} – {{ String(semester.end_date).slice(0, 10) }}</option>
                    </select>
                  </label>
                </div>
                <div v-if="studentSubjects.length" class="grid gap-4 sm:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4">
                  <button
                    v-for="subject in studentSubjects"
                    :key="String(subject.group_subject_id)"
                    class="surface h-full overflow-hidden text-left transition hover:-translate-y-0.5 hover:border-blue-200 hover:shadow-lg"
                    @click="openSubjectGrades(subject)"
                  >
                    <div class="flex min-h-[130px] items-center justify-center bg-gradient-to-br from-blue-700 to-indigo-700 px-6 py-5 text-center text-white">
                      <div class="min-w-0">
                        <h4 class="line-clamp-2 text-xl font-semibold leading-7">{{ subject.name }}</h4>
                        <p class="mt-1.5 truncate text-xs text-blue-100">{{ subject.code }} · {{ subject.academic_year }} · {{ subject.term }}-{{ t('семестр') }} · {{ String(subject.start_date).slice(0, 10) }} – {{ String(subject.end_date).slice(0, 10) }}</p>
                      </div>
                    </div>
                    <p class="truncate px-5 pt-3 text-center text-sm text-slate-600">{{ subject.teacher_name }}</p>
                    <div class="flex h-[180px] items-center justify-center" aria-hidden="true">
                      <span class="grid h-[132px] w-[132px] place-items-center rounded-full border-[10px] border-blue-100 bg-white text-2xl font-semibold text-slate-700">{{ subject.average_score ?? '—' }}</span>
                    </div>
                    <div class="grid grid-cols-3 pb-2">
                      <div
                        v-for="(metric, index) in subjectGradeSummary(subject)"
                        :key="metric.label"
                        class="flex min-h-[96px] min-w-0 flex-col justify-center border-slate-100 px-2 py-2.5 text-center"
                        :class="[index % 3 !== 2 ? 'border-r' : '', index > 2 ? 'border-t' : '']"
                      >
                        <p class="truncate text-2xl font-medium text-slate-700" :class="metric.label === 'Рейтинг' ? 'text-emerald-600' : ''">{{ metric.value }}</p>
                        <p class="mt-1.5 truncate text-sm text-slate-500">{{ metric.label }}</p>
                      </div>
                    </div>
                  </button>
                </div>
                <div v-else class="surface grid min-h-36 place-items-center text-sm text-slate-400">{{ t('Таңдалған семестрге пән бекітілмеген.') }}</div>
              </section>
            </template>

            <template v-else-if="sectionResource">
              <section class="surface overflow-hidden">
                <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 md:px-5">
                  <div><h3 class="text-sm font-bold text-slate-900">{{ pageTitle }} {{ t('тізімі') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ filteredRows.length }} {{ t('жазба') }}</p></div>
                  <label class="flex h-10 w-full items-center gap-2 rounded-xl border border-slate-200 px-3 sm:w-64">
                    <Search :size="15" class="text-slate-400" />
                    <input v-model="search" class="w-full bg-transparent text-xs outline-none placeholder:text-slate-400" :placeholder="t('Іздеу…')">
                    <button v-if="search" :aria-label="t('Іздеуді тазалау')" @click="search = ''"><X :size="13" class="text-slate-400" /></button>
                  </label>
                </div>
                <div v-if="filteredRows.length" class="table-wrap">
                  <table>
                    <thead><tr><th v-for="column in columns" :key="column.key">{{ column.label }}</th><th class="text-right">{{ t('Әрекет') }}</th></tr></thead>
                    <tbody>
                      <tr v-for="row in filteredRows" :key="String(row.id)">
                        <td v-for="column in columns" :key="column.key">
                          <span v-if="column.key === 'is_active'" class="status-pill" :class="row.is_active ? '' : '!bg-red-50 !text-red-600'">{{ displayCell(row, column.key) }}</span>
                          <span v-else :class="column.key === 'full_name' || column.key === 'name' ? 'font-semibold text-slate-800' : ''">{{ displayCell(row, column.key) }}</span>
                        </td>
                        <td class="text-right">
                          <button class="btn-secondary !min-h-8 !px-2.5 !text-[11px]" @click="openEdit(row)">{{ t('Өңдеу') }}</button>
                          <button v-if="['students', 'teachers'].includes(sectionResource) && row.is_active" class="ml-1 rounded-lg px-2 py-2 text-[11px] font-semibold text-red-500 hover:bg-red-50" @click="deactivate(row)">{{ t('Бұғаттау') }}</button>
                          <button v-else-if="sectionResource === 'assignments'" class="ml-1 rounded-lg px-2 py-2 text-[11px] font-semibold text-red-500 hover:bg-red-50" @click="deleteAssignment(row)">{{ t('Өшіру') }}</button>
                          <button v-else-if="sectionResource === 'schedule'" class="ml-1 rounded-lg px-2 py-2 text-[11px] font-semibold text-red-500 hover:bg-red-50" @click="deleteScheduleEntry(row)">{{ t('Өшіру') }}</button>
                          <button v-else-if="['groups', 'subjects'].includes(sectionResource)" class="ml-1 rounded-lg px-2 py-2 text-[11px] font-semibold text-red-500 hover:bg-red-50" @click="deleteCatalogEntry(row)">{{ t('Өшіру') }}</button>
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div v-else class="grid min-h-52 place-items-center px-6 text-center">
                  <div><div class="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-50 text-slate-400"><Search :size="18" /></div><p class="mt-3 text-sm font-bold text-slate-700">{{ t(search ? 'Сәйкес жазба табылмады' : 'Әзірге жазба жоқ') }}</p><p class="mt-1 text-xs text-slate-400">{{ t('Жаңа жазба қосу үшін жоғарыдағы батырманы басыңыз.') }}</p></div>
                </div>
              </section>
            </template>

            <template v-else-if="page === 'schedule' && role === 'student'">
              <section class="surface mb-5 flex flex-wrap items-center justify-between gap-4 p-5">
                <div>
                  <h3 class="text-sm font-bold text-slate-900">{{ t('Апталық сабақ кестесі') }}</h3>
                  <p class="mt-1 text-xs text-slate-500">{{ t('Тобыңызға бекітілген пәндер, уақыт және аудитория') }}</p>
                </div>
                <label class="text-xs font-semibold text-slate-600">{{ t('Семестр') }}
                  <select v-model="studentSemesterId" class="input-field mt-1.5 min-w-56">
                    <option v-for="semester in rows('semesters')" :key="String(semester.id)" :value="String(semester.id)">
                      {{ semester.academic_year }} · {{ semester.term }}-{{ t('семестр') }} · {{ String(semester.start_date).slice(0, 10) }} – {{ String(semester.end_date).slice(0, 10) }}
                    </option>
                  </select>
                </label>
              </section>
              <div v-if="studentScheduleDays.length" class="grid gap-4 lg:grid-cols-2">
                <section v-for="entry in studentScheduleDays" :key="entry.day" class="surface overflow-hidden">
                  <div class="border-b border-slate-100 px-5 py-4">
                    <h3 class="text-sm font-bold text-slate-900">{{ dayOfWeekLabel(entry.day) }}</h3>
                  </div>
                  <div class="divide-y divide-slate-100">
                    <article v-for="lesson in entry.items" :key="String(lesson.id)" class="flex flex-wrap items-center justify-between gap-3 px-5 py-4">
                      <div class="min-w-0">
                        <p class="text-sm font-bold text-slate-800">{{ lesson.subject_name }}</p>
                        <p class="mt-1 text-xs text-slate-500">{{ lesson.teacher_name }} · {{ lesson.group_name }}</p>
                      </div>
                      <div class="shrink-0 text-right">
                        <p class="text-sm font-bold text-blue-700">{{ lesson.start_time }}–{{ lesson.end_time }}</p>
                        <p class="mt-1 text-xs text-slate-500">{{ t('Ауд.') }} {{ lesson.room }}</p>
                      </div>
                    </article>
                  </div>
                </section>
              </div>
              <section v-else class="surface grid min-h-52 place-items-center p-8 text-center">
                <div>
                  <p class="font-bold text-slate-800">{{ t('Бұл семестрге сабақ кестесі әлі енгізілмеген') }}</p>
                  <p class="mt-2 text-sm text-slate-500">{{ t('Әкімші сабақ күнін, уақытын және аудиториясын енгізген соң осында көрінеді.') }}</p>
                </div>
              </section>
            </template>

            <template v-else-if="page === 'grades'">
              <div class="mb-5 grid gap-4 sm:grid-cols-3">
                <MetricCard :label="t('Орташа балл')" :value="studentAverage" :detail="t('Семестрдің салмақталған бағасы')" :icon="ClipboardList" tone="blue" />
                <MetricCard :label="t('Тапсырмалар')" :value="gradeList.length" :detail="t('Тобыңызға тағайындалған')" :icon="BookOpen" tone="violet" />
                <MetricCard :label="t('Бағаланғаны')" :value="gradeList.filter((item) => item.score !== null).length" :detail="t('Бағасы қойылған тапсырма')" :icon="Check" tone="green" />
              </div>
              <section class="surface overflow-hidden">
                <div class="border-b border-slate-100 px-5 py-4"><h3 class="text-sm font-bold text-slate-900">{{ t('Пәндер бойынша бағалар') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ t('Бос бағалар есептелмейді; НБ екі нөл ретінде есептеледі.') }}</p></div>
                <div v-if="gradeList.length" class="table-wrap"><table><thead><tr><th>{{ t('Күні') }}</th><th>{{ t('Пән') }}</th><th>{{ t('Түрі') }}</th><th>{{ t('Оқытушы') }}</th><th>{{ t('Баға') }}</th></tr></thead><tbody>
                  <tr v-for="item in gradeList" :key="String(item.assessment_id)">
                    <td>{{ String(item.assessment_date).slice(0, 10) }}</td><td class="font-semibold text-slate-800">{{ text(item.subject_name) }}</td>
                    <td><span class="status-pill">{{ assessmentCategoryLabel(item.assessment_category, item.assessment_slot) }}</span></td>
                    <td>{{ text(item.teacher_name) }}</td>
                    <td><span v-if="item.is_absent" class="font-bold text-orange-600">НБ (0)</span><span v-else-if="item.score !== null" class="font-bold" :class="Number(item.score) >= 70 ? 'text-emerald-600' : 'text-orange-600'">{{ text(item.score) }} / 100</span><span v-else class="text-slate-400">{{ t('Бағаланбаған') }}</span></td>
                  </tr>
                </tbody></table></div>
                <div v-else class="grid min-h-44 place-items-center text-sm text-slate-400">{{ t('Әзірге бағалар жоқ.') }}</div>
              </section>
            </template>

            <template v-else-if="page === 'profile'">
              <section class="surface max-w-3xl p-6 md:p-8">
                <div class="flex flex-wrap items-center gap-4 border-b border-slate-100 pb-6">
                  <span class="grid h-16 w-16 place-items-center rounded-2xl bg-blue-50 text-xl font-extrabold text-blue-700">{{ user.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('') }}</span>
                  <div><h3 class="text-lg font-extrabold text-slate-900">{{ text(profile.full_name) }}</h3><p class="mt-1 text-xs text-slate-500">{{ t('Студент профилі') }} · {{ text(profile.group_name) }}</p></div>
                  <span class="status-pill ml-auto">{{ t('Белсенді') }}</span>
                </div>
                <dl class="grid gap-x-8 gap-y-5 pt-6 sm:grid-cols-2">
                  <div><dt class="text-[11px] font-bold uppercase tracking-wider text-slate-400">{{ t('Логин') }}</dt><dd class="mt-2 text-sm font-semibold text-slate-800">{{ text(profile.username) }}</dd></div>
                  <div><dt class="text-[11px] font-bold uppercase tracking-wider text-slate-400">{{ t('Демо ЖСН') }}</dt><dd class="mt-2 text-sm font-semibold text-slate-800">{{ text(profile.national_id) }}</dd></div>
                  <div><dt class="text-[11px] font-bold uppercase tracking-wider text-slate-400">{{ t('Студент нөмірі') }}</dt><dd class="mt-2 text-sm font-semibold text-slate-800">{{ text(profile.student_number) }}</dd></div>
                  <div><dt class="text-[11px] font-bold uppercase tracking-wider text-slate-400">{{ t('Оқу тобы') }}</dt><dd class="mt-2 text-sm font-semibold text-slate-800">{{ text(profile.group_name) }}</dd></div>
                  <div><dt class="text-[11px] font-bold uppercase tracking-wider text-slate-400">{{ t('Курс') }}</dt><dd class="mt-2 text-sm font-semibold text-slate-800">{{ text(profile.course_number) }} {{ t('курс') }}</dd></div>
                </dl>
              </section>
            </template>

            <template v-else-if="page === 'groups'">
              <section class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                <article v-for="item in rows()" :key="String(item.id)" class="surface p-5">
                  <div class="flex items-start justify-between"><span class="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-600"><Users :size="19" /></span><span class="status-pill">{{ Array.isArray(item.subjects) ? item.subjects.length : 0 }} {{ t('пән') }}</span></div>
                  <h3 class="mt-4 text-base font-extrabold text-slate-900">{{ item.group_name }} · {{ item.course_number }} {{ t('курс') }}</h3>
                  <p class="mt-1 text-xs font-medium text-slate-500">{{ teacherGroupTerms(item).map((term) => `${term}-${t('семестр')}`).join(' · ') || t('Семестр бекітілмеген') }}</p>
                  <div class="mt-4 border-t border-slate-100 pt-4">
                    <p class="text-[11px] font-bold uppercase tracking-wide text-slate-400">{{ t('Пәндер') }}</p>
                    <ul class="mt-2 space-y-2">
                      <li v-for="subject in (Array.isArray(item.subjects) ? item.subjects as Row[] : [])" :key="`${subject.id}:${subject.term}`" class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-semibold text-slate-700">{{ subject.name }}</span>
                      </li>
                      <li v-if="!Array.isArray(item.subjects) || !item.subjects.length" class="text-xs text-slate-400">{{ t('Пәндер бекітілмеген.') }}</li>
                    </ul>
                  </div>
                  <button
                    class="mt-4 flex w-full items-center justify-between border-t border-slate-100 pt-4 text-xs"
                    :aria-expanded="Boolean(expandedTeacherGroups[String(item.id)])"
                    @click="toggleTeacherGroup(item.id)"
                  >
                    <span class="text-slate-500">{{ t('Студенттер') }}</span>
                    <span class="font-bold text-blue-700">{{ item.student_count }} {{ t('студент') }} · {{ t(expandedTeacherGroups[String(item.id)] ? 'Жасыру' : 'Көру') }}</span>
                  </button>
                  <ul v-if="expandedTeacherGroups[String(item.id)]" class="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
                    <li v-for="student in (Array.isArray(item.students) ? item.students as Row[] : [])" :key="String(student.id)" class="flex items-center justify-between gap-2 text-xs">
                      <span class="font-medium text-slate-700">{{ student.full_name }}</span>
                    </li>
                    <li v-if="!Array.isArray(item.students) || !item.students.length" class="text-xs text-slate-400">{{ t('Бұл топта студент жоқ.') }}</li>
                  </ul>
                </article>
                <div v-if="!rows().length" class="surface col-span-full grid min-h-40 place-items-center text-sm text-slate-400">{{ t('Сізге топтар бекітілмеген.') }}</div>
              </section>
            </template>

            <template v-else-if="page === 'gradebook'">
              <TeacherCalendarGradebook />
            </template>

            <template v-else-if="page === 'assessments'">
              <section class="surface overflow-hidden">
                <div class="border-b border-slate-100 px-5 py-4"><h3 class="text-sm font-bold text-slate-900">{{ t('Тапсырмалар тізімі') }}</h3><p class="mt-1 text-[11px] text-slate-400">{{ rows().length }} {{ t('бағалау') }}</p></div>
                <div v-if="rows().length" class="table-wrap"><table><thead><tr><th>{{ t('Тапсырма') }}</th><th>{{ t('Топ / пән') }}</th><th>{{ t('Бағалау түрі') }}</th><th>{{ t('Күні') }}</th><th>{{ t('Әрекет') }}</th></tr></thead><tbody>
                  <tr v-for="item in rows()" :key="String(item.id)">
                    <td class="font-semibold text-slate-800">{{ formatAssessmentTitle(item.title) }}</td><td>{{ item.group_name }} · {{ item.subject_name }}</td>
                    <td><span class="status-pill">{{ assessmentCategoryLabel(item.assessment_category, item.assessment_slot) }}</span></td><td>{{ String(item.assessment_date).slice(0, 10) }}</td>
                    <td><button class="btn-secondary !min-h-8 !px-2.5 !text-[11px]" @click="openAssessmentEdit(item)">{{ t('Өңдеу') }}</button><button class="ml-2 text-xs font-semibold text-red-500" @click="removeAssessment(item)">{{ t('Бағаларды тазарту') }}</button></td>
                  </tr>
                </tbody></table></div>
                <div v-else class="grid min-h-48 place-items-center px-6 text-center text-sm text-slate-400">{{ t('Әзірге тапсырма жоқ. Жаңа тапсырма қосыңыз.') }}</div>
              </section>
            </template>
          </template>
        </main>
      </div>
    </div>

    <Transition name="fade">
      <div v-if="activeSubject" class="fixed inset-0 z-[70] grid place-items-center overflow-y-auto bg-slate-900/45 p-4 backdrop-blur-sm" @click.self="activeSubject = null">
        <section class="surface relative my-auto max-h-[85vh] w-full max-w-5xl overflow-hidden">
          <div class="relative border-b border-slate-100 px-12 py-5 text-center md:px-16 md:py-6">
            <div>
              <p class="text-[10px] font-bold uppercase tracking-wider text-blue-600">{{ activeSubject.code }} · {{ activeSubject.academic_year }} {{ t('Оқу жылы') }} · {{ activeSubject.term }}-{{ t('семестр') }} · {{ String(activeSubject.start_date).slice(0, 10) }} – {{ String(activeSubject.end_date).slice(0, 10) }}</p>
              <h3 class="mt-1 text-lg font-extrabold text-slate-900">{{ activeSubject.name }}</h3>
              <p class="mt-1 text-xs text-slate-500">{{ t('Орташа балл:') }} {{ activeSubject.average_score ?? '—' }} · {{ t('Топ рейтингі:') }} {{ activeSubject.rating ?? '—' }}</p>
            </div>
            <button class="absolute right-3 top-3 grid h-9 w-9 place-items-center rounded-lg border border-slate-200 bg-white text-slate-500 hover:bg-slate-50" :aria-label="t('Жабу')" @click="activeSubject = null"><X :size="17" /></button>
          </div>
          <div class="max-h-[65vh] space-y-5 overflow-auto p-4 md:p-5">
            <section v-for="assignment in activeSubjectAssignments" :key="assignment.id">
              <h4 class="mb-2 text-xs font-bold text-slate-800">{{ activeSubject.name }} ({{ assignment.teacherName }})</h4>
              <div v-for="month in assignment.months" :key="month.key" class="table-wrap mb-3">
                <table class="min-w-max">
                  <thead>
                    <tr class="bg-blue-100 text-slate-700"><th class="min-w-20">{{ t('Айы') }}</th><th :colspan="month.grades.length">{{ month.label }}</th></tr>
                    <tr class="bg-indigo-50 text-slate-700"><th>{{ t('Күн') }}</th><th v-for="grade in month.grades" :key="String(grade.assessment_id)">{{ String(grade.assessment_date).slice(8, 10) }}</th></tr>
                  </thead>
                  <tbody>
                    <tr class="bg-blue-50"><th>{{ t('Баға') }}</th><td v-for="grade in month.grades" :key="String(grade.assessment_id)" class="text-center font-semibold" :class="{ 'grade-score-cell': !grade.is_absent && grade.score !== null }">
                      <span v-if="grade.is_absent" class="text-orange-600">НБ (0)</span>
                      <span v-else-if="grade.score !== null" class="text-slate-700">{{ grade.score }}</span>
                      <span v-else class="text-slate-400">-</span>
                    </td></tr>
                  </tbody>
                </table>
              </div>
            </section>
            <div v-if="!activeSubjectAssignments.length" class="py-12 text-center text-sm text-slate-400">{{ t('Бұл пән бойынша бағалар әзірге жоқ.') }}</div>
          </div>
        </section>
      </div>
    </Transition>

    <Transition name="fade">
      <div v-if="formOpen" class="fixed inset-0 z-50 grid place-items-center overflow-y-auto bg-slate-900/40 p-4 backdrop-blur-[2px]" @click.self="formOpen = false">
        <section class="surface my-auto w-full max-w-xl p-5 md:p-6">
          <div class="mb-5 flex items-start justify-between">
            <div><h3 class="text-base font-extrabold text-slate-900">{{ page === 'assessments' ? t(editingId ? 'Тапсырманы өңдеу' : 'Тапсырма қосу') : `${t(resourceNames[sectionResource] ?? 'Жазба')} ${t(editingId ? 'дерегін өңдеу' : 'қосу')}` }}</h3><p class="mt-1 text-xs text-slate-400">{{ t('Мәліметтер тексеріліп, PostgreSQL-ге сақталады.') }}</p></div>
            <button class="grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-50" @click="formOpen = false"><X :size="17" /></button>
          </div>
          <form v-if="page === 'assessments'" class="space-y-4" @submit.prevent="saveAssessment">
            <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Топ / пән') }}</span><select v-model="form.assignmentId" class="input-field" required><option value="" disabled>{{ t('Таңдаңыз') }}</option><option v-for="item in rows('assignments')" :key="String(item.id)" :value="String(item.id)">{{ item.group_name }} · {{ item.subject_name }}</option></select></label>
            <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Тапсырма атауы') }}</span><input v-model="form.title" class="input-field" maxlength="160" required></label>
            <div class="grid gap-4 sm:grid-cols-2">
              <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Түрі') }}</span><select v-model="form.assessmentType" class="input-field" required><option value="quiz">{{ t('Тест') }}</option><option value="homework">{{ t('Практикалық жұмыс') }}</option><option value="exam">{{ t('Емтихан') }}</option><option value="project">{{ t('Жоба') }}</option><option value="participation">{{ t('Белсенділік') }}</option></select></label>
              <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Өткізу күні') }}</span><input v-model="form.assessmentDate" type="date" class="input-field" required></label>
            </div>
            <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn-secondary" @click="formOpen = false">{{ t('Болдырмау') }}</button><button class="btn-primary" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Сақтау') }}</button></div>
          </form>
          <form v-else class="space-y-4" @submit.prevent="saveAdmin">
            <label v-for="field in fields" :key="field.key" class="block">
              <span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ field.label }}</span>
              <select v-if="field.type === 'select'" v-model="form[field.key]" class="input-field" required>
                <option value="" disabled>{{ t('Таңдаңыз') }}</option><option v-for="option in field.options" :key="option.value" :value="option.value">{{ option.label }}</option>
              </select>
              <input
                v-else
                v-model="form[field.key]"
                :type="field.type ?? 'text'"
                :min="field.type === 'number' ? 1 : undefined"
                :max="field.type === 'number' ? field.key === 'term' ? 2 : 4 : undefined"
                :maxlength="field.key === 'nationalId' ? 12 : undefined"
                :pattern="field.key === 'nationalId' ? '[0-9]{12}' : undefined"
                :readonly="field.readonly"
                class="input-field"
                :class="{ 'cursor-not-allowed bg-slate-50 text-slate-500': field.readonly }"
                :required="field.required !== false"
              >
            </label>
            <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn-secondary" @click="formOpen = false">{{ t('Болдырмау') }}</button><button class="btn-primary" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Сақтау') }}</button></div>
          </form>
        </section>
      </div>
    </Transition>

    <Transition name="fade">
      <div v-if="toastMessage" class="fixed bottom-5 right-5 z-[60] flex max-w-sm items-center gap-2 rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">
        <Check :size="15" class="text-emerald-400" /> {{ toastMessage }}
      </div>
    </Transition>
  </div>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity .16s ease, transform .16s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translateY(6px); }
.protected-page { user-select: none; -webkit-user-select: none; }
.protected-page :deep(input), .protected-page :deep(textarea), .protected-page :deep(select) { user-select: text; -webkit-user-select: text; }
</style>
