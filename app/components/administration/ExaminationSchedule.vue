<script setup lang="ts">
import { BookOpen, CalendarDays, Clock3, Download, MapPin, Plus, SquarePen } from '@lucide/vue'
import { examinationInstructionsLimit, examinationTypeLabels, examinationTypes, type Examination, type ExaminationSchedule } from '#shared/types/examinations'
import { apiFetch, getErrorMessage } from '~/utils/dashboard-api'
import { downloadCsv } from '~/utils/download-csv'

const { t } = useLocale()
const { show: showToast } = useToast()
const { data, pending, error, refresh } = await useFetch<ExaminationSchedule>('/api/admin/examinations')
const errorMessage = computed(() => error.value ? getErrorMessage(error.value, 'Ақпаратты жүктеу мүмкін болмады') : '')
const exams = computed(() => data.value?.items ?? [])
const courses = computed(() => data.value?.courses ?? [])
const canSchedule = computed(() => courses.value.some((course) => course.available))

const original = ref<Examination | null>(null)
const formOpen = ref(false)
const formError = ref('')
const saving = ref(false)
const form = reactive({
  courseId: '', examDate: '', startTime: '09:00', durationMinutes: '180', classroom: '', examType: 'written', instructions: ''
})
const { dirty, capture, mayLeave } = useUnsavedForm(form, formOpen, saving)
const courseOptions = computed(() => courses.value.filter((course) => course.available || course.id === original.value?.course_id))
const selectedCourse = computed(() => courseOptions.value.find((course) => course.id === form.courseId))
const preservingOriginalDate = computed(() => original.value?.course_id === form.courseId && original.value.exam_date === form.examDate)

function openForm(exam: Examination | null) {
  original.value = exam
  Object.assign(form, {
    courseId: exam?.course_id ?? '',
    examDate: exam?.exam_date ?? '',
    startTime: exam?.start_time ?? '09:00',
    durationMinutes: exam ? String(exam.duration_minutes) : '180',
    classroom: exam?.classroom ?? '',
    examType: exam?.exam_type ?? 'written',
    instructions: exam?.instructions ?? ''
  })
  formError.value = ''
  capture()
  formOpen.value = true
}

function closeForm() {
  if (mayLeave()) formOpen.value = false
}

function resetDateIfOutsideSession() {
  const course = selectedCourse.value
  if (course?.session_start && course.session_end &&
      (form.examDate < course.session_start || form.examDate > course.session_end)) {
    form.examDate = course.session_start
  }
}

async function saveExam() {
  if (saving.value) return
  formError.value = ''
  saving.value = true
  try {
    await apiFetch(original.value ? `/api/admin/examinations/${original.value.id}` : '/api/admin/examinations', {
      method: original.value ? 'PATCH' : 'POST',
      body: { ...form, durationMinutes: Number(form.durationMinutes) }
    })
    formOpen.value = false
    showToast(t(original.value ? 'Өзгерістер сақталды.' : 'Емтихан кестеге қосылды.'))
    await refresh()
  } catch (failure) {
    formError.value = getErrorMessage(failure, 'Емтиханды сақтау мүмкін болмады.')
  } finally {
    saving.value = false
  }
}

function displayDate(date: string) {
  return date.split('-').reverse().join('.')
}

function displayDuration(minutes: number) {
  const hours = Math.floor(minutes / 60)
  const remainder = minutes % 60
  return hours ? `${hours} ${t('сағ')} ${remainder} ${t('мин')}` : `${remainder} ${t('мин')}`
}

function exportSchedule() {
  const headers = ['Пән коды', 'Пән', 'Топ', 'Оқу жылы', 'Семестр', 'Күні', 'Уақыты', 'Ұзақтығы', 'Аудитория', 'Емтихан түрі'].map(t)
  downloadCsv('edujournal-examinations.csv', [headers, ...exams.value.map((exam) => [
    exam.subject_code, exam.subject_name, exam.group_name, exam.academic_year, String(exam.term),
    exam.exam_date, exam.start_time, displayDuration(exam.duration_minutes), exam.classroom, t(examinationTypeLabels[exam.exam_type])
  ])])
}
</script>

