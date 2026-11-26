<script setup lang="ts">
import { academicDay } from '~/utils/academic-calendar'
import { getErrorMessage } from '~/utils/dashboard-api'
import { calendarDate, calendarKey, localCalendarKey, monday, offsetDays, weekday } from '~/utils/calendar-dates'

interface Lesson {
  id: string
  day_of_week: number
  start_time: string
  end_time: string
  room: string
  subject_name: string
  teacher_name: string
  semester_id: string
}

interface Semester {
  id: string
  academic_year: string
  term: number
  start_date: string
  end_date: string
  session_end_date: string | null
}

const { t, formatDayMonth } = useLocale()
const weekdayNames = ['Дүйсенбі', 'Сейсенбі', 'Сәрсенбі', 'Бейсенбі', 'Жұма', 'Сенбі', 'Жексенбі']
const { data, pending: loading, error, refresh: loadPage } = await useFetch<{ items: Lesson[]; semesters: Semester[] }>('/api/student/schedule')
const errorMessage = computed(() => error.value ? getErrorMessage(error.value, 'Ақпаратты жүктеу мүмкін болмады') : '')
const semesterId = ref('')
const today = useState('student-schedule-today', () => localCalendarKey(new Date())).value
const selectedDate = ref(today)
const view = ref<'day' | 'week' | 'month'>('week')
const semester = computed(() => data.value?.semesters?.find((item) => item.id === semesterId.value))
const schedule = computed(() => data.value?.items?.filter((item) => item.semester_id === semesterId.value) ?? [])
watch(data, (current) => {
  if (!current?.semesters?.length || semester.value) return
  const active = current.semesters.find((item) => item.start_date <= today && (item.session_end_date ?? item.end_date) >= today)
  semesterId.value = (active ?? current.semesters[0])?.id ?? ''
}, { immediate: true })
watch(semester, (period) => {
  if (!period) return
  if (today < period.start_date) selectedDate.value = period.start_date
  else if (today > (period.session_end_date ?? period.end_date)) selectedDate.value = period.session_end_date ?? period.end_date
  else selectedDate.value = today
}, { immediate: true })

