<script setup lang="ts">
import { ArrowRight, BookOpen, CalendarDays, ClipboardList, Download, TrendingUp } from '@lucide/vue'
import type { ScheduledExamination } from '#shared/types/examinations'
import { calendarDate } from '~/utils/calendar-dates'
import { apiFetch, text, type DashboardRow as Row } from '~/utils/dashboard-api'

const { t, locale, formatMonthYear } = useLocale()
const { data, rows, loading, errorMessage, loadPage } = useDashboardData(async () => {
  const [dashboard, grades, exams] = await Promise.all([
    apiFetch<Row>('/api/student/dashboard'),
    apiFetch<{ items: Row[] }>('/api/student/grades'),
    apiFetch<{ items: ScheduledExamination[] }>('/api/student/examinations')
  ])
  return { ...dashboard, grades: grades.items, exams: exams.items }
})

const semesterId = ref('')
const activeSubject = ref<Row | null>(null)
const today = computed(() => String((data.value.profile as Row | undefined)?.today ?? ''))
const semesters = computed(() => rows('semesters'))
const selectedSemester = computed(() => {
  const periods = semesters.value
  return periods.find((period) => String(period.id) === semesterId.value)
    ?? periods.find((period) => String(period.start_date) <= today.value && today.value <= String(period.session_end_date ?? period.end_date))
    ?? periods.find((period) => String(period.start_date) <= today.value)
    ?? periods.at(-1)
})
const subjects = computed(() => rows('subjects').filter((subject) => subject.semester_id === selectedSemester.value?.id))
const subjectIds = computed(() => new Set(rows('subjects').map((subject) => subject.group_subject_id)))
const upcomingAssignments = computed(() => rows('grades')
  .filter((item) => item.score === null && String(item.assessment_date) >= today.value && subjectIds.value.has(item.group_subject_id)))
const upcomingExams = computed(() => ((data.value.exams ?? []) as ScheduledExamination[]).filter((exam) => exam.is_upcoming))

const upcoming = computed(() => [
  ...upcomingAssignments.value.map((item) => ({
    key: `assignment-${item.assessment_id}`,
    title: text(item.title),
    detail: text(item.subject_name),
    date: String(item.assessment_date),
    time: null,
    exam: false,
    document: item.document_name ? `/api/assessments/${item.assessment_id}/document` : null
  })),
  ...upcomingExams.value.map((item) => ({
    key: `exam-${item.id}`,
    title: item.subject_name,
    detail: item.classroom,
    date: item.exam_date,
    time: item.start_time,
    exam: true,
    document: null
  }))
].sort((first, second) => first.date.localeCompare(second.date) || (first.time ?? '').localeCompare(second.time ?? '')))

const number = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }))
const metrics = computed(() => {
  const scored = subjects.value.filter(({ average_score }) => average_score != null)
  const total = scored.reduce((sum, subject) => sum + Number(subject.average_score), 0)
  return [
    { label: 'Пәндер', value: subjects.value.length, detail: 'Таңдалған семестр', icon: BookOpen },
    { label: 'Орташа балл', value: scored.length ? scoreLabel(total / scored.length) : '—', detail: 'Таңдалған семестр', icon: TrendingUp },
    { label: 'Алдағы тапсырмалар', value: upcomingAssignments.value.length, detail: 'Бүгіннен бастап', icon: ClipboardList },
    { label: 'Алдағы емтихандар', value: upcomingExams.value.length, detail: 'Тобыңыздың кестесі', icon: CalendarDays }
  ]
})
function scoreLabel(value: unknown) {
  return value == null ? '—' : `${number.value.format(Number(value))} / 100`
}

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

function monthLabel(value: string) {
  const [yearValue, monthValue] = value.split('-').map(Number)
  const year = yearValue ?? 0
  const month = monthValue ?? 1
  return formatMonthYear(new Date(Date.UTC(year, month - 1, 1))).replace(/\s+\d{4}$/, '')
}

function averageGrades(grades: Row[]) {
  const scores = grades.filter((grade) => grade.score !== null && grade.score !== undefined)
  const total = scores.reduce((sum, grade) => sum + Number(grade.score) * (grade.is_absent ? 2 : 1), 0)
  const count = scores.reduce((sum, grade) => sum + (grade.is_absent ? 2 : 1), 0)
  return count ? (total / count).toFixed(2) : '—'
}

function midtermGrade(grades: Row[]) {
  const recorded = grades.filter((grade) => grade.score != null)
  return recorded.length && recorded.every((grade) => grade.is_absent) ? 'НБ' : averageGrades(recorded)
}

