<script setup lang="ts">
import { Download, Eye, Search } from '@lucide/vue'
import { assignmentTypeLabels, formatAssessmentTitle } from '~/utils/assignment-display'
import { calendarDate } from '~/utils/calendar-dates'
import { text, type DashboardRow as Row } from '~/utils/dashboard-api'

const props = defineProps<{
  role: 'student' | 'teacher'
  items: Row[]
  loading: boolean
  errorMessage: string
}>()
defineEmits<{ retry: [] }>()
defineSlots<{
  header?: () => unknown
  actions?: (props: { item: Row }) => unknown
}>()

const { t, locale } = useLocale()
const titleId = useId()
const isTeacher = computed(() => props.role === 'teacher')
const selected = ref<Row | null>(null)
const search = ref('')
const subject = ref('')
const semester = ref('')
const type = ref('')
const groupOrStatus = ref('')

const dateFormat = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeZone: 'UTC' }))
const scoreFormat = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
const gradeStatuses = { graded: 'Бағаланғаны', ungraded: 'Бағаланбаған', absent: 'НБ' }

const subjects = computed(() => uniqueLabels('subject_name'))
const groups = computed(() => uniqueLabels('group_name'))
const semesters = computed(() => new Map(props.items.map((item) => [item.semester_id, formatSemester(item)])))
const hasFilters = computed(() => Boolean(search.value.trim() || subject.value || semester.value || type.value || groupOrStatus.value))
const visible = computed(() => {
  const query = search.value.trim().toLocaleLowerCase(locale.value)
  return props.items.filter((item) =>
    (!subject.value || item.subject_name === subject.value) &&
    (!semester.value || String(item.semester_id) === semester.value) &&
    (!type.value || item.assessment_type === type.value) &&
    (!groupOrStatus.value || (isTeacher.value ? item.group_name : gradeStatus(item)) === groupOrStatus.value) &&
    (!query || [displayTitle(item), item.subject_name, item.group_name, item.teacher_name, item.document_name]
      .some((value) => typeof value === 'string' && value.toLocaleLowerCase(locale.value).includes(query)))
  )
})

function uniqueLabels(key: 'subject_name' | 'group_name') {
  const labels = props.items.map((item) => item[key]).filter((label): label is string => typeof label === 'string')
  return [...new Set(labels)].sort((a, b) => a.localeCompare(b, locale.value))
}

function resetFilters() {
  search.value = ''
  subject.value = ''
  semester.value = ''
  type.value = ''
  groupOrStatus.value = ''
}

function displayTitle(item: Row) {
  return isTeacher.value ? formatAssessmentTitle(item.title) : text(item.title)
}

function documentUrl(item: Row) {
  return `/api/assessments/${String(isTeacher.value ? item.id : item.assessment_id)}/document`
}

function formatDate(value: unknown) {
  const date = calendarDate(String(value))
  return Number.isNaN(date.getTime()) ? '—' : dateFormat.value.format(date)
}

function formatSemester(item: Row) {
  return `${text(item.academic_year)} · ${t('Семестр {term}').replace('{term}', text(item.term))}`
}

function gradeStatus(item: Row) {
  if (item.is_absent) return 'absent'
  return item.score == null ? 'ungraded' : 'graded'
}

function displayGrade(item: Row) {
  const status = gradeStatus(item)
  return status === 'graded' ? `${scoreFormat.value.format(Number(item.score))} / 100` : t(gradeStatuses[status])
}

function displayCategory(item: Row) {
  if (item.assessment_category === 'midterm') return `${t('Рубежка')} ${text(item.assessment_slot)}`
  if (item.assessment_category === 'session') return t('Сессия')
  return t('Күнделікті')
}

