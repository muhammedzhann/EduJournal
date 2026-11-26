<script setup lang="ts">
import { ArrowDown, ArrowUp, ArrowUpDown, CalendarDays, Clock3, Download, Ellipsis, Eye, LockKeyhole, LockKeyholeOpen, MapPin, Plus, Search, SquarePen, Trash2, X } from '@lucide/vue'
import { MIN_ACCOUNT_PASSWORD_LENGTH, STUDENT_USERNAME_FORMAT_MESSAGE, STUDENT_USERNAME_PATTERN } from '#shared/constants/account-credentials'
import { scheduleLessonTypeLabels, scheduleLessonTypes } from '#shared/constants/schedule'
import { academicCalendar } from '~/utils/academic-calendar'
import { localCalendarKey } from '~/utils/calendar-dates'
import { apiFetch, getErrorMessage, text, type DashboardRow as Row } from '~/utils/dashboard-api'
import { downloadCsv } from '~/utils/download-csv'

type AdminResource = 'students' | 'teachers' | 'groups' | 'subjects' | 'assignments' | 'schedule' | 'semesters'
const props = defineProps<{ resource: AdminResource; title: string }>()
const sectionResource = toRef(props, 'resource')
const pageTitle = toRef(props, 'title')
const { locale, t } = useLocale()
const { show: showToast } = useToast()
const saving = ref(false)
const accountMutationPending = ref(false)
const accountMutationError = ref('')
const catalogDeletePending = ref(false)
const managesAccounts = computed(() => sectionResource.value === 'students' || sectionResource.value === 'teachers')
const isSchedule = computed(() => sectionResource.value === 'schedule')
const iconActions = computed(() => ['schedule', 'assignments', 'semesters'].includes(sectionResource.value))
const search = ref('')
const accountStatus = ref<'all' | 'active' | 'blocked'>('all')
const inspectedAccount = ref<Row | null>(null)
const sortKey = ref('')
const sortDescending = ref(false)
const pageSize = 25
const page = ref(1)

const formOpen = ref(false)
const formError = ref('')
const editingId = ref<string | null>(null)
const originalUsername = ref('')
const originalNationalId = ref('')
const originalGroup = ref<{ value: string; label: string } | null>(null)
const form = reactive<Record<string, string>>({})
const studentLoginPattern = computed(() => props.resource === 'students' &&
  (!editingId.value || form.username !== originalUsername.value) ? STUDENT_USERNAME_PATTERN : undefined)
const semesterPreview = computed(() => props.resource === 'semesters' ? academicCalendar(form.academicYear ?? '', form.term ?? '') : null)
const { dirty, capture, mayLeave } = useUnsavedForm(form, formOpen, saving)

function closeForm() {
  if (mayLeave()) formOpen.value = false
}

const references: Partial<Record<AdminResource, AdminResource[]>> = {
  students: ['groups'],
  assignments: ['groups', 'teachers', 'subjects', 'semesters'],
  schedule: ['assignments', 'semesters']
}
const { rows, loading, errorMessage, loadPage } = useDashboardData(async () => {
  const resource = props.resource
  const dependencies = references[resource] ?? []
  const entries = await Promise.all([resource, ...dependencies].map(async (key) => {
    const { items } = await apiFetch<{ items: Row[] }>(`/api/admin/${key}`)
    return [key === resource ? 'items' : key, items] as const
  }))
  return Object.fromEntries(entries)
})

const scheduleYear = ref('')
const scheduleSemester = ref('')
const schedulePeriods = computed(() => isSchedule.value ? rows('semesters') : [])
const scheduleYears = computed(() => [...new Set(schedulePeriods.value.map((period) => String(period.academic_year)))].sort().reverse())
const scheduleSemesters = computed(() => schedulePeriods.value
  .filter((period) => !scheduleYear.value || period.academic_year === scheduleYear.value)
  .map((period) => ({
    value: String(period.id),
    label: `${period.term}-${t('семестр')} · ${scheduleYear.value ? period.start_date : period.academic_year}`
  })))
let schedulePeriodInitialized = false

watch(schedulePeriods, (periods) => {
  if (schedulePeriodInitialized || !periods.length) return
  schedulePeriodInitialized = true
  const today = localCalendarKey(new Date())
  const active = periods.find((period) => String(period.start_date) <= today &&
    today <= String(period.session_end_date ?? period.end_date)) ?? periods[0]
  if (!active) return
  scheduleYear.value = String(active.academic_year)
  scheduleSemester.value = String(active.id)
})
function changeScheduleYear(year: string) {
  scheduleYear.value = year
  scheduleSemester.value = ''
}

const scheduleRows = computed(() => rows().filter((row) =>
  (!scheduleYear.value || row.academic_year === scheduleYear.value) &&
  (!scheduleSemester.value || String(row.semester_id) === scheduleSemester.value)))
