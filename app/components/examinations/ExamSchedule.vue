<script setup lang="ts">
import { CalendarDays, ClipboardList, Clock3, Download, Info, MapPin } from '@lucide/vue'
import { examinationTypeLabels, type ScheduledExamination } from '#shared/types/examinations'
import { calendarDate } from '~/utils/calendar-dates'
import { apiFetch } from '~/utils/dashboard-api'
import { downloadCsv } from '~/utils/download-csv'

const props = defineProps<{ role: 'student' | 'teacher' }>()
const scheduleId = `${props.role}-exam-schedule`
const instructionsId = `${props.role}-exam-instructions`
const { t, locale } = useLocale()
const { data, loading, errorMessage, loadPage } = useDashboardData(() => apiFetch<{ items: ScheduledExamination[] }>(`/api/${props.role}/examinations`))
const exams = computed(() => (data.value.items ?? []) as ScheduledExamination[])
const showPast = ref(false)
const hasPast = computed(() => exams.value.some((exam) => !exam.is_upcoming))
const visibleExams = computed(() => showPast.value
  ? exams.value.filter((exam) => !exam.is_upcoming).reverse()
  : exams.value.filter((exam) => exam.is_upcoming))
const examsWithInstructions = computed(() => visibleExams.value.filter((exam) => exam.instructions))
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }))

const guidance = [
  'Емтихан алдында кестеден басталу уақытын және аудиторияны тексеріңіз.',
  props.role === 'teacher'
    ? 'Қажетті құжаттар мен рұқсат етілген құралдар туралы студенттерге алдын ала хабарлаңыз.'
    : 'Қажетті құжаттар мен рұқсат етілген құралдарды оқытушыдан нақтылаңыз.',
  'Емтиханға арналған қосымша нұсқаулықты алдын ала оқып шығыңыз.'
]

const examTypeColors = {
  written: 'bg-blue-50 text-blue-800',
  oral: 'bg-amber-50 text-amber-800',
  practical: 'bg-emerald-50 text-emerald-800'
}

function displayDuration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return hours ? `${hours} ${t('сағ')} ${remainder} ${t('мин')}` : `${remainder} ${t('мин')}`
}