function displayType(item: Row) {
  const key = String(item.assessment_type)
  return Object.hasOwn(assignmentTypeLabels, key) ? t(assignmentTypeLabels[key as keyof typeof assignmentTypeLabels]) : '—'
}
</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="$emit('retry')">
    <section class="surface overflow-hidden" :aria-labelledby="titleId">
      <div class="card-heading">
        <h2 :id="titleId" class="card-title">{{ t('Тапсырмалар тізімі') }}</h2>
        <div v-if="$slots.header" class="card-actions"><slot name="header" /></div>
      </div>
      <div class="card-controls border-b border-slate-100">
        <div class="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <label class="relative min-w-0 sm:col-span-2 xl:col-span-4">
            <Search :size="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
            <input v-model="search" type="search" class="input-field !pl-10" :aria-label="t('Тапсырма іздеу')" :placeholder="t('Тапсырма іздеу')">
          </label>
          <label class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Пән') }}
            <select v-model="subject" class="input-field mt-2 font-normal">
              <option value="">{{ t('Барлық пәндер') }}</option>
              <option v-for="name in subjects" :key="name" :value="name">{{ name }}</option>
            </select>
          </label>
          <label class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Семестр') }}
            <select v-model="semester" class="input-field mt-2 font-normal">
              <option value="">{{ t('Барлық семестрлер') }}</option>
              <option v-for="[id, label] in semesters" :key="String(id)" :value="String(id)">{{ label }}</option>
            </select>
          </label>
          <label class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Түрі') }}
            <select v-model="type" class="input-field mt-2 font-normal">
              <option value="">{{ t('Барлық түрлер') }}</option>
              <option v-for="(label, value) in assignmentTypeLabels" :key="value" :value="value">{{ t(label) }}</option>
            </select>
          </label>
          <label v-if="isTeacher" class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Топ') }}
            <select v-model="groupOrStatus" class="input-field mt-2 font-normal">
              <option value="">{{ t('Барлық топтар') }}</option>
              <option v-for="name in groups" :key="name" :value="name">{{ name }}</option>
            </select>
          </label>
          <label v-else class="min-w-0 text-xs font-semibold text-slate-600">{{ t('Күйі') }}
            <select v-model="groupOrStatus" class="input-field mt-2 font-normal">
              <option value="">{{ t('Барлық күйлер') }}</option>
              <option v-for="(label, value) in gradeStatuses" :key="value" :value="value">{{ t(label) }}</option>
            </select>
          </label>
        </div>
        <div class="mt-3 flex flex-wrap items-center justify-between gap-2">
          <p role="status" class="text-xs text-slate-500">{{ t('Тапсырмалар') }} · {{ visible.length }}</p>
          <button v-if="hasFilters" type="button" class="btn-secondary" @click="resetFilters">{{ t('Сүзгілерді тазарту') }}</button>
        </div>
      </div>
      <div v-if="visible.length" class="table-wrap" tabindex="0" role="region" :aria-labelledby="titleId">
        <table class="min-w-[670px]">
          <thead>
            <tr>
              <th scope="col">{{ t('Тапсырма') }}</th>
              <th scope="col">{{ t('Пән') }}</th>
              <th scope="col">{{ t(isTeacher ? 'Топ' : 'Оқытушы') }}</th>
              <th scope="col">{{ t('Күні') }}</th>
              <th scope="col">{{ t(isTeacher ? 'Бағалау түрі' : 'Баға') }}</th>
              <th scope="col">{{ t('Әрекет') }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="item in visible" :key="String(isTeacher ? item.id : item.assessment_id)">
              <td class="min-w-36">
                <p class="break-words font-semibold">{{ displayTitle(item) }}</p>
                <a v-if="item.document_name" class="mt-1 block break-all text-xs font-medium text-blue-700 underline" :href="documentUrl(item)">
                  {{ text(item.document_name) }}
                </a>
              </td>
              <td>{{ item.subject_name }}</td>
              <td>{{ isTeacher ? item.group_name : item.teacher_name }}</td>
              <td class="whitespace-nowrap"><time :datetime="String(item.assessment_date)">{{ formatDate(item.assessment_date) }}</time></td>
              <td v-if="isTeacher"><span class="status-pill whitespace-nowrap">{{ displayCategory(item) }}</span></td>
              <td v-else class="whitespace-nowrap" :class="{ 'font-semibold text-orange-700': item.is_absent }">{{ displayGrade(item) }}</td>
              <td>
                <div class="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    class="btn-secondary !min-h-9"
                    :aria-label="`${t('Толығырақ')} · ${displayTitle(item)}`"
                    @click="selected = item"
                  >
                    <Eye :size="16" aria-hidden="true" /> {{ t('Толығырақ') }}
                  </button>
                  <slot name="actions" :item="item" />
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="card-padding text-center text-sm text-slate-500">
        {{ t(hasFilters ? 'Сәйкес тапсырмалар табылмады.' : isTeacher ? 'Әзірге тапсырма жоқ. Жаңа тапсырма қосыңыз.' : 'Тапсырмалар әзірге жоқ.') }}
      </p>
    </section>
  </DashboardsDashboardDataState>

  <UiDashboardDialog v-model="selected" :title="t('Тапсырма мәліметтері')">
    <div v-if="selected">
      <p class="break-words text-lg font-semibold">{{ displayTitle(selected) }}</p>
      <p class="mt-2"><span class="status-pill">{{ displayCategory(selected) }}</span></p>
      <dl class="my-5 grid grid-cols-2 gap-4">
        <div><dt class="text-xs text-slate-500">{{ t('Пән') }}</dt><dd class="mt-1 break-words font-semibold">{{ text(selected.subject_name) }}</dd></div>
        <div>
          <dt class="text-xs text-slate-500">{{ t(isTeacher ? 'Топ' : 'Оқытушы') }}</dt>
          <dd class="mt-1 break-words font-semibold">{{ text(isTeacher ? selected.group_name : selected.teacher_name) }}</dd>
        </div>
        <div><dt class="text-xs text-slate-500">{{ t('Семестр') }}</dt><dd class="mt-1 font-semibold">{{ formatSemester(selected) }}</dd></div>
        <div>
          <dt class="text-xs text-slate-500">{{ t('Өткізу күні') }}</dt>
          <dd class="mt-1 font-semibold"><time :datetime="String(selected.assessment_date)">{{ formatDate(selected.assessment_date) }}</time></dd>
        </div>
        <div><dt class="text-xs text-slate-500">{{ t('Түрі') }}</dt><dd class="mt-1 font-semibold">{{ displayType(selected) }}</dd></div>
        <div v-if="!isTeacher"><dt class="text-xs text-slate-500">{{ t('Баға') }}</dt><dd class="mt-1 font-semibold">{{ displayGrade(selected) }}</dd></div>
      </dl>
      <div class="rounded-xl border border-slate-200 bg-slate-50 p-4">
        <p class="text-xs font-semibold text-slate-600">{{ t('Тапсырма файлы') }}</p>
        <a v-if="selected.document_name" class="mt-2 inline-flex items-start gap-2 break-all font-semibold text-blue-700 underline" :href="documentUrl(selected)">
          <Download :size="16" class="shrink-0" aria-hidden="true" /> {{ text(selected.document_name) }}
        </a>
        <p v-else class="mt-2 text-slate-500">{{ t('Файл тіркелмеген.') }}</p>
      </div>
    </div>
  </UiDashboardDialog>
</template>