const scheduleStats = computed(() => ({
  lessons: scheduleRows.value.length,
  subjects: new Set(scheduleRows.value.map((row) => row.subject_id)).size,
  teachers: new Set(scheduleRows.value.map((row) => row.teacher_id)).size,
  rooms: new Set(scheduleRows.value.map((row) => String(row.room).trim().toLocaleLowerCase(locale.value))).size
}))

const collator = computed(() => new Intl.Collator(locale.value, { numeric: true, sensitivity: 'base' }))
const departments = computed(() => {
  const names = rows().map((row) => typeof row.department === 'string' ? row.department.trim() : '').filter(Boolean)
  return [...new Set(names)].sort((first, second) => collator.value.compare(first, second))
})
const departmentDistribution = computed(() => {
  if (props.resource !== 'teachers') return []
  const counts = new Map<string, { teachers: number; subjects: Set<string> }>()
  for (const name of departments.value) counts.set(name, { teachers: 0, subjects: new Set() })
  for (const row of rows()) {
    const department = typeof row.department === 'string' ? counts.get(row.department.trim()) : undefined
    if (!department) continue
    department.teachers++
    if (Array.isArray(row.subject_ids)) {
      for (const id of row.subject_ids) {
        if (typeof id === 'string') department.subjects.add(id)
      }
    }
  }
  return Array.from(counts, ([name, count]) => ({
    name, teacherCount: count.teachers, subjectCount: count.subjects.size
  }))
})
const defaultDepartment = computed(() => departments.value.length === 1 ? departments.value[0] ?? '' : '')
const customDepartment = ref(false)

function switchDepartmentEntry() {
  customDepartment.value = !customDepartment.value
  form.department = customDepartment.value ? '' : defaultDepartment.value
}

type Field = {
  key: string
  label: string
  type?: 'text' | 'number' | 'password' | 'date' | 'time' | 'select'
  required?: boolean
  readonly?: boolean
  options?: Array<{ value: string; label: string }>
}

const resourceNames: Record<AdminResource, string> = {
  students: 'Студент', teachers: 'Оқытушы', groups: 'Топ',
  subjects: 'Пән', assignments: 'Бекітулер', semesters: 'Семестр', schedule: 'Сабақ кестесі'
}

const fields = computed<Field[]>(() => {
  const groupOptions = rows('groups').map((item) => ({ value: String(item.id), label: String(item.name) }))
  if (originalGroup.value && !groupOptions.some((option) => option.value === originalGroup.value?.value)) {
    groupOptions.push(originalGroup.value)
  }
  const teacherOptions = rows('teachers').map((item) => ({ value: String(item.id), label: String(item.full_name) }))
  const subjectOptions = rows('subjects').map((item) => ({ value: String(item.id), label: `${item.name} (${item.code})` }))
  const semesterOptions = rows('semesters').map((item) => ({
    value: String(item.id),
    label: `${item.academic_year} · ${item.term}-${t('семестр')} · ${String(item.start_date).slice(0, 10)} – ${String(item.end_date).slice(0, 10)}`
  }))
  if (sectionResource.value === 'students') return [
    { key: 'username', label: t('Логин / Gmail'), type: 'text' },
    ...(!editingId.value ? [{ key: 'password', label: t('Бастапқы құпиясөз (кемінде 6 таңба)'), type: 'password' as const }] : []),
    ...(editingId.value ? [{ key: 'password', label: t('Жаңа құпиясөз (бос қалдырсаңыз өзгермейді, кемінде 6 таңба)'), type: 'password' as const, required: false }] : []),
    { key: 'fullName', label: t('Аты-жөні'), type: 'text' },
    ...(editingId.value ? [{ key: 'studentNumber', label: t('Студент нөмірі'), type: 'text' as const, readonly: true }] : []),
    { key: 'nationalId', label: t('Демо ЖСН (12 цифр)'), type: 'text', required: !editingId.value || !!originalNationalId.value },
    { key: 'groupId', label: t('Тобы'), type: 'select', options: groupOptions }
  ]
  if (sectionResource.value === 'teachers') return [
    { key: 'username', label: t('Логин / Gmail'), type: 'text' },
    ...(!editingId.value ? [{ key: 'password', label: t('Бастапқы құпиясөз (кемінде 6 таңба)'), type: 'password' as const }] : []),
    ...(editingId.value ? [{ key: 'password', label: t('Жаңа құпиясөз (бос қалдырсаңыз өзгермейді, кемінде 6 таңба)'), type: 'password' as const, required: false }] : []),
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
    { key: 'term', label: t('Семестр (1 немесе 2)'), type: 'number' }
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
    { key: 'room', label: t('Аудитория'), type: 'text' },
    {
      key: 'lessonType', label: t('Сабақ түрі'), type: 'select', required: false,
      options: scheduleLessonTypes.map((value) => ({ value, label: t(scheduleLessonTypeLabels[value]) }))
    }
  ]
  return []
})