const days = computed(() => {
  const anchor = calendarDate(selectedDate.value || today)
  const year = anchor.getUTCFullYear()
  const month = anchor.getUTCMonth()
  const first = new Date(Date.UTC(year, month, 1))
  const start = view.value === 'month' ? monday(first) : view.value === 'week' ? monday(anchor) : anchor
  const length = view.value === 'month'
    ? Math.ceil((weekday(first) - 1 + new Date(Date.UTC(year, month + 1, 0)).getUTCDate()) / 7) * 7
    : view.value === 'week' ? 7 : 1
  return Array.from({ length }, (_, index) => {
    const date = offsetDays(start, index)
    const key = calendarKey(date)
    const inRange = semester.value && key >= semester.value.start_date && key <= semester.value.end_date
    const items = inRange ? schedule.value.filter((lesson) => lesson.day_of_week === weekday(date)) : []
    const conflicts = items.some((lesson, index) => items.slice(index + 1)
      .some((other) => lesson.start_time < other.end_time && other.start_time < lesson.end_time))
    const localDate = new Date(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
    const label = `${t(weekdayNames[weekday(date) - 1] ?? '')}, ${formatDayMonth(localDate)}`
    const period = semester.value
    const marker = period?.session_end_date && key <= period.session_end_date
      ? academicDay(key, period.start_date, period.end_date)?.label
      : undefined
    return { key, label, day: date.getUTCDate(), items, conflicts, marker, outside: date.getUTCMonth() !== month }
  })
})

function shift(direction: number) {
  const date = calendarDate(selectedDate.value || today)
  if (view.value === 'month') {
    date.setUTCDate(1)
    date.setUTCMonth(date.getUTCMonth() + direction)
    selectedDate.value = calendarKey(date)
  } else {
    selectedDate.value = calendarKey(offsetDays(date, direction * (view.value === 'week' ? 7 : 1)))
  }
}
</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <section class="surface card-padding mb-5 flex flex-wrap items-center justify-between gap-4">
      <div class="flex min-w-0 flex-wrap items-end gap-3">
        <label class="min-w-0 max-w-full text-xs font-semibold text-slate-600">{{ t('Семестр') }}
          <select v-model="semesterId" class="input-field mt-1.5">
            <option v-for="period in data?.semesters" :key="period.id" :value="period.id">{{ period.academic_year }} · {{ period.term }}-{{ t('семестр') }} · {{ period.start_date }} – {{ period.end_date }}</option>
          </select>
        </label>
        <label class="text-xs font-semibold text-slate-600">{{ t('Күн') }}
          <input v-model="selectedDate" class="input-field mt-1.5" type="date">
        </label>
      </div>
      <div class="flex flex-wrap items-center gap-2">
        <button type="button" class="btn-secondary" :aria-label="t('Алдыңғы кезең')" @click="shift(-1)">‹</button>
        <button type="button" class="btn-secondary" :aria-label="t('Келесі кезең')" @click="shift(1)">›</button>
        <fieldset class="flex gap-1">
          <legend class="sr-only">{{ t('Күнтізбе көрінісі') }}</legend>
          <button v-for="mode in (['day', 'week', 'month'] as const)" :key="mode" type="button" :aria-pressed="view === mode" :class="view === mode ? 'btn-primary' : 'btn-secondary'" @click="view = mode">
            {{ t({ day: 'Күн', week: 'Апта', month: 'Ай' }[mode]) }}
          </button>
        </fieldset>
      </div>
    </section>
    <p v-if="semester?.session_end_date" class="mb-5 text-sm text-slate-600">
      {{ t('Сессия') }} · {{ calendarKey(offsetDays(calendarDate(semester.end_date), 1)) }} – {{ semester.session_end_date }}
    </p>
    <p v-if="!schedule.length" class="surface card-padding text-center text-sm text-slate-600">{{ t('Бұл семестрге сабақ кестесі әлі енгізілмеген') }}</p>
    <div v-if="schedule.length || semester?.session_end_date" class="grid gap-2" :class="view === 'month' ? 'grid-cols-7' : view === 'week' ? 'md:grid-cols-2 xl:grid-cols-3' : ''">
      <template v-for="day in days" :key="day.key">
        <button v-if="view === 'month'" type="button" class="surface min-w-0 p-2 text-left control-text md:p-3" :class="{ 'opacity-60': day.outside }" :aria-label="`${day.label}, ${day.items.length} ${t('Сабақ')}${day.marker ? `, ${t(day.marker)}` : ''}`" @click="selectedDate = day.key; view = 'day'">
          <time :datetime="day.key" class="font-semibold">{{ day.day }}</time>
          <span v-if="day.items.length" class="mt-2 block text-blue-700">{{ day.items.length }} <span class="hidden md:inline">{{ t('Сабақ') }}</span></span>
          <span v-if="day.marker" class="mt-1 block text-blue-700" aria-hidden="true">●</span>
          <span v-if="day.conflicts" class="mt-1 block font-bold text-red-700" :title="t('Уақыт қабаттасады')">!</span>
        </button>
        <section v-else class="surface card-padding min-w-0">
          <h3 class="card-title mb-3"><time :datetime="day.key">{{ day.label }}</time></h3>
          <p v-if="day.marker" class="mb-2 text-sm font-semibold text-blue-700">{{ t(day.marker) }}</p>
          <p v-if="day.conflicts" class="mb-2 text-sm font-semibold text-red-700">{{ t('Уақыт қабаттасады') }}</p>
          <p v-if="!day.items.length" class="text-sm text-slate-500">{{ t('Сабақ жоқ') }}</p>
          <ul v-else class="divide-y divide-slate-100">
            <li v-for="lesson in day.items" :key="lesson.id" class="space-y-1 py-3">
              <p class="text-sm font-semibold">{{ lesson.subject_name }}</p>
              <p class="person-name text-slate-500">{{ lesson.teacher_name }}</p>
              <p class="text-sm text-blue-700">{{ lesson.start_time }}–{{ lesson.end_time }} · {{ t('Ауд.') }} {{ lesson.room }}</p>
            </li>
          </ul>
        </section>
      </template>
    </div>
  </DashboardsDashboardDataState>
</template>