<template>
  <DashboardsDashboardDataState :loading="pending" :error-message="errorMessage" @retry="refresh">
    <section class="surface overflow-hidden" aria-labelledby="exam-schedule-title">
      <div class="card-heading">
        <h2 id="exam-schedule-title" class="card-title flex items-center gap-2 text-slate-900">
          <CalendarDays :size="19" class="text-blue-600" aria-hidden="true" /> {{ t('Емтихан кестесі') }}
        </h2>
        <div class="card-actions">
          <button type="button" class="btn-secondary" :disabled="!exams.length" @click="exportSchedule">
            <Download :size="16" aria-hidden="true" /> {{ t('CSV жүктеу') }}
          </button>
          <button type="button" class="btn-primary" :disabled="!canSchedule" @click="openForm(null)">
            <Plus :size="16" aria-hidden="true" /> {{ t('Емтихан қосу') }}
          </button>
        </div>
      </div>
      <div v-if="exams.length" class="table-wrap" role="region" tabindex="0" aria-labelledby="exam-schedule-title">
        <table class="exam-table">
          <thead>
            <tr>
              <th v-for="label in ['Пән', 'Топ', 'Күні', 'Уақыты', 'Ұзақтығы', 'Аудитория', 'Емтихан түрі']" :key="label" scope="col">{{ t(label) }}</th>
              <th scope="col" class="text-right">{{ t('Әрекет') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="exam in exams" :key="exam.id">
              <td class="min-w-36">
                <div class="font-semibold text-slate-900">{{ exam.subject_name }}</div>
                <div class="mt-1 text-xs text-slate-500">{{ exam.subject_code }}</div>
                <div v-if="exam.teacher_names.length" class="mt-1 text-xs text-slate-600">{{ exam.teacher_names.join(', ') }}</div>
              </td>
              <td class="min-w-28">
                <div class="font-medium text-slate-800">{{ exam.group_name }}</div>
                <div class="mt-1 whitespace-nowrap text-xs text-slate-500">{{ exam.academic_year }} · {{ exam.term }}-{{ t('семестр') }}</div>
              </td>
              <td><span class="inline-flex items-center gap-1.5 whitespace-nowrap"><CalendarDays :size="15" class="text-blue-600" aria-hidden="true" /> <time :datetime="exam.exam_date">{{ displayDate(exam.exam_date) }}</time></span></td>
              <td><span class="inline-flex items-center gap-1.5 whitespace-nowrap tabular-nums"><Clock3 :size="15" class="text-slate-500" aria-hidden="true" /> {{ exam.start_time }}</span></td>
              <td class="whitespace-nowrap tabular-nums">{{ displayDuration(exam.duration_minutes) }}</td>
              <td><span class="inline-flex min-w-24 items-center gap-1.5"><MapPin :size="15" class="shrink-0 text-slate-500" aria-hidden="true" /> {{ exam.classroom }}</span></td>
              <td><span class="exam-type status-pill" :data-type="exam.exam_type">{{ t(examinationTypeLabels[exam.exam_type]) }}</span></td>
              <td class="text-right">
                <button class="exam-edit" type="button" :title="t('Өңдеу')" :aria-label="t('Өңдеу')" @click="openForm(exam)">
                  <SquarePen :size="17" aria-hidden="true" />
                </button>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-else class="grid min-h-44 place-items-center border-t border-slate-100 px-6 py-7 text-center">
        <div>
          <span class="mx-auto mb-3 grid h-10 w-10 place-items-center rounded-xl bg-blue-50 text-blue-600">
            <BookOpen :size="19" aria-hidden="true" />
          </span>
          <p class="text-sm font-semibold text-slate-800">{{ t('Емтихандар әлі жоспарланбаған') }}</p>
          <p v-if="!canSchedule" class="mt-1 text-xs text-slate-500">{{ t('Жоспарлау үшін пәнді сессиясы бар семестрге бекітіңіз.') }}</p>
        </div>
      </div>
    </section>
  </DashboardsDashboardDataState>

  <UiDashboardDialog :model-value="formOpen" :title="t(original ? 'Емтиханды өңдеу' : 'Емтихан қосу')" @update:model-value="closeForm">
    <form class="space-y-4" @submit.prevent="saveExam">
      <label class="block text-xs font-semibold text-slate-600">
        {{ t('Топ пен пән') }}
        <select v-model="form.courseId" class="input-field mt-1.5" required @change="resetDateIfOutsideSession">
          <option value="" disabled>{{ t('Таңдаңыз') }}</option>
          <option v-for="course in courseOptions" :key="course.id" :value="course.id">
            {{ course.group_name }} · {{ course.subject_name }} · {{ course.academic_year }} / {{ course.term }}<template v-if="course.teacher_names.length"> · {{ course.teacher_names.join(', ') }}</template>
          </option>
        </select>
      </label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block min-w-0 text-xs font-semibold text-slate-600">
          {{ t('Күні') }}
          <input v-model="form.examDate" type="date" class="input-field mt-1.5" required
            :min="preservingOriginalDate ? undefined : selectedCourse?.session_start ?? undefined"
            :max="preservingOriginalDate ? undefined : selectedCourse?.session_end ?? undefined">
        </label>
        <label class="block min-w-0 text-xs font-semibold text-slate-600">
          {{ t('Басталу уақыты') }}
          <input v-model="form.startTime" type="time" class="input-field mt-1.5" required>
        </label>
      </div>
      <p v-if="selectedCourse?.session_start && selectedCourse.session_end" class="text-xs text-slate-500">
        {{ t('Сессия') }} · {{ displayDate(selectedCourse.session_start) }} – {{ displayDate(selectedCourse.session_end) }}
      </p>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block text-xs font-semibold text-slate-600">
          {{ t('Ұзақтығы (минут)') }}
          <input v-model="form.durationMinutes" type="number" min="1" max="1440" step="1" class="input-field mt-1.5" required>
        </label>
        <label class="block text-xs font-semibold text-slate-600">
          {{ t('Емтихан түрі') }}
          <select v-model="form.examType" class="input-field mt-1.5" required>
            <option v-for="value in examinationTypes" :key="value" :value="value">{{ t(examinationTypeLabels[value]) }}</option>
          </select>
        </label>
      </div>
      <label class="block text-xs font-semibold text-slate-600">
        {{ t('Аудитория') }}
        <input v-model="form.classroom" class="input-field mt-1.5" maxlength="50" required>
      </label>
      <label class="block text-xs font-semibold text-slate-600">
        {{ t('Студенттерге арналған нұсқаулық (міндетті емес)') }}
        <textarea v-model="form.instructions" class="input-field mt-1.5" rows="3" :maxlength="examinationInstructionsLimit" />
      </label>
      <p v-if="formError" role="alert" class="rounded-xl bg-red-50 p-3 text-sm text-red-700">{{ t(formError) }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" :disabled="saving" @click="closeForm">{{ t('Болдырмау') }}</button>
        <button class="btn-primary" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Сақтау') }}</button>
      </div>
      <span v-if="dirty" class="sr-only" role="status">{{ t('Сақталмаған өзгерістер') }}</span>
    </form>
  </UiDashboardDialog>
</template>

<style scoped>
.exam-table :is(th, td) {
  background: var(--surface);
  border-color: var(--separator);
}

.exam-table th {
  color: var(--text);
  text-transform: none;
}

.exam-table tbody tr:hover td {
  background: color-mix(in srgb, var(--surface-muted) 45%, var(--surface));
}

.exam-type {
  --exam-color: var(--info);
  color: var(--exam-color);
  background: color-mix(in srgb, var(--exam-color) 12%, var(--surface));
  white-space: nowrap;
}

.exam-type[data-type='oral'] { --exam-color: var(--warning); }
.exam-type[data-type='practical'] { --exam-color: var(--success); }

.exam-edit {
  display: inline-grid;
  place-items: center;
  width: 2.25rem;
  height: 2.25rem;
  border-radius: 0.55rem;
}

.exam-edit:hover { background: var(--surface-muted); }
</style>