const columns = computed(() => {
  const specs: Record<string, Array<{ key: string; label: string }>> = {
    students: [
      { key: 'full_name', label: 'Студент' }, { key: 'student_number', label: 'Студент нөмірі' },
      { key: 'group_name', label: 'Тобы' }, { key: 'is_active', label: 'Күйі' }
    ],
    teachers: [
      { key: 'full_name', label: 'Оқытушы' }, { key: 'department', label: 'Кафедра' },
      { key: 'is_active', label: 'Күйі' }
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
      { key: 'end_date', label: 'Сабақтың аяқталуы' },
      { key: 'session_end_date', label: 'Сессияның аяқталуы' }
    ],
    assignments: [
      { key: 'group_name', label: 'Топ' }, { key: 'subject_name', label: 'Пән' },
      { key: 'teacher_name', label: 'Оқытушы' }, { key: 'academic_year', label: 'Оқу жылы' },
      { key: 'term', label: 'Семестр' }, { key: 'start_date', label: 'Басталуы' },
      { key: 'end_date', label: 'Аяқталуы' }
    ],
    schedule: [
      { key: 'subject_name', label: 'Пән' }, { key: 'group_name', label: 'Топ' },
      { key: 'teacher_name', label: 'Оқытушы' }, { key: 'day_of_week', label: 'Күн және уақыт' },
      { key: 'room', label: 'Аудитория' }, { key: 'lesson_type', label: 'Сабақ түрі' }
    ]
  }
  return (specs[sectionResource.value] ?? []).map((column) => ({ ...column, label: t(column.label) }))
})

const filteredRows = computed(() => {
  const needle = search.value.trim().toLocaleLowerCase(locale.value)
  const searchKeys = columns.value.map(({ key }) => key)
  if (managesAccounts.value) searchKeys.push('username', 'national_id')
  if (isSchedule.value) searchKeys.push('subject_code', 'start_time', 'end_time')
  const result = (isSchedule.value ? scheduleRows.value : rows()).filter((row) =>
    (accountStatus.value === 'all' || (accountStatus.value === 'active') === Boolean(row.is_active)) &&
    (!needle || searchKeys.some((key) => displayCell(row, key).toLocaleLowerCase(locale.value).includes(needle))))
  if (!sortKey.value) return result
  const direction = sortDescending.value ? -1 : 1
  if (isSchedule.value && sortKey.value === 'day_of_week') {
    return result.sort((first, second) => direction *
      (Number(first.day_of_week) - Number(second.day_of_week) || text(first.start_time).localeCompare(text(second.start_time))))
  }
  return result.sort((first, second) => direction * collator.value.compare(
    displayCell(first, sortKey.value), displayCell(second, sortKey.value)
  ))
})
const pageCount = computed(() => Math.max(1, Math.ceil(filteredRows.value.length / pageSize)))
const visibleRows = computed(() => filteredRows.value.slice((page.value - 1) * pageSize, page.value * pageSize))

watch([search, accountStatus, scheduleYear, scheduleSemester], () => { page.value = 1 })
watch(pageCount, (count) => { page.value = Math.min(page.value, count) })

function sortBy(key: string) {
  sortDescending.value = key === sortKey.value && !sortDescending.value
  sortKey.value = key
  page.value = 1
}

function displayCell(row: Row, key: string) {
  if (key === 'is_active') return t(row.is_active ? 'Белсенді' : 'Бұғатталған')
  if (key === 'term') return `${row.term}- ${t('семестр')}`
  if (key === 'day_of_week') return dayOfWeekLabel(row.day_of_week)
  if (key === 'lesson_type') return row.lesson_type === 'lecture' || row.lesson_type === 'practical'
    ? t(scheduleLessonTypeLabels[row.lesson_type]) : t('Көрсетілмеген')
  if (key === 'start_date' || key === 'end_date') return String(row[key]).slice(0, 10)
  return text(row[key])
}

function accountInitials(row: Row) {
  return String(row.full_name ?? '').trim().split(/\s+/).slice(0, 2)
    .map((part) => [...part][0]).join('').toLocaleUpperCase(locale.value)
}

function dayOfWeekLabel(value: unknown) {
  return t(['Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі', 'Жексенбі'][Number(value) - 1] ?? '—')
}