function subjectGradeSummary(subject: Row) {
  const grades = rows('grades').filter((grade) =>
    String(grade.group_subject_id) === String(subject.group_subject_id))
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
    { label: t('АБ 1'), value: midtermGrade(midterm1) },
    { label: t('АБ 2'), value: midtermGrade(midterm2) },
    { label: t('Рейтинг'), value: text(subject.average_score) },
    { label: t('Емт.'), value: session ? (session.is_absent ? 'НБ' : text(session.score)) : t('Жіберілмеген') }
  ]
}

</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <div class="student-dashboard">
      <dl class="student-metrics grid grid-cols-2 gap-3 sm:gap-4">
        <div v-for="metric in metrics" :key="metric.label" class="surface flex min-w-0 flex-col p-3 sm:p-5">
          <dt class="flex items-start justify-between gap-2 text-sm font-semibold text-slate-800">
            {{ t(metric.label) }}
            <component :is="metric.icon" :size="18" class="mt-0.5 shrink-0 text-blue-700" aria-hidden="true" />
          </dt>
          <dd class="mt-auto pt-5 metric-value font-bold tabular-nums tracking-tight text-slate-900">{{ metric.value }}</dd>
          <dd class="mt-1 text-xs text-slate-600">{{ t(metric.detail) }}</dd>
        </div>
      </dl>

      <div class="student-panels mt-6 grid gap-5 xl:gap-6">
        <section class="surface card-padding min-w-0" aria-labelledby="student-subjects-title">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <h2 id="student-subjects-title" class="card-title text-slate-900">{{ t('Менің бағаларым') }}</h2>
            <select
              v-if="semesters.length"
              :value="String(selectedSemester?.id ?? '')"
              :aria-label="t('Оқу жылы және семестр')"
              class="input-field !w-auto max-w-full"
              @change="semesterId = ($event.target as HTMLSelectElement).value"
            >
              <option v-for="semester in semesters" :key="String(semester.id)" :value="String(semester.id)">
                {{ semester.academic_year }} · {{ semester.term }}-{{ t('семестр') }}
              </option>
            </select>
          </div>

          <ul v-if="subjects.length" class="mt-4 space-y-3">
            <li v-for="subject in subjects" :key="String(subject.group_subject_id)">
              <button
                type="button"
                aria-haspopup="dialog"
                class="flex w-full items-center gap-3 rounded-xl border border-slate-200 p-3 text-left transition hover:border-blue-300 hover:bg-blue-50/60 focus-visible:ring-2 focus-visible:ring-blue-500"
                @click="activeSubject = subject"
              >
                <span class="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-emerald-50 text-emerald-700">
                  <BookOpen :size="17" aria-hidden="true" />
                </span>
                <span class="min-w-0 flex-1">
                  <span class="block break-words text-sm font-semibold text-slate-900">{{ subject.name }}</span>
                  <span class="mt-1 block text-xs text-slate-600">{{ subject.code }} · {{ t(text(subject.teacher_name)) }}</span>
                </span>
                <span class="shrink-0 text-right">
                  <span class="block text-sm font-bold tabular-nums text-slate-900">{{ scoreLabel(subject.average_score) }}</span>
                  <span class="mt-1 hidden text-xs text-slate-600 sm:block">{{ t('Орташа балл') }}</span>
                </span>
              </button>
            </li>
          </ul>
          <p v-else class="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{{ t('Таңдалған семестрге пән бекітілмеген.') }}</p>
          <NuxtLink to="/student/grades" class="mt-5 inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
            {{ t('Менің пәндерімді қарау') }} <ArrowRight :size="15" aria-hidden="true" />
          </NuxtLink>
        </section>

        <section class="surface card-padding min-w-0" aria-labelledby="student-upcoming-title">
          <h2 id="student-upcoming-title" class="card-title text-slate-900">{{ t('Алдағы тапсырмалар мен емтихандар') }}</h2>
          <ul v-if="upcoming.length" class="mt-4 space-y-3">
            <li v-for="item in upcoming.slice(0, 5)" :key="item.key" class="flex items-center gap-3 rounded-xl border border-slate-200 p-3">
              <span
                class="grid h-9 w-9 shrink-0 place-items-center rounded-xl"
                :class="item.exam ? 'bg-amber-50 text-amber-700' : 'bg-blue-50 text-blue-700'"
              >
                <component :is="item.exam ? CalendarDays : ClipboardList" :size="17" aria-hidden="true" />
              </span>
              <div class="min-w-0 flex-1">
                <p class="break-words text-sm font-semibold text-slate-900">{{ item.title }}</p>
                <p class="mt-1 text-xs text-slate-600">
                  {{ t(item.exam ? 'Емтихан' : 'Тапсырма') }} ·
                  <time :datetime="item.time ? `${item.date}T${item.time}` : item.date">{{ date.format(calendarDate(item.date)) }}<template v-if="item.time">, {{ item.time }}</template></time>
                  · {{ item.detail }}
                </p>
              </div>
              <a v-if="item.document" :href="item.document" class="toolbar-button shrink-0" :aria-label="t('Тапсырма файлы')" :title="t('Жүктеп алу')">
                <Download :size="17" aria-hidden="true" />
              </a>
            </li>
          </ul>
          <p v-else class="mt-4 rounded-xl bg-slate-50 p-4 text-sm text-slate-600">{{ t('Алдағы тапсырмалар мен емтихандар жоқ.') }}</p>
          <div class="mt-5 flex flex-wrap gap-x-4 gap-y-2">
            <NuxtLink to="/student/assignments" class="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
              {{ t('Тапсырмалар') }} <ArrowRight :size="15" aria-hidden="true" />
            </NuxtLink>
            <NuxtLink to="/student/examinations" class="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:underline">
              {{ t('Емтихан кестесі') }} <ArrowRight :size="15" aria-hidden="true" />
            </NuxtLink>
          </div>
        </section>
      </div>
    </div>
  </DashboardsDashboardDataState>
  <UiDashboardDialog v-model="activeSubject" :title="text(activeSubject?.name)" wide>
    <div class="relative border-b border-slate-100 px-4 pb-4 text-center">
      <div>
        <p class="text-xs font-bold uppercase tracking-wider text-blue-600">{{ activeSubject?.code }} · {{ activeSubject?.academic_year }} {{ t('Оқу жылы') }} · {{ activeSubject?.term }}-{{ t('семестр') }} · {{ String(activeSubject?.start_date).slice(0, 10) }} – {{ String(activeSubject?.end_date).slice(0, 10) }}</p>

        <p class="mt-1 text-xs text-slate-500">{{ t('Орташа балл:') }} {{ activeSubject?.average_score ?? '—' }} · {{ t('Топ рейтингі:') }} {{ activeSubject?.rating ?? '—' }}</p>
      </div>
    </div>
    <div class="max-h-[65vh] space-y-5 overflow-auto p-4 md:p-5">
      <dl v-if="activeSubject" class="grid grid-cols-2 gap-2 text-center sm:grid-cols-3">
        <div v-for="metric in subjectGradeSummary(activeSubject)" :key="metric.label" class="rounded-xl bg-slate-50 p-3">
          <dt class="text-xs text-slate-600">{{ metric.label }}</dt>
          <dd class="mt-1 font-semibold text-slate-900">{{ metric.value }}</dd>
        </div>
      </dl>
      <section v-for="assignment in activeSubjectAssignments" :key="assignment.id">
        <h4 class="mb-2 text-xs font-bold text-slate-800">{{ activeSubject?.name }} ({{ assignment.teacherName }})</h4>
        <div v-for="month in assignment.months" :key="month.key" class="table-wrap mb-3">
          <table class="min-w-max">
            <thead>
              <tr class="bg-blue-100 text-slate-700"><th class="min-w-20">{{ t('Айы') }}</th><th :colspan="month.grades.length">{{ month.label }}</th></tr>
              <tr class="bg-indigo-50 text-slate-700"><th>{{ t('Күн') }}</th><th v-for="grade in month.grades" :key="String(grade.assessment_id)">{{ String(grade.assessment_date).slice(8, 10) }}</th></tr>
            </thead>
            <tbody>
              <tr class="bg-blue-50"><th>{{ t('Баға') }}</th><td v-for="grade in month.grades" :key="String(grade.assessment_id)" class="text-center font-semibold" :class="{ 'grade-score-cell': !grade.is_absent && grade.score !== null }">
                <span v-if="grade.is_absent" class="text-orange-600">НБ</span>
                <span v-else-if="grade.score !== null" class="text-slate-700">{{ grade.score }}</span>
                <span v-else class="text-slate-400">-</span>
              </td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <div v-if="!activeSubjectAssignments.length" class="py-12 text-center text-sm text-slate-400">{{ t('Бұл пән бойынша бағалар әзірге жоқ.') }}</div>
    </div>
  </UiDashboardDialog>
</template>

<style scoped>
.student-dashboard { container-type: inline-size; }
.student-metrics .metric-value { font-size: clamp(1.375rem, 5cqi, var(--type-stat)); }

@container (min-width: 48rem) {
  .student-metrics { grid-template-columns: repeat(4, minmax(0, 1fr)); }
  .student-panels { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
</style>
