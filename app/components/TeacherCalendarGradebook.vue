<script setup lang="ts">
import { Plus } from '@lucide/vue'

type Row = Record<string, unknown>

const { message: toastMessage, show: showToast } = useToast()
const { locale, t, formatMonthYear, formatDayMonth } = useLocale()
const assignments = ref<Row[]>([])
const gradebook = ref<Row | null>(null)
const loading = ref(true)
const saving = ref(false)
const search = ref('')
const errorMessage = ref('')
const selectedDate = ref('')
const calendarMonth = ref('')
const filters = reactive({ groupId: '', subjectId: '', semesterId: '' })
const gradeInputs = reactive<Record<string, string>>({})
const createOpen = ref(false)
const newAssessment = reactive({ title: '', category: 'daily', slot: '1' })

function asRows(value: unknown): Row[] {
  return Array.isArray(value) ? value as Row[] : []
}

function apiError(error: unknown, fallback: string) {
  if (error instanceof Error) return error.message
  if (error && typeof error === 'object' && 'data' in error) {
    const data = error.data
    if (data && typeof data === 'object' && 'message' in data && typeof data.message === 'string') return data.message
  }
  return fallback
}

function assessmentLabel(assessment: Row) {
  if (assessment.assessment_category === 'midterm') return `${t('Рубежка')} ${assessment.assessment_slot}`
  if (assessment.assessment_category === 'session') return t('Сессия')
  return t('Күнделікті')
}

async function apiFetch<T>(url: string, options: { method?: string; body?: unknown } = {}) {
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
      : t('Сұранысты орындау мүмкін болмады.')
    throw new Error(message)
  }
  return payload as T
}

const groupOptions = computed(() => uniqueOptions('group_id', 'group_name'))
const subjectOptions = computed(() => uniqueOptions('subject_id', 'subject_name', (row) => row.group_id === filters.groupId))
const semesterOptions = computed(() => uniqueOptions(
  'semester_id',
  'academic_year',
  (row) => row.group_id === filters.groupId && row.subject_id === filters.subjectId,
  (row) => `${row.academic_year} · ${row.term}-${t('семестр')} · ${String(row.start_date).slice(0, 10)} – ${String(row.end_date).slice(0, 10)}`
))
const selectedAssignment = computed(() => assignments.value.find((row) =>
  row.group_id === filters.groupId
  && row.subject_id === filters.subjectId
  && row.semester_id === filters.semesterId
))
const selectedGroupSubject = computed(() => gradebook.value?.selectedAssignment as Row | undefined)
const students = computed(() => asRows(gradebook.value?.students)
  .filter((student) => String(student.full_name ?? '').toLocaleLowerCase('kk').includes(search.value.trim().toLocaleLowerCase('kk'))))
const assessments = computed(() => asRows(gradebook.value?.assessments))
const selectedDayAssessments = computed(() => assessments.value.filter((assessment) =>
  String(assessment.assessment_date).slice(0, 10) === selectedDate.value))
const semesterStart = computed(() => selectedGroupSubject.value
  ? String(selectedGroupSubject.value.start_date).slice(0, 10)
  : '')
const semesterEnd = computed(() => selectedGroupSubject.value
  ? String(selectedGroupSubject.value.end_date).slice(0, 10)
  : '')
const monthLabel = computed(() => {
  if (!calendarMonth.value) return ''
  return formatMonthYear(new Date(`${calendarMonth.value}-15T12:00:00`))
})
const calendarCells = computed<Array<{ date: string; day: number } | null>>(() => {
  if (!calendarMonth.value || !semesterStart.value || !semesterEnd.value) return []
  const [year = 0, month = 1] = calendarMonth.value.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const dates: Array<{ date: string; day: number } | null> = Array(firstWeekday).fill(null)
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    dates.push(date < semesterStart.value || date > semesterEnd.value ? null : { date, day })
  }
  return dates
})
const hasAssessmentByDate = computed(() => new Map(
  assessments.value.map((assessment) => {
    const date = String(assessment.assessment_date).slice(0, 10)
    return [date, (assessments.value.filter((item) => String(item.assessment_date).slice(0, 10) === date)).length]
  })
))
const canMovePrevious = computed(() => !!semesterStart.value && calendarMonth.value > semesterStart.value.slice(0, 7))
const canMoveNext = computed(() => !!semesterEnd.value && calendarMonth.value < semesterEnd.value.slice(0, 7))