function exportSchedule() {
  const headers = [
    'Пән', 'Пән коды', 'Топ', 'Оқу жылы', 'Семестр', 'Күні', 'Басталу уақыты',
    'Ұзақтығы (минут)', 'Аудитория', 'Емтихан түрі', 'Емтиханға арналған нұсқаулық'
  ].map(t)
  const rows = visibleExams.value.map((exam) => [
    exam.subject_name, exam.subject_code, exam.group_name, exam.academic_year, String(exam.term),
    exam.exam_date, exam.start_time, String(exam.duration_minutes), exam.classroom,
    t(examinationTypeLabels[exam.exam_type]), exam.instructions ?? ''
  ])
  downloadCsv('edujournal-exam-schedule.csv', [headers, ...rows])
}
</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <section class="surface overflow-hidden" :aria-labelledby="scheduleId">
      <div class="card-heading">
        <h2 :id="scheduleId" class="card-title flex items-center gap-2 text-slate-900">
          <CalendarDays :size="20" class="shrink-0 text-blue-700" aria-hidden="true" />
          {{ t(showPast ? 'Өткен емтихандар' : 'Алдағы емтихандар') }}
        </h2>
        <div class="card-actions">
          <label v-if="hasPast" class="flex cursor-pointer items-center gap-2 text-sm font-medium text-slate-700">
            <input v-model="showPast" type="checkbox" class="h-4 w-4 accent-blue-600">
            {{ t('Тек өткен емтихандар') }}
          </label>
          <button type="button" class="btn-secondary disabled:opacity-50" :disabled="!visibleExams.length" @click="exportSchedule">
            <Download :size="17" aria-hidden="true" /> {{ t('CSV жүктеу') }}
          </button>
        </div>
      </div>
      <div v-if="visibleExams.length" class="table-wrap px-4 pb-4 sm:px-6 sm:pb-6" role="region" tabindex="0" :aria-labelledby="scheduleId">
        <table class="exam-table">
          <thead>
            <tr>
              <th v-for="label in ['Пән', 'Топ', 'Күні', 'Басталу уақыты', 'Ұзақтығы', 'Аудитория', 'Емтихан түрі']" :key="label" scope="col">{{ t(label) }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="exam in visibleExams" :key="exam.id">
              <th scope="row" class="min-w-36">
                <div class="font-semibold text-slate-900">{{ exam.subject_name }}</div>
                <div class="mt-1 text-xs text-slate-500">{{ exam.subject_code }}</div>
              </th>
              <td class="min-w-28">
                <div class="font-medium text-slate-800">{{ exam.group_name }}</div>
                <div class="mt-1 whitespace-nowrap text-xs text-slate-500">{{ exam.academic_year }} · {{ exam.term }}-{{ t('семестр') }}</div>
              </td>
              <td>
                <span class="inline-flex items-center gap-1.5 whitespace-nowrap">
                  <CalendarDays :size="15" class="text-slate-500" aria-hidden="true" />
                  <time :datetime="exam.exam_date">{{ date.format(calendarDate(exam.exam_date)) }}</time>
                </span>
              </td>
              <td>
                <span class="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums">
                  <Clock3 :size="15" class="text-slate-500" aria-hidden="true" />
                  <time :datetime="exam.start_time">{{ exam.start_time }}</time>
                </span>
              </td>
              <td class="whitespace-nowrap tabular-nums">{{ displayDuration(exam.duration_minutes) }}</td>
              <td>
                <span class="inline-flex min-w-24 items-center gap-1.5">
                  <MapPin :size="15" class="shrink-0 text-slate-500" aria-hidden="true" /> {{ exam.classroom }}
                </span>
              </td>
              <td>
                <span class="inline-flex whitespace-nowrap rounded-lg px-2.5 py-1 text-xs font-semibold" :class="examTypeColors[exam.exam_type]">
                  {{ t(examinationTypeLabels[exam.exam_type]) }}
                </span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="border-t border-slate-100 px-6 py-9 text-center text-sm text-slate-600">{{ t('Алдағы емтихандар жоқ.') }}</p>
    </section>

    <section class="surface card-padding mt-5" :aria-labelledby="instructionsId">
      <h2 :id="instructionsId" class="card-title flex items-center gap-2 text-slate-900">
        <ClipboardList :size="20" class="shrink-0 text-blue-700" aria-hidden="true" /> {{ t('Емтихан нұсқаулықтары') }}
      </h2>
      <div class="mt-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-blue-950">
        <h3 class="flex items-center gap-2 text-sm font-semibold">
          <Info :size="17" class="shrink-0" aria-hidden="true" /> {{ t('Жалпы ұсыныстар') }}
        </h3>
        <ul class="ml-5 mt-2 list-disc space-y-1.5 text-sm">
          <li v-for="item in guidance" :key="item">{{ t(item) }}</li>
        </ul>
      </div>
      <div v-if="examsWithInstructions.length" class="mt-3 space-y-3">
        <article v-for="exam in examsWithInstructions" :key="exam.id" class="rounded-xl border border-slate-200 bg-slate-50 p-4">
          <h3 class="text-sm font-semibold text-slate-900">{{ exam.subject_name }}</h3>
          <p class="mt-1 text-xs text-slate-600">{{ date.format(calendarDate(exam.exam_date)) }} · {{ exam.start_time }}<template v-if="role === 'teacher'"> · {{ exam.group_name }}</template></p>
          <p class="mt-2 whitespace-pre-wrap break-words text-sm text-slate-700">{{ exam.instructions }}</p>
        </article>
      </div>
    </section>
  </DashboardsDashboardDataState>
</template>

<style scoped>
.exam-table th {
  background: transparent;
  color: var(--text);
}

.exam-table tbody th, .exam-table tbody td { border-top: 1px solid var(--separator); }
.exam-table tbody tr:hover { background: var(--surface-muted); }
</style>
