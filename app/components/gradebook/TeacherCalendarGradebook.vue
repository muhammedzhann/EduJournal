<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { GRADE_SCORE_MESSAGE, parseGradeScore } from '#shared/constants/grade-scores'
import { localCalendarKey } from '~/utils/calendar-dates'
import { academicDay } from '~/utils/academic-calendar'
import { assessmentDocumentAccept, assessmentRequest } from '~/utils/assessment-document'
import { apiFetch, getErrorMessage, type DashboardRow as Row } from '~/utils/dashboard-api'

const { show: showToast } = useToast()
const { locale, t, formatMonthYear } = useLocale()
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
const savedGrades = reactive<Record<string, string>>({})
let requestedAssignment = 0
let loadedAssignmentId = ''

const createOpen = ref(false)
const selectedDocument = ref<File | null>(null)
const newAssessment = reactive({ title: '', category: 'daily', slot: '1' })

function asRows(value: unknown): Row[] {
  return Array.isArray(value) ? value as Row[] : []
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
  .filter((student) => String(student.full_name ?? '').toLocaleLowerCase(locale.value).includes(search.value.trim().toLocaleLowerCase(locale.value))))
const assessments = computed(() => asRows(gradebook.value?.assessments))
const selectedDayAssessments = computed(() => assessments.value.filter((assessment) =>
  String(assessment.assessment_date).slice(0, 10) === selectedDate.value))
const semesterStart = computed(() => selectedGroupSubject.value
  ? String(selectedGroupSubject.value.start_date).slice(0, 10)
  : '')
const teachingEnd = computed(() => String(selectedGroupSubject.value?.end_date ?? ''))
const sessionEnd = computed(() => String(selectedGroupSubject.value?.session_end_date ?? ''))
const semesterEnd = computed(() => sessionEnd.value || teachingEnd.value)
const selectedDayPeriod = computed(() => sessionEnd.value
  ? academicDay(selectedDate.value, semesterStart.value, teachingEnd.value)
  : null)
const outsideSemester = computed(() => selectedDate.value < semesterStart.value || selectedDate.value > semesterEnd.value)
const archivedDates = computed(() => [...new Set(assessments.value
  .map((assessment) => String(assessment.assessment_date))
  .filter((date) => date < semesterStart.value || date > semesterEnd.value))].sort())
const offersSession = computed(() => !sessionEnd.value || selectedDayPeriod.value?.category === 'session')
const offersTeaching = computed(() => !sessionEnd.value || selectedDayPeriod.value?.category !== 'session')
const offersMidterm = computed(() => !sessionEnd.value || selectedDayPeriod.value?.category === 'midterm')

watch([createOpen, selectedDayPeriod], ([open, period]) => {
  if (!open || !sessionEnd.value) return
  newAssessment.category = period?.category ?? 'daily'
  newAssessment.slot = period?.slot ?? '1'
})

