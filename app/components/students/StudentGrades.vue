<script setup lang="ts">
import { BookOpen, Check, ClipboardList } from '@lucide/vue'
import { calendarDate } from '~/utils/calendar-dates'
import { apiFetch, text, type DashboardRow as Row } from '~/utils/dashboard-api'
const { locale, t } = useLocale()
const { rows, loading, errorMessage, loadPage } = useDashboardData(() => apiFetch<Row>('/api/student/grades'))
function assessmentCategoryLabel(category: unknown, slot: unknown) {
  if (category === 'midterm') return `${t('Рубежка')} ${text(slot)}`
  if (category === 'session') return t('Сессия')
  return t('Күнделікті')
}
const number = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
const date = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }))
const subjects = computed(() => rows('subjectAverages'))
const periodId = ref('')
const subjectId = ref('')
const periods = computed(() => Array.from(new Map(subjects.value.map((item) => [String(item.semester_id), item])).values()))
const selectedPeriod = computed(() => periods.value.find((item) => String(item.semester_id) === periodId.value)
  ?? periods.value.find((item) => item.is_current === true)
  ?? periods.value.find((item) => item.has_started === true)
  ?? periods.value.at(-1))
const periodSelection = computed({
  get: () => String(selectedPeriod.value?.semester_id ?? ''),
  set: (id: string) => {
    periodId.value = id
    subjectId.value = ''
  }
})
const periodSubjects = computed(() => subjects.value.filter((item) => item.semester_id === selectedPeriod.value?.semester_id))
const selectedSubject = computed(() => periodSubjects.value.find((item) => String(item.id) === subjectId.value))
const gradeList = computed(() => rows().filter((item) => item.semester_id === selectedPeriod.value?.semester_id &&
  (!selectedSubject.value || item.group_subject_id === selectedSubject.value.id)))
const graded = computed(() => gradeList.value.filter((item) => item.score != null))
const timeline = computed(() => graded.value.slice(0, 8).reverse())
const studentAverage = computed(() => formatScore(selectedSubject.value ? selectedSubject.value.average_score : selectedPeriod.value?.period_average))

function formatScore(value: unknown) {
  return value === null || value === undefined ? '—' : number.value.format(Number(value))
}
</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <div v-if="periods.length" class="surface card-padding mb-5 grid gap-4 sm:grid-cols-2">
      <label class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Семестр') }}
        <select v-model="periodSelection" class="input-field mt-1">
          <option v-for="period in periods" :key="String(period.semester_id)" :value="String(period.semester_id)">
            {{ period.academic_year }} · {{ period.term }}-{{ t('семестр') }} · {{ period.start_date }}
          </option>
        </select>
      </label>
      <label class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Пән') }}
        <select v-model="subjectId" class="input-field mt-1">
          <option value="">{{ t('Барлық пәндер') }}</option>
          <option v-for="subject in periodSubjects" :key="String(subject.id)" :value="String(subject.id)">{{ subject.subject_name }}</option>
        </select>
      </label>
    </div>
    <div class="mb-5 grid gap-4 sm:grid-cols-3">
      <MetricCard label="Орташа балл" :value="studentAverage" detail="Пәндердің салмақталған бағаларының орташа мәні" :icon="ClipboardList" tone="blue" />
      <MetricCard label="Тапсырмалар" :value="gradeList.length" detail="Таңдалған семестр" :icon="BookOpen" tone="violet" />
      <MetricCard label="Бағаланғаны" :value="graded.length" detail="Бағасы қойылған тапсырма" :icon="Check" tone="green" />
    </div>
    <section v-if="periods.length" class="surface card-padding mb-5">
      <h2 class="card-title">{{ t('Үлгерім динамикасы') }}</h2>
      <div class="mt-4 grid gap-6 lg:grid-cols-2">
        <ul class="space-y-3">
          <li v-for="subject in selectedSubject ? [selectedSubject] : periodSubjects" :key="String(subject.id)" class="flex items-center justify-between gap-2 border-b border-slate-100 pb-2 text-sm">
            <span>{{ subject.subject_name }}</span><strong>{{ formatScore(subject.average_score) }}</strong>
          </li>
        </ul>
        <div>
          <p v-if="!timeline.length" class="text-sm text-slate-500">{{ t('Әзірге бағалар жоқ.') }}</p>
          <ol v-else class="space-y-2">
            <li v-for="item in timeline" :key="String(item.assessment_id)" class="grid grid-cols-[minmax(0,1fr)_minmax(4rem,1fr)_auto] items-center gap-2 text-xs">
              <span>{{ date.format(calendarDate(String(item.assessment_date))) }} · {{ item.subject_name }}</span>
              <meter v-if="!item.is_absent" class="w-full" :aria-label="String(item.subject_name)" min="0" max="100" :value="Number(item.score)" />
              <strong class="col-start-3" :class="{ 'text-orange-600': item.is_absent }">{{ item.is_absent ? 'НБ' : formatScore(item.score) }}</strong>
            </li>
          </ol>
        </div>
      </div>
    </section>
    <section class="surface overflow-hidden">
      <div class="card-padding border-b border-slate-100"><h3 class="card-title text-slate-900">{{ t('Пәндер бойынша бағалар') }}</h3><p class="mt-1 text-xs text-slate-400">{{ t('Бос бағалар есептелмейді; НБ екі нөл ретінде есептеледі.') }}</p></div>
      <div v-if="gradeList.length" class="table-wrap"><table><thead><tr><th>{{ t('Күні') }}</th><th>{{ t('Пән') }}</th><th>{{ t('Түрі') }}</th><th>{{ t('Оқытушы') }}</th><th>{{ t('Баға') }}</th><th>{{ t('Тапсырма файлы') }}</th></tr></thead><tbody>
        <tr v-for="item in gradeList" :key="String(item.assessment_id)">
          <td><time :datetime="String(item.assessment_date)">{{ date.format(calendarDate(String(item.assessment_date))) }}</time></td><td class="font-semibold text-slate-800">{{ text(item.subject_name) }}</td>
          <td><span class="status-pill">{{ assessmentCategoryLabel(item.assessment_category, item.assessment_slot) }}</span></td>
          <td class="person-name">{{ text(item.teacher_name) }}</td>
          <td><span v-if="item.is_absent" class="font-bold text-orange-600">НБ</span><span v-else-if="item.score != null" class="font-bold" :class="Number(item.score) >= 70 ? 'text-emerald-600' : 'text-orange-600'">{{ formatScore(item.score) }} / 100</span><span v-else class="text-slate-400">{{ t('Бағаланбаған') }}</span></td>
          <td><a v-if="item.document_name" class="text-blue-700 underline" :href="`/api/assessments/${item.assessment_id}/document`">{{ item.document_name }}</a><span v-else>—</span></td>
        </tr>
      </tbody></table></div>
      <div v-else class="grid min-h-44 place-items-center text-sm text-slate-400">{{ t('Әзірге бағалар жоқ.') }}</div>
    </section>
  </DashboardsDashboardDataState>
</template>