function exportSchedule() {
  const headers = ['Оқу жылы', 'Семестр', 'Топ', 'Пән коды', 'Пән', 'Оқытушы', 'Күн',
    'Басталу уақыты', 'Аяқталу уақыты', 'Аудитория', 'Сабақ түрі'].map(t)
  downloadCsv('edujournal-timetable.csv', [headers, ...filteredRows.value.map((row) => [
    text(row.academic_year), text(row.term), text(row.group_name), text(row.subject_code), text(row.subject_name),
    text(row.teacher_name), dayOfWeekLabel(row.day_of_week), text(row.start_time), text(row.end_time), text(row.room),
    row.lesson_type ? displayCell(row, 'lesson_type') : ''
  ])])
}

function openCreate() {
  editingId.value = null
  originalUsername.value = ''
  originalGroup.value = null
  Object.keys(form).forEach((key) => delete form[key])
  customDepartment.value = false
  if (sectionResource.value === 'teachers') {
    form.department = defaultDepartment.value
  }
  if (sectionResource.value === 'groups') form.courseNumber = '1'
  if (sectionResource.value === 'schedule') {
    form.dayOfWeek = '1'
    form.startTime = '08:30'
    form.endTime = '09:30'
    form.lessonType = ''
  }
  formError.value = ''
  capture()
  formOpen.value = true
}

function openEdit(row: Row) {
  editingId.value = String(row.id)
  originalUsername.value = typeof row.username === 'string' ? row.username : ''
  originalNationalId.value = typeof row.national_id === 'string' ? row.national_id : ''
  originalGroup.value = row.group_id && row.group_name
    ? { value: String(row.group_id), label: text(row.group_name) }
    : null
  Object.keys(form).forEach((key) => delete form[key])
  customDepartment.value = false
  if (sectionResource.value === 'students') {
    Object.assign(form, {
      username: originalUsername.value,
      fullName: text(row.full_name),
      studentNumber: text(row.student_number),
      nationalId: originalNationalId.value,
      groupId: String(row.group_id)
    })
  } else if (sectionResource.value === 'teachers') {
    Object.assign(form, {
      username: originalUsername.value,
      fullName: text(row.full_name),
      department: typeof row.department === 'string' ? row.department.trim() : ''
    })
  } else if (sectionResource.value === 'groups') {
    Object.assign(form, { name: text(row.name), courseNumber: String(row.course_number) })
  } else if (sectionResource.value === 'subjects') {
    Object.assign(form, { name: text(row.name), code: text(row.code) })
  } else if (sectionResource.value === 'semesters') {
    Object.assign(form, {
      academicYear: text(row.academic_year),
      term: String(row.term)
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
      room: text(row.room),
      lessonType: typeof row.lesson_type === 'string' ? row.lesson_type : ''
    })
  }
  formError.value = ''
  capture()
  formOpen.value = true
}

async function saveAdmin() {
  if (saving.value) return
  formError.value = ''
  saving.value = true
  try {
    const body: Record<string, string | number | null> = {}
    for (const field of fields.value) {
      if (field.readonly) continue
      const value = form[field.key]
      if (field.key === 'username' && editingId.value && value === originalUsername.value) continue
      if (field.key === 'lessonType') {
        body.lessonType = value || null
        continue
      }
      if (value) body[field.key] = field.type === 'number' || field.type === 'select' ? Number(value) : value
    }
    const endpoint: string = `/api/admin/${sectionResource.value}${editingId.value ? `/${editingId.value}` : ''}`
    const method: 'PATCH' | 'POST' = editingId.value ? 'PATCH' : 'POST'
    await apiFetch(endpoint, {
      method,
      body
    })
    if (isSchedule.value) {
      const assignment = rows('assignments').find((item) => String(item.id) === form.assignmentId)
      if (assignment && scheduleYear.value) scheduleYear.value = String(assignment.academic_year)
      if (assignment && scheduleSemester.value) scheduleSemester.value = String(assignment.semester_id)
    }
    formOpen.value = false
    showToast(t(editingId.value ? 'Өзгерістер сақталды.' : 'Жаңа жазба қосылды.'))
    await loadPage()
  } catch (error) {
    formError.value = t(getErrorMessage(error, 'Сақтау мүмкін болмады. Мәліметтерді тексеріңіз.'))
  } finally {
    saving.value = false
  }
}

const accountActionMessages = {
  block: {
    prompt: 'аккаунтын бұғаттайсыз ба?',
    success: 'Аккаунт бұғатталды. Деректері сақталды.',
    error: 'Аккаунтты бұғаттау мүмкін болмады.'
  },
  restore: {
    prompt: 'Аккаунтты бұғаттан шығарасыз ба?',
    success: 'Аккаунт бұғаттан шығарылды.',
    error: 'Аккаунтты бұғаттан шығару мүмкін болмады.'
  },
  delete: {
    prompt: 'Аккаунтты біржола өшіресіз бе?',
    success: 'Аккаунт өшірілді.',
    error: 'Аккаунтты өшіру мүмкін болмады.'
  }
}