function chooseDocument(event: Event) {
  selectedDocument.value = (event.target as HTMLInputElement).files?.[0] ?? null
}
watch(createOpen, (open) => { if (!open) selectedDocument.value = null })
const monthLabel = computed(() => {
  if (!calendarMonth.value) return ''
  return formatMonthYear(new Date(`${calendarMonth.value}-15T12:00:00`))
})
const calendarCells = computed<Array<{ date: string; day: number; label?: string } | null>>(() => {
  if (!calendarMonth.value || !semesterStart.value || !semesterEnd.value) return []
  const [year = 0, month = 1] = calendarMonth.value.split('-').map(Number)
  const daysInMonth = new Date(year, month, 0).getDate()
  const firstWeekday = (new Date(year, month - 1, 1).getDay() + 6) % 7
  const dates: Array<{ date: string; day: number; label?: string } | null> = Array(firstWeekday).fill(null)
  for (let day = 1; day <= daysInMonth; day++) {
    const date = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    dates.push(date < semesterStart.value || date > semesterEnd.value ? null : { date, day, label: sessionEnd.value ? academicDay(date, semesterStart.value, teachingEnd.value)?.label : undefined })
  }
  return dates
})
const hasAssessmentByDate = computed(() => new Set(
  assessments.value.map((assessment) => String(assessment.assessment_date).slice(0, 10))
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
  const today = localCalendarKey(new Date())
  const first = assignments.value.find((assignment) =>
    String(assignment.start_date) <= today &&
    today <= String(assignment.session_end_date ?? assignment.end_date)) ?? assignments.value[0]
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
  const todayIso = localCalendarKey(new Date())
  selectedDate.value = todayIso >= start && todayIso <= end ? todayIso : start
  calendarMonth.value = selectedDate.value.slice(0, 7)
}

async function loadSelectedAssignment() {
  const request = ++requestedAssignment
  const assignment = selectedAssignment.value
  errorMessage.value = ''
  if (!assignment) {
    gradebook.value = null
    loading.value = false
    return
  }
  loading.value = true
  try {
    const result = await apiFetch<Row>(`/api/teacher/gradebook?assignmentId=${encodeURIComponent(String(assignment.id))}`)
    if (request !== requestedAssignment) return
    const sameAssignment = loadedAssignmentId === String(assignment.id)
    if (!sameAssignment) {
      for (const key of Object.keys(gradeInputs)) delete gradeInputs[key]
      for (const key of Object.keys(savedGrades)) delete savedGrades[key]
    }
    gradebook.value = result
    loadedAssignmentId = String(assignment.id)
    for (const student of asRows(result.students)) {
      const grades = student.grades as Record<string, number | string | null> | null
      for (const assessment of asRows(result.assessments)) {
        const key = `${student.id}:${assessment.id}`
        const grade = grades?.[String(assessment.id)]
        if (!sameAssignment || gradeInputs[key] === savedGrades[key]) {
          gradeInputs[key] = grade == null ? '' : String(grade)
        }
        savedGrades[key] = grade == null ? '' : String(grade)
      }
    }
    setMonthForSelection()
  } catch (error) {
    if (request === requestedAssignment) errorMessage.value = t(getErrorMessage(error, 'Журналды ашу мүмкін болмады.'))
  } finally {
    if (request === requestedAssignment) loading.value = false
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

function updateScore(student: Row, assessment: Row, value: string) {
  if (!saving.value) gradeInputs[`${student.id}:${assessment.id}`] = value
}

async function saveGrade(student: Row, assessment: Row) {
  if (saving.value || loading.value) return
  const key = `${student.id}:${assessment.id}`
  const value = gradeInputs[key] ?? ''
  if (value === savedGrades[key]) return
  const isAbsent = value === 'НБ'
  const score = isAbsent ? null : parseGradeScore(value)
  if (!value && !confirm(t('Осы бағаны өшіресіз бе?'))) return
  if (value && !isAbsent && score === null) {
    showToast(t(GRADE_SCORE_MESSAGE))
    return
  }
  saving.value = true
  try {
    if (!value) {
      await apiFetch(`/api/teacher/grades/${assessment.id}?studentId=${encodeURIComponent(String(student.id))}`, { method: 'DELETE' })
      showToast(`${student.full_name}: ${t('баға алынып тасталды.')}`)
    } else {
      await apiFetch('/api/teacher/grades', {
        method: 'POST',
        body: isAbsent
          ? { studentId: student.id, assessmentId: assessment.id, isAbsent: true }
          : { studentId: student.id, assessmentId: assessment.id, score }
      })
      showToast(`${student.full_name}: ${isAbsent ? 'НБ' : t('баға')} ${t('сақталды.')}`)
    }
    gradeInputs[key] = isAbsent ? 'НБ' : score === null ? '' : String(score)
    savedGrades[key] = gradeInputs[key]
    await loadSelectedAssignment()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Бағаны сақтау мүмкін болмады.')))
  } finally {
    saving.value = false
  }
}

async function createAssessment() {
  if (saving.value || loading.value || !selectedAssignment.value || !selectedDate.value
      || (newAssessment.category === 'daily' && !newAssessment.title.trim())) return
  saving.value = true
  try {
    await apiFetch('/api/teacher/assessments', {
      method: 'POST',
      body: assessmentRequest({
        assignmentId: selectedAssignment.value.id,
        ...(newAssessment.category === 'daily' ? { title: newAssessment.title.trim() } : {}),
        assessmentCategory: newAssessment.category,
        ...(newAssessment.category === 'midterm' ? { assessmentSlot: Number(newAssessment.slot) } : {}),
        assessmentDate: selectedDate.value
      }, newAssessment.category === 'daily' ? selectedDocument.value : null)
    })
    newAssessment.title = ''
    newAssessment.category = 'daily'
    createOpen.value = false
    showToast(t('Бағалау бағаны қосылды.'))
    await loadSelectedAssignment()
  } catch (error) {
    showToast(t(getErrorMessage(error, error instanceof Error ? error.message : 'Тапсырманы қосу мүмкін болмады.')))
  } finally {
    saving.value = false
  }
}

async function loadAssignments() {
  errorMessage.value = ''
  loading.value = true
  try {
    const result = await apiFetch<{ assignments: Row[] }>('/api/teacher/gradebook')
    assignments.value = result.assignments
    if (!filters.groupId) setDefaultFilters()
    if (assignments.value.length) await loadSelectedAssignment()
  } catch (error) {
    errorMessage.value = t(getErrorMessage(error, 'Оқытушы журналын жүктеу мүмкін болмады.'))
  } finally {
    loading.value = false
  }
}

onMounted(loadAssignments)
</script>

<template>
  <section class="space-y-5">
    <div v-if="errorMessage" class="surface flex flex-wrap items-center justify-between gap-3 p-5 text-sm text-red-700">
      <span>{{ errorMessage }}</span>
      <button class="btn-secondary" @click="assignments.length ? loadSelectedAssignment() : loadAssignments()">{{ t('Қайталау') }}</button>
    </div>
    <div v-else-if="loading && !gradebook" class="surface grid min-h-48 place-items-center text-sm text-slate-400">
      {{ t('Журнал жүктелуде…') }}
    </div>
    <div v-else-if="!assignments.length" class="surface grid min-h-48 place-items-center p-8 text-center">
      <div><p class="font-bold text-slate-800">{{ t('Сізге пәндер бекітілмеген') }}</p><p class="mt-2 text-sm text-slate-500">{{ t('Әкімші сізді топ пен пәнге бекіткеннен кейін журнал ашылады.') }}</p></div>
    </div>
    <template v-else>
      <section class="surface card-padding grid gap-4 sm:grid-cols-3">
        <label class="text-xs font-semibold text-slate-600">{{ t('Топ') }}
          <select v-model="filters.groupId" class="input-field mt-1.5" :disabled="saving" @change="updateGroup">
            <option v-for="option in groupOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label class="text-xs font-semibold text-slate-600">{{ t('Пән') }}
          <select v-model="filters.subjectId" class="input-field mt-1.5" :disabled="saving" @change="updateSubject">
            <option v-for="option in subjectOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
        <label class="text-xs font-semibold text-slate-600">{{ t('Семестр') }}
          <select v-model="filters.semesterId" class="input-field mt-1.5" :disabled="saving" @change="loadSelectedAssignment">
            <option v-for="option in semesterOptions" :key="option.value" :value="option.value">{{ option.label }}</option>
          </select>
        </label>
      </section>

      <section class="surface overflow-hidden">
        <div class="card-heading border-b border-slate-100">
          <div>
            <h3 class="card-title text-slate-900">{{ selectedGroupSubject?.group_name }}</h3>
            <p class="mt-1 text-xs text-slate-500">{{ selectedGroupSubject?.subject_name }} · {{ selectedGroupSubject?.academic_year }} {{ t('Оқу жылы') }} · {{ selectedGroupSubject?.term }}-{{ t('семестр') }} · {{ selectedGroupSubject?.start_date ? String(selectedGroupSubject.start_date).slice(0, 10) : '' }} – {{ selectedGroupSubject?.end_date ? String(selectedGroupSubject.end_date).slice(0, 10) : '' }} · {{ t('Топтың орташа балы:') }} {{ gradebook?.groupAverage ?? '—' }}</p>
          </div>
          <label class="flex max-w-full flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{{ t('Студент іздеу') }}</span>
            <input v-model="search" class="input-field !min-h-9 !w-48 max-w-full" :placeholder="t('Аты-жөні')">
          </label>
        </div>

        <div class="card-padding grid gap-5 lg:grid-cols-[300px_minmax(0,1fr)]">
          <div class="min-w-0">
            <div class="mb-3 flex items-center justify-between">
              <button class="btn-secondary !min-h-9" :disabled="!canMovePrevious" :aria-label="t('Алдыңғы ай')" @click="moveMonth(-1)">←</button>
              <h4 class="control-text capitalize text-slate-800">{{ monthLabel }}</h4>
              <button class="btn-secondary !min-h-9" :disabled="!canMoveNext" :aria-label="t('Келесі ай')" @click="moveMonth(1)">→</button>
            </div>
            <div class="grid grid-cols-7 text-center text-xs font-bold text-slate-400">
              <span v-for="day in (locale === 'kk' ? ['Дс', 'Сс', 'Ср', 'Бс', 'Жм', 'Сб', 'Жс'] : locale === 'ru' ? ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'] : ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'])" :key="day" class="py-2">{{ day }}</span>
            </div>
            <div class="grid grid-cols-7 gap-1">
              <span v-for="(cell, index) in calendarCells" :key="`${cell?.date ?? 'empty'}-${index}`" class="min-h-10">
                <button
                  v-if="cell"
                  class="relative grid h-10 w-full place-items-center rounded-xl control-text transition"
                  :aria-pressed="selectedDate === cell.date"
                  :title="cell.label ? t(cell.label) : undefined"
                  :class="selectedDate === cell.date ? 'bg-blue-600 text-white' : (cell.label ? 'bg-amber-100 text-slate-800' : 'text-slate-700 hover:bg-blue-50')"
                  @click="selectedDate = cell.date"
                >
                  {{ cell.day }}
                  <span v-if="hasAssessmentByDate.has(cell.date)" class="absolute bottom-1 h-1 w-1 rounded-full" :class="selectedDate === cell.date ? 'bg-white' : 'bg-blue-500'" />
                </button>
              </span>
            </div>
            <p class="mt-3 text-xs text-slate-400">{{ t('Көк нүкте — сол күні бағалау бар') }}</p>
            <p v-if="selectedDayPeriod && !outsideSemester" class="mt-2 text-xs font-semibold text-slate-700">{{ t(selectedDayPeriod.label) }}</p>
            <label v-if="archivedDates.length" class="mt-3 block text-xs font-semibold text-slate-600">
              {{ t('Журналдағы бұрынғы күндер') }}
              <select class="input-field mt-1" :value="outsideSemester ? selectedDate : ''" @change="selectedDate = ($event.target as HTMLSelectElement).value; createOpen = false">
                <option value="" disabled>{{ t('Таңдаңыз') }}</option>
                <option v-for="date in archivedDates" :key="date" :value="date">{{ date }}</option>
              </select>
            </label>
          </div>

          <div class="min-w-0">
            <div class="mb-3 flex flex-wrap items-center justify-between gap-3">
              <div>
                <h4 class="card-title text-slate-900">{{ t('Семестрлік журнал') }}</h4>
                <p class="mt-1 text-xs text-slate-400">{{ t('Күнделікті 40% · Рубежкалар 10% + 10% · Сессия 40% · НБ екі нөл · Бағаны өшіру үшін бос қалдырып ✓ басыңыз') }}</p>
              </div>
              <button class="btn-primary" :disabled="loading || saving || outsideSemester" @click="createOpen = !createOpen"><Plus :size="15" />{{ t('Тапсырма қосу') }}</button>
            </div>

            <form v-if="createOpen" class="mb-4 grid gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-[minmax(0,1fr)_auto_auto]" @submit.prevent="createAssessment">
              <select v-model="newAssessment.category" class="input-field !min-h-9">
                <option v-if="offersTeaching" value="daily">{{ t('Күнделікті баға') }}</option>
                <option v-if="offersMidterm" value="midterm">{{ t('Рубежка') }}</option>
                <option v-if="offersSession" value="session">{{ t('Сессия') }}</option>
              </select>
              <input v-if="newAssessment.category === 'daily'" v-model="newAssessment.title" class="input-field !min-h-9" maxlength="160" :placeholder="t('Күнделікті тапсырма атауы')" required>
              <select v-else-if="newAssessment.category === 'midterm'" v-model="newAssessment.slot" class="input-field !min-h-9">
                <option v-if="!sessionEnd || selectedDayPeriod?.slot === '1'" value="1">{{ t('Рубежка') }} 1 · 10%</option>
                <option v-if="!sessionEnd || selectedDayPeriod?.slot === '2'" value="2">{{ t('Рубежка') }} 2 · 10%</option>
              </select>
              <span v-else class="flex items-center px-3 text-xs font-semibold text-slate-600">{{ t('Сессия') }} · 40%</span>
              <label v-if="newAssessment.category === 'daily'" class="text-xs text-slate-600 sm:col-span-full">
                {{ t('Тапсырма файлы (DOC, DOCX, PDF · 8 МБ)') }}
                <input type="file" class="input-field mt-1" :accept="assessmentDocumentAccept" @change="chooseDocument">
              </label>
              <button class="btn-primary !min-h-9" :disabled="loading || saving">{{ t(saving ? 'Сақталуда…' : 'Қосу') }}</button>
            </form>

            <div v-if="loading && !saving" class="grid min-h-40 place-items-center text-sm text-slate-400">{{ t('Күндік журнал жүктелуде…') }}</div>
            <div v-else-if="!assessments.length" class="grid min-h-40 place-items-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-400">
              {{ t('Семестрде тапсырма жоқ. Күнтізбеден күн таңдап, «Тапсырма қосу» арқылы сабақ жасаңыз.') }}
            </div>
            <div v-else-if="!selectedDayAssessments.length" class="grid min-h-40 place-items-center rounded-xl bg-slate-50 px-5 text-center text-sm text-slate-400">
              {{ t('Бұл күнге тапсырма қойылмаған. Күнтізбеден тапсырмасы бар күнді таңдаңыз немесе осы күнге тапсырма қосыңыз.') }}
            </div>
            <GradebookGradeGrid
              v-else
              :students="students"
              :assessments="selectedDayAssessments"
              :grade-inputs="gradeInputs"
              :saving="saving"
              @change-score="updateScore"
              @save-score="saveGrade"
            />
          </div>
        </div>
      </section>
    </template>
  </section>
</template>