function uniqueOptions(idKey: string, labelKey: string, predicate: (row: Row) => boolean = () => true, format?: (row: Row) => string) {
  const options = new Map<string, string>()
  for (const row of assignments.value) {
    if (!predicate(row)) continue
    const id = String(row[idKey])
    options.set(id, format ? format(row) : String(row[labelKey]))
  }
  return [...options].map(([value, label]) => ({ value, label }))
}

function setDefaultFilters() {
  const first = assignments.value[0]
  if (!first) return
  filters.groupId = String(first.group_id)
  filters.subjectId = String(first.subject_id)
  filters.semesterId = String(first.semester_id)
}

function updateGroup() {
  filters.subjectId = subjectOptions.value[0]?.value ?? ''
  filters.semesterId = semesterOptions.value[0]?.value ?? ''
  void loadSelectedAssignment()
}

function updateSubject() {
  filters.semesterId = semesterOptions.value[0]?.value ?? ''
  void loadSelectedAssignment()
}

function setMonthForSelection() {
  const start = semesterStart.value
  const end = semesterEnd.value
  if (!start || !end) return
  if (selectedDate.value >= start && selectedDate.value <= end) {
    calendarMonth.value = selectedDate.value.slice(0, 7)
    return
  }
  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  selectedDate.value = todayIso >= start && todayIso <= end ? todayIso : start
  calendarMonth.value = selectedDate.value.slice(0, 7)
}

async function loadSelectedAssignment() {
  const assignment = selectedAssignment.value
  if (!assignment) {
    gradebook.value = null
    return
  }
  loading.value = true
  errorMessage.value = ''
  try {
    const result = await apiFetch<Row>(`/api/teacher/gradebook?assignmentId=${encodeURIComponent(String(assignment.id))}`)
    gradebook.value = result
    for (const student of asRows(result.students)) {
      const grades = student.grades as Record<string, number | string | null> | null
      for (const assessment of asRows(result.assessments)) {
        const key = `${student.id}:${assessment.id}`
        gradeInputs[key] = grades?.[String(assessment.id)] == null ? '' : String(grades[String(assessment.id)])
      }
    }
    setMonthForSelection()
  } catch (error) {
    errorMessage.value = t(apiError(error, 'Журналды ашу мүмкін болмады.'))
  } finally {
    loading.value = false
  }
}