async function changeAccount(row: Row, action: keyof typeof accountActionMessages) {
  if (accountMutationPending.value) return
  const messages = accountActionMessages[action]
  if (!confirm(`${text(row.full_name)}\n${t(messages.prompt)}`)) return
  accountMutationPending.value = true
  accountMutationError.value = ''
  try {
    const endpoint = `/api/admin/${sectionResource.value}/${row.id}`
    if (action === 'restore') {
      await apiFetch(`${endpoint}/restore`, { method: 'POST' })
    } else {
      await apiFetch(action === 'delete' ? `${endpoint}?permanent=true` : endpoint, { method: 'DELETE' })
    }
    showToast(t(messages.success))
    await loadPage()
  } catch (error) {
    accountMutationError.value = t(getErrorMessage(error, messages.error))
  } finally {
    accountMutationPending.value = false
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
  if (catalogDeletePending.value) return
  const prompt = sectionResource.value === 'groups'
    ? t('Топты тізімнен өшіресіз бе? Байланысты оқу деректері мұрағатта сақталады.')
    : `${t('пәнді')} ${t('өшіруге сенімдісіз бе? Байланысқан оқу деректері сақталады және өшіруге кедергі келтіруі мүмкін.')}`
  if (!confirm(`${text(row.name)}\n${prompt}`)) return
  catalogDeletePending.value = true
  try {
    const result = await apiFetch<{ archived?: boolean }>(`/api/admin/${sectionResource.value}/${row.id}`, { method: 'DELETE' })
    showToast(t(result.archived ? 'Топ тізімнен алынып, мұрағатқа көшірілді.' : 'Жазба өшірілді.'))
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Бұл жазбаға басқа деректер байланысқан.')))
  } finally {
    catalogDeletePending.value = false
  }
}
</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <AdministrationScheduleOverview
      v-if="isSchedule"
      :year="scheduleYear"
      @update:year="changeScheduleYear"
      v-model:semester="scheduleSemester"
      :years="scheduleYears"
      :semesters="scheduleSemesters"
      :metrics="scheduleStats"
    />
    <section class="surface overflow-hidden" :class="{ 'record-directory': managesAccounts || isSchedule }" aria-labelledby="directory-title">
      <div class="card-heading" :class="{ 'account-directory-heading': managesAccounts }">
        <h2 id="directory-title" class="card-title flex items-center gap-2 text-slate-900">
          <CalendarDays v-if="isSchedule" :size="19" class="shrink-0 text-blue-600" aria-hidden="true" />
          {{ t(isSchedule ? 'Кесте жазбалары' : `${pageTitle} тізімі`) }}
        </h2>
        <div class="card-actions">
          <button v-if="isSchedule" type="button" class="btn-secondary" :disabled="!filteredRows.length" @click="exportSchedule">
            <Download :size="16" aria-hidden="true" /> {{ t('CSV жүктеу') }}
          </button>
          <button type="button" class="btn-primary" @click="openCreate">
            <Plus :size="16" class="shrink-0" aria-hidden="true" /> {{ t(isSchedule ? 'Жазба қосу' : `${resourceNames[sectionResource]} қосу`) }}
          </button>
        </div>
      </div>
      <div class="card-controls flex flex-wrap items-center justify-between gap-3 border-b border-slate-100">
        <p class="text-xs text-slate-500">{{ filteredRows.length }} {{ t('жазба') }}</p>
        <div class="flex w-full flex-wrap items-center gap-2 sm:w-auto" :class="{ 'directory-filters': managesAccounts }">
          <div class="directory-search flex h-10 min-w-0 flex-1 items-center gap-2 rounded-xl border border-slate-200 px-3 sm:w-64 sm:flex-none">
            <Search :size="16" class="shrink-0 text-slate-500" aria-hidden="true" />
            <input v-model="search" type="search" class="w-full min-w-0 bg-transparent text-sm" :aria-label="t('Іздеу…')" :placeholder="t(managesAccounts ? 'Аты-жөні немесе логин бойынша іздеу' : 'Іздеу…')">
            <button v-if="search" type="button" :aria-label="t('Іздеуді тазалау')" @click="search = ''"><X :size="14" class="text-slate-500" /></button>
          </div>
          <select v-if="managesAccounts" v-model="accountStatus" class="directory-status input-field !w-auto" :aria-label="t('Күйі')">
            <option value="all">{{ t('Барлық күйлер') }}</option>
            <option value="active">{{ t('Белсенді') }}</option>
            <option value="blocked">{{ t('Бұғатталған') }}</option>
          </select>
        </div>
      </div>
      <p v-if="accountMutationError" class="border-b border-slate-100 bg-red-50 px-5 py-3 text-sm text-red-700" role="alert">{{ accountMutationError }}</p>
      <div v-if="filteredRows.length" class="table-wrap">
        <table>
          <thead>
            <tr>
              <th v-for="column in columns" :key="column.key" scope="col" :aria-sort="sortKey === column.key ? sortDescending ? 'descending' : 'ascending' : undefined">
                <button type="button" class="inline-flex items-center gap-1.5" @click="sortBy(column.key)">
                  {{ column.label }}
                  <component :is="sortKey === column.key ? sortDescending ? ArrowDown : ArrowUp : ArrowUpDown" :size="12" aria-hidden="true" />
                </button>
              </th>
              <th scope="col" class="relative text-right">
                <Ellipsis v-if="iconActions" :size="18" class="ml-auto" aria-hidden="true" />
                <span :class="{ 'sr-only': iconActions }">{{ t('Әрекет') }}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in visibleRows" :key="String(row.id)">
              <td v-for="column in columns" :key="column.key">
                <div v-if="managesAccounts && column.key === 'full_name'" class="account-identity">
                  <span class="account-initials" aria-hidden="true">{{ accountInitials(row) }}</span>
                  <div class="min-w-0">
                    <span class="person-name block text-slate-900">{{ text(row.full_name) }}</span>
                    <span class="block break-all text-xs text-slate-500">{{ text(row.username) }}</span>
                  </div>
                </div>
                <span v-else-if="column.key === 'is_active'" class="status-pill account-badge" :class="{ 'account-badge-blocked': !row.is_active }">{{ displayCell(row, column.key) }}</span>
                <div v-else-if="isSchedule && column.key === 'subject_name'" class="min-w-32">
                  <div class="font-semibold text-slate-900">{{ text(row.subject_name) }}</div>
                  <div class="mt-0.5 text-xs text-slate-500">{{ text(row.subject_code) }}</div>
                </div>
                <div v-else-if="isSchedule && column.key === 'day_of_week'" class="flex min-w-24 flex-col gap-1">
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap font-medium"><CalendarDays :size="15" class="text-blue-600" aria-hidden="true" /> {{ dayOfWeekLabel(row.day_of_week) }}</span>
                  <span class="inline-flex items-center gap-1.5 whitespace-nowrap text-xs tabular-nums text-slate-500"><Clock3 :size="15" aria-hidden="true" /> {{ text(row.start_time) }} – {{ text(row.end_time) }}</span>
                </div>
                <span v-else-if="isSchedule && column.key === 'room'" class="inline-flex min-w-20 items-center gap-1.5">
                  <MapPin :size="15" class="shrink-0 text-slate-500" aria-hidden="true" /> {{ text(row.room) }}
                </span>
                <span v-else-if="isSchedule && column.key === 'lesson_type'" class="status-pill lesson-type" :data-lesson-type="row.lesson_type">{{ displayCell(row, column.key) }}</span>
                <span v-else :class="column.key === 'teacher_name' ? 'person-name' : column.key === 'name' ? 'font-semibold text-slate-800' : ''">{{ displayCell(row, column.key) }}</span>
              </td>
              <td class="text-right">
                <div v-if="managesAccounts" class="flex justify-end gap-1">
                  <button type="button" class="directory-action" :aria-label="t('Қарау')" :title="t('Қарау')" @click="inspectedAccount = row"><Eye :size="17" /></button>
                  <button type="button" class="directory-action" :aria-label="t('Өңдеу')" :title="t('Өңдеу')" @click="openEdit(row)"><SquarePen :size="16" /></button>
                  <button type="button" class="directory-action" :aria-label="t(row.is_active ? 'Бұғаттау' : 'Бұғаттан шығару')" :title="t(row.is_active ? 'Бұғаттау' : 'Бұғаттан шығару')" :disabled="accountMutationPending" @click="changeAccount(row, row.is_active ? 'block' : 'restore')"><component :is="row.is_active ? LockKeyhole : LockKeyholeOpen" :size="16" /></button>
                  <button type="button" class="directory-action directory-action-delete" :aria-label="t('Өшіру')" :title="t('Өшіру')" :disabled="accountMutationPending" @click="changeAccount(row, 'delete')"><Trash2 :size="16" /></button>
                </div>
                <div v-else-if="iconActions" class="flex justify-end gap-1">
                  <button type="button" class="directory-action" :aria-label="t('Өңдеу')" :title="t('Өңдеу')" @click="openEdit(row)">
                    <SquarePen :size="17" aria-hidden="true" />
                  </button>
                  <button v-if="sectionResource !== 'semesters'" type="button" class="directory-action directory-action-delete" :aria-label="t('Өшіру')" :title="t('Өшіру')" @click="sectionResource === 'assignments' ? deleteAssignment(row) : deleteScheduleEntry(row)">
                    <Trash2 :size="17" aria-hidden="true" />
                  </button>
                </div>
                <template v-else>
                  <button class="btn-secondary !min-h-8 !px-3" @click="openEdit(row)">{{ t('Өңдеу') }}</button>
                  <button v-if="['groups', 'subjects'].includes(sectionResource)" type="button" class="control-text ml-1 rounded-lg px-2 py-2 text-red-700 hover:bg-red-50" :disabled="catalogDeletePending" @click="deleteCatalogEntry(row)">{{ t('Өшіру') }}</button>
                </template>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="grid min-h-52 place-items-center px-6 text-center">
        <div><div class="mx-auto grid h-11 w-11 place-items-center rounded-2xl bg-slate-50 text-slate-400"><Search :size="18" /></div><p class="mt-3 text-sm font-bold text-slate-700">{{ t(search || accountStatus !== 'all' || (isSchedule && rows().length) ? 'Сәйкес жазба табылмады' : 'Әзірге жазба жоқ') }}</p><p v-if="!rows().length" class="mt-1 text-xs text-slate-400">{{ t('Жаңа жазба қосу үшін жоғарыдағы батырманы басыңыз.') }}</p></div>
      </div>
      <nav v-if="pageCount > 1" :aria-label="t('Кесте беттері')" class="flex items-center justify-end gap-3 border-t border-slate-100 p-4 text-sm">
        <button type="button" class="btn-secondary" :disabled="page === 1" :aria-label="t('Алдыңғы бет')" @click="page--">←</button>
        <span role="status">{{ page }} / {{ pageCount }}</span>
        <button type="button" class="btn-secondary" :disabled="page === pageCount" :aria-label="t('Келесі бет')" @click="page++">→</button>
      </nav>
    </section>
    <AdministrationDepartmentDistribution v-if="sectionResource === 'teachers'" :departments="departmentDistribution" />
  </DashboardsDashboardDataState>
  <UiDashboardDialog v-model="inspectedAccount" :title="text(inspectedAccount?.full_name)">
    <dl v-if="inspectedAccount" class="grid grid-cols-1 gap-4 sm:grid-cols-2">
      <div class="min-w-0"><dt class="text-xs text-slate-500">{{ t('Логин / Gmail') }}</dt><dd class="mt-1 break-all text-sm font-semibold">{{ text(inspectedAccount.username) }}</dd></div>
      <div><dt class="text-xs text-slate-500">{{ t('Күйі') }}</dt><dd class="mt-1 text-sm font-semibold">{{ displayCell(inspectedAccount, 'is_active') }}</dd></div>
      <template v-if="sectionResource === 'students'">
        <div><dt class="text-xs text-slate-500">{{ t('Студент нөмірі') }}</dt><dd class="mt-1 text-sm font-semibold">{{ text(inspectedAccount.student_number) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('Тобы') }}</dt><dd class="mt-1 text-sm font-semibold">{{ text(inspectedAccount.group_name) }}</dd></div>
        <div><dt class="text-xs text-slate-500">{{ t('Демо ЖСН') }}</dt><dd class="mt-1 text-sm font-semibold">{{ text(inspectedAccount.national_id) }}</dd></div>
      </template>
      <div v-else><dt class="text-xs text-slate-500">{{ t('Кафедра') }}</dt><dd class="mt-1 text-sm font-semibold">{{ text(inspectedAccount.department) }}</dd></div>
    </dl>
  </UiDashboardDialog>
  <UiDashboardDialog :model-value="formOpen" @update:model-value="closeForm" :title="`${t(resourceNames[sectionResource])} ${t(editingId ? 'дерегін өңдеу' : 'қосу')}`">
    <form class="space-y-4" @submit.prevent="saveAdmin">
      <div v-for="field in fields" :key="field.key">
        <label class="block">
          <span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ field.label }}</span>
          <select v-if="field.key === 'department' && departments.length && !customDepartment" v-model="form.department" class="input-field" required>
            <option value="" disabled>{{ t('Таңдаңыз') }}</option>
            <option v-for="department in departments" :key="department" :value="department">{{ department }}</option>
          </select>
          <select v-else-if="field.type === 'select'" v-model="form[field.key]" class="input-field" :required="field.required !== false">
            <option value="" :disabled="field.required !== false">{{ t(field.required === false ? 'Көрсетілмеген' : 'Таңдаңыз') }}</option><option v-for="option in field.options" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
          <input
            v-else
            v-model="form[field.key]"
            :type="field.type ?? 'text'"
            :min="field.type === 'number' ? 1 : undefined"
            :max="field.type === 'number' ? field.key === 'term' ? 2 : 4 : undefined"
            :minlength="field.key === 'password' ? MIN_ACCOUNT_PASSWORD_LENGTH : field.key === 'username' ? 3 : field.key === 'department' ? 2 : undefined"
            :maxlength="field.key === 'password' ? 72 : field.key === 'username' ? 50 : field.key === 'nationalId' ? 12 : field.key === 'department' ? 120 : undefined"
            :pattern="field.key === 'nationalId' ? '[0-9]{12}' : field.key === 'username' ? studentLoginPattern : undefined"
            :title="field.key === 'username' && studentLoginPattern ? t(STUDENT_USERNAME_FORMAT_MESSAGE) : undefined"
            :placeholder="field.key === 'username' ? 'name@gmail.com' : undefined"
            :autocapitalize="field.key === 'username' ? 'none' : undefined"
            :spellcheck="field.key === 'username' ? false : undefined"
            :readonly="field.readonly"
            class="input-field"
            :class="{ 'cursor-not-allowed bg-slate-50 text-slate-500': field.readonly }"
            :required="field.required !== false"
          >
        </label>
        <p v-if="field.key === 'username' && sectionResource === 'students'" class="mt-1 text-xs text-slate-500">
          {{ t(STUDENT_USERNAME_FORMAT_MESSAGE) }}
        </p>
        <button v-if="field.key === 'department' && departments.length" type="button" class="control-text mt-2 text-blue-700 hover:underline" @click="switchDepartmentEntry">
          {{ t(customDepartment ? 'Кафедраны тізімнен таңдау' : 'Жаңа кафедраны енгізу') }}
        </button>
      </div>
      <dl v-if="semesterPreview" class="rounded-xl bg-slate-50 p-3 text-sm">
        <div><dt class="inline font-semibold">{{ t('Басталуы') }} </dt><dd class="inline">{{ semesterPreview.start }}</dd></div>
        <div><dt class="inline font-semibold">{{ t('Сабақтың аяқталуы') }} </dt><dd class="inline">{{ semesterPreview.end }}</dd></div>
        <div><dt class="inline font-semibold">{{ t('Сессияның аяқталуы') }} </dt><dd class="inline">{{ semesterPreview.sessionEnd }}</dd></div>
      </dl>
      <p v-if="formError" role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ formError }}</p>
      <p v-if="dirty" role="status" class="text-xs text-slate-500">{{ t('Сақталмаған өзгерістер') }}</p>
      <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn-secondary" :disabled="saving" @click="closeForm">{{ t('Болдырмау') }}</button><button class="btn-primary" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Сақтау') }}</button></div>
    </form>
  </UiDashboardDialog>