function moveMonth(offset: number) {
  const [year = 0, month = 1] = calendarMonth.value.split('-').map(Number)
  const next = new Date(year, month - 1 + offset, 1)
  calendarMonth.value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`
  if (selectedDate.value.slice(0, 7) !== calendarMonth.value) {
    const firstAvailable = calendarCells.value.find((cell) => cell !== null)
    if (firstAvailable) selectedDate.value = firstAvailable.date
  }
}

async function saveGrade(student: Row, assessment: Row) {
  const key = `${student.id}:${assessment.id}`
  const value = gradeInputs[key]?.trim() ?? ''
  if (value !== '' && value.toLocaleUpperCase('kk') !== 'НБ'
      && (!Number.isFinite(Number(value)) || Number(value) < 0 || Number(value) > 100)) {
    showToast(t('Баға 0 мен 100 аралығында болуы керек.'))
    return
  }
  saving.value = true
  try {
    if (!value) {
      await apiFetch(`/api/teacher/grades/${assessment.id}?studentId=${encodeURIComponent(String(student.id))}`, { method: 'DELETE' })
      showToast(`${student.full_name}: ${t('баға алынып тасталды.')}`)
    } else {
      const isAbsent = value.toLocaleUpperCase('kk') === 'НБ'
      await apiFetch('/api/teacher/grades', {
        method: 'POST',
        body: isAbsent
          ? { studentId: student.id, assessmentId: assessment.id, isAbsent: true }
          : { studentId: student.id, assessmentId: assessment.id, score: Number(value) }
      })
      showToast(`${student.full_name}: ${isAbsent ? 'НБ' : t('баға')} ${t('сақталды.')}`)
    }
    await loadSelectedAssignment()
  } catch (error) {
    showToast(t(apiError(error, 'Бағаны сақтау мүмкін болмады.')))
  } finally {
    saving.value = false
  }
}

async function createAssessment() {
  if (!selectedAssignment.value || !selectedDate.value
      || (newAssessment.category === 'daily' && !newAssessment.title.trim())) return
  saving.value = true
  try {
    await apiFetch('/api/teacher/assessments', {
      method: 'POST',
      body: {
        assignmentId: selectedAssignment.value.id,
        ...(newAssessment.category === 'daily' ? { title: newAssessment.title.trim() } : {}),
        assessmentCategory: newAssessment.category,
        ...(newAssessment.category === 'midterm' ? { assessmentSlot: Number(newAssessment.slot) } : {}),
        assessmentDate: selectedDate.value
      }
    })
    newAssessment.title = ''
    newAssessment.category = 'daily'
    createOpen.value = false
    showToast(t('Бағалау бағаны қосылды.'))
    await loadSelectedAssignment()
  } catch (error) {
    showToast(t(apiError(error, 'Тапсырманы қосу мүмкін болмады.')))
  } finally {
    saving.value = false
  }
}

function formatDay(isoDate: string) {
  return formatDayMonth(new Date(`${isoDate}T12:00:00`))
}

onMounted(async () => {
  loading.value = true
  try {
    const result = await apiFetch<{ assignments: Row[] }>('/api/teacher/gradebook')
    assignments.value = result.assignments
    setDefaultFilters()
    if (assignments.value.length) await loadSelectedAssignment()
  } catch (error) {
    errorMessage.value = t(apiError(error, 'Оқытушы журналын жүктеу мүмкін болмады.'))
  } finally {
    loading.value = false
  }
})
</script>

<template>
  <section class="space-y-5">
    <div v-if="errorMessage" class="surface flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-red-700">
      <span>{{ errorMessage }}</span>
      <button class="btn-secondary" @click="loadSelectedAssignment">{{ t('Қайталау') }}</button>
    </div>
    <div v-else-if="loading && !gradebook" class="surface grid min-h-48 place-items-center text-sm text-slate-400">
      {{ t('Журнал жүктелуде…') }}
    </div>
    <div v-else-if="!assignments.length" class="surface grid min-h-48 place-items-center p-8 text-center">
      <div><p class="font-bold text-slate-800">{{ t('Сізге пәндер бекітілмеген') }}</p><p class="mt-2 text-sm text-slate-500">{{ t('Әкімші сізді топ пен пәнге бекіткеннен кейін журнал ашылады.') }}</p></div>
    </div>
    <template v-else>
      <section class="surface grid gap-3 p-4 sm:grid-cols-3">
        <label class="text-xs font-semibold text-slate-600">{{ t('Топ') }}
          <select v-model="filters.groupId" class="input-field mt-1.5" @change="updateGroup">
            <option v-for="option in groupOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label class="text-xs font-semibold text-slate-600">{{ t('Пән') }}
          <select v-model="filters.subjectId" class="input-field mt-1.5" @change="updateSubject">
            <option v-for="option in subjectOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label class="text-xs font-semibold text-slate-600">{{ t('Семестр') }}
          <select v-model="filters.semesterId" class="input-field mt-1.5" @change="loadSelectedAssignment">
            <option v-for="option in semesterOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
      </section>

      <section class="surface overflow-hidden">
        <div class="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 p-4 md:p-5">
          <div>
            <h3 class="font-bold text-slate-900">{{ selectedGroupSubject?.group_name }}</h3>
            <p class="mt-1 text-xs text-slate-500">{{ selectedGroupSubject?.subject_name }} · {{ selectedGroupSubject?.academic_year }} {{ t('Оқу жылы') }} · {{ selectedGroupSubject?.term }}-{{ t('семестр') }} · {{ selectedGroupSubject?.start_date ? String(selectedGroupSubject.start_date).slice(0, 10) : '' }} – {{ selectedGroupSubject?.end_date ? String(selectedGroupSubject.end_date).slice(0, 10) : '' }} · {{ t('Топтың орташа балы:') }} {{ gradebook?.groupAverage ?? '—' }}</p>
          </div>
          <label class="flex items-center gap-2 text-xs text-slate-500">
            <span>{{ t('Студент іздеу') }}</span>
            <input v-model="search" class="input-field !min-h-9 !w-48" :placeholder="t('Аты-жөні')">
          </label>
        </div>

        <div class="grid gap-5 p-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:p-5">
          <div class="min-w-0">
            <div class="mb-3 flex items-center justify-between">
              <button class="btn-secondary !min-h-9" :disabled="!canMovePrevious" :aria-label="t('Алдыңғы ай')" @click="moveMonth(-1)">←</button>
              <h4 class="text-sm font-bold capitalize text-slate-800">{{ monthLabel }}</h4>
              <button class="btn-secondary !min-h-9" :disabled="!canMoveNext" :aria-label="t('Келесі ай')" @click="moveMonth(1)">→</button>
            </div>
            <div class="grid grid-cols-7 text-center text-[10px] font-bold text-slate-400">
              <span v-for="day in (locale === 'kk' ? ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'] : locale === 'ru' ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'])" :key="day" class="py-2">{{ day }}</span>
            </div>
            <div class="grid grid-cols-7 gap-1">
              <span v-for="(cell, index) in calendarCells" :key="`${cell?.date ?? 'empty'}-${index}`" class="min-h-10">
                <button
                  v-if="cell"
                  class="relative grid h-10 w-full place-items-center rounded-xl text-xs font-semibold transition"
                  :class="selectedDate === cell.date ? 'bg-blue-600 text-white' : 'text-slate-700 hover:bg-blue-50'"
                  @click="selectedDate = cell.date"
                >
                  {{ cell.day }}
                  <span v-if="hasAssessmentByDate.has(cell.date)" class="absolute bottom-1 h-1 w-1 rounded-full" :class="selectedDate === cell.date ? 'bg-white' : 'bg-blue-500'" />
                </button>
              </span>
            </div>
            <p class="mt-3 text-[11px] text-slate-400">{{ t('Көк нүкте — сол күні бағалау бар') }}</p>
          </div>

          <div class="min-w-0">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="text-sm font-bold text-slate-900">{{ t('Семестрлік журнал') }}</h4>
                <p class="mt-1 text-[11px] text-slate-400">{{ t('Күнделікті 40% · Рубежкалар 10% + 10% · Сессия 40% · НБ екі нөл · Бағаны өшіру үшін бос қалдырып ✓ басыңыз') }}</p>
              </div>
              <button class="btn-primary !min-h-9" @click="createOpen = !createOpen"><Plus :size="15" />{{ t('Тапсырма қосу') }}</button>
            </div>

            <form v-if="createOpen" class="mb-4 grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]" @submit.prevent="createAssessment">
              <select v-model="newAssessment.category" class="input-field !min-h-9">
                <option value="daily">{{ t('Күнделікті баға') }}</option>
                <option value="midterm">{{ t('Рубежка') }}</option>
                <option value="session">{{ t('Сессия') }}</option>
              </select>
              <input v-if="newAssessment.category === 'daily'" v-model="newAssessment.title" class="input-field !min-h-9" maxlength="160" :placeholder="t('Күнделікті тапсырма атауы')" required>
              <select v-else-if="newAssessment.category === 'midterm'" v-model="newAssessment.slot" class="input-field !min-h-9">
                <option value="1">{{ t('Рубежка') }} 1 · 10%</option>
                <option value="2">{{ t('Рубежка') }} 2 · 10%</option>
              </select>
              <span v-else class="flex items-center px-3 text-xs font-semibold text-slate-600">{{ t('Сессия') }} · 40%</span>
              <button class="btn-primary !min-h-9" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Қосу') }}</button>
            </form>

            <div v-if="loading" class="grid min-h-40 place-items-center text-sm text-slate-400">{{ t('Күндік журнал жүктелуде…') }}</div>
            <div v-else-if="!assessments.length" class="grid min-h-40 place-items-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-400">
              {{ t('Семестрде тапсырма жоқ. Күнтізбеден күн таңдап, «Тапсырма қосу» арқылы сабақ жасаңыз.') }}
            </div>
            <div v-else-if="!selectedDayAssessments.length" class="grid min-h-40 place-items-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-400">
              {{ t('Бұл күнге тапсырма қойылмаған. Күнтізбеден тапсырмасы бар күнді таңдаңыз немесе осы күнге тапсырма қосыңыз.') }}
            </div>
            <div v-else class="table-wrap max-h-[560px] rounded-xl border border-slate-100">
              <table class="min-w-max">
                <thead class="sticky top-0 z-10">
                  <tr><th class="sticky left-0 z-20 min-w-48 bg-slate-50">{{ t('Студент') }}</th>
                    <th v-for="assessment in selectedDayAssessments" :key="String(assessment.id)" class="min-w-40 gradebook-assessment-header">
                      {{ formatDay(String(assessment.assessment_date).slice(0, 10)) }}
                      <span class="mt-1 block max-w-36 truncate text-[10px] font-semibold normal-case text-slate-700">{{ assessmentLabel(assessment) }}</span>
                      <span class="mt-1 block text-[10px] font-medium normal-case text-slate-500">{{ t('Тапсырма бойынша орташа:') }} {{ assessment.average_score ?? '—' }}</span>
                    </th>
                    <th class="sticky right-0 z-20 min-w-32 bg-slate-50 text-right">{{ t('Қорытынды / 100') }}</th>
                  </tr>
                </thead>
                <tbody>
                  <tr v-for="student in students" :key="String(student.id)">
                    <td class="sticky left-0 z-[1] min-w-48 bg-white font-semibold text-slate-800">{{ student.full_name }}</td>
                    <td v-for="assessment in selectedDayAssessments" :key="String(assessment.id)" class="gradebook-assessment-cell">
                      <div class="flex items-center gap-1.5">
                        <input v-model="gradeInputs[`${student.id}:${assessment.id}`]" type="text" inputmode="decimal" maxlength="6" :placeholder="t('0–100 / НБ')" class="gradebook-score-input w-24 rounded-lg border border-slate-200 px-2 py-1.5 text-xs outline-none focus:border-blue-400" :aria-label="`${student.full_name} ${t('бағасы немесе НБ')}`">
                        <button type="button" class="rounded-lg border border-slate-200 px-2 py-1.5 text-[10px] font-bold text-orange-700 hover:bg-orange-50" :disabled="saving" @click="gradeInputs[`${student.id}:${assessment.id}`] = 'НБ'">НБ</button>
                        <button class="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 text-xs font-bold text-blue-700 hover:bg-blue-100 disabled:opacity-50" :disabled="saving" :title="t('Бағаны сақтау немесе бос ұяшықты сақтау арқылы өшіру')" @click="saveGrade(student, assessment)">✓</button>
                      </div>
                    </td>
                    <td class="sticky right-0 z-[1] min-w-32 bg-white text-right font-bold text-blue-700">{{ student.average_score ?? '—' }}</td>
                  </tr>
                  <tr v-if="!students.length"><td :colspan="selectedDayAssessments.length + 2" class="py-10 text-center text-slate-400">{{ t('Сәйкес студент табылмады.') }}</td></tr>
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </section>
    </template>
    <Transition name="fade">
      <div v-if="toastMessage" class="fixed bottom-5 right-5 z-[60] rounded-xl bg-slate-900 px-4 py-3 text-xs font-semibold text-white shadow-xl">{{ toastMessage }}</div>
    </Transition>
  </section>
</template>

<style scoped>
.fade-enter-active, .fade-leave-active { transition: opacity .16s ease, transform .16s ease; }
.fade-enter-from, .fade-leave-to { opacity: 0; transform: translateY(6px); }
</style>