</template>

<style scoped>
.record-directory {
  --directory-control: var(--surface-muted);
}

.account-directory-heading > .card-title { flex: 1 1 7.5rem; }
.account-directory-heading > .card-actions { flex: 0 0 auto; }

.directory-filters {
  width: min(100%, 40rem);
}

.directory-filters .directory-search {
  flex: 1 1 15rem;
  background-color: var(--directory-control);
}

.directory-status {
  min-height: 2.5rem;
  background-color: var(--directory-control);
}

.record-directory :is(th, td) {
  background-color: var(--surface);
  border-color: var(--separator);
}

.record-directory th {
  color: var(--text);
}

.record-directory tbody tr:hover td {
  background-color: color-mix(in srgb, var(--surface-muted) 48%, var(--surface));
}

.account-identity {
  display: flex;
  align-items: center;
  min-width: 12.5rem;
  gap: 0.75rem;
}

.account-initials {
  display: grid;
  place-items: center;
  flex: none;
  width: 2.4rem;
  height: 2.4rem;
  border-radius: 0.9rem;
  background-color: color-mix(in srgb, var(--accent) 11%, var(--surface));
  color: var(--text);
  font-size: 0.75rem;
  font-weight: 700;
}

.account-badge {
  --account-status-color: var(--success);
  color: var(--account-status-color);
  background-color: color-mix(in srgb, var(--account-status-color) 12%, var(--surface));
  white-space: nowrap;
}

.account-badge-blocked {
  --account-status-color: var(--danger);
}

.directory-action {
  display: inline-grid;
  place-items: center;
  flex: none;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.55rem;
  color: var(--text);
}

.directory-action:hover {
  background-color: var(--surface-muted);
}

.directory-action-delete {
  color: var(--danger);
}

.lesson-type {
  color: var(--muted);
  background-color: var(--surface-muted);
  white-space: nowrap;
}

.lesson-type[data-lesson-type='lecture'] {
  color: var(--info);
  background-color: color-mix(in srgb, var(--accent) 16%, var(--surface));
}

.lesson-type[data-lesson-type='practical'] {
  color: var(--success);
  background-color: color-mix(in srgb, var(--success) 14%, var(--surface));
}
</style>
