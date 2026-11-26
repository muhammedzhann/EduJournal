<script setup lang="ts">
import { GRADE_SCORE_MESSAGE, MAX_GRADE_SCORE, MIN_GRADE_SCORE, parseGradeScore } from '#shared/constants/grade-scores'
import type { DashboardRow as Row } from '~/utils/dashboard-api'

const props = defineProps<{
  students: Row[]
  assessments: Row[]
  gradeInputs: Record<string, string>
  saving: boolean
}>()
const emit = defineEmits<{
  changeScore: [student: Row, assessment: Row, value: string]
  saveScore: [student: Row, assessment: Row]
}>()

const { t, formatDayMonth } = useLocale()
const { show: showToast } = useToast()

function currentGrade(student: Row, assessment: Row) {
  return props.gradeInputs[`${student.id}:${assessment.id}`] ?? ''
}

function enterScore(event: Event, student: Row, assessment: Row) {
  if (!(event.target instanceof HTMLInputElement)) return
  const input = event.target
  const value = input.value
  const score = /^\d+[.,]$/.test(value) ? value.slice(0, -1) : value
  if (value && parseGradeScore(score) === null) {
    input.value = currentGrade(student, assessment)
    showToast(t(GRADE_SCORE_MESSAGE))
    return
  }
  emit('changeScore', student, assessment, value)
}

function selectAbsence(event: Event, student: Row, assessment: Row) {
  if (currentGrade(student, assessment) === 'НБ' && event.target instanceof HTMLInputElement) {
    event.target.select()
  }
}

function clearAbsence(event: KeyboardEvent, student: Row, assessment: Row) {
  if (currentGrade(student, assessment) !== 'НБ') return
  event.preventDefault()
  emit('changeScore', student, assessment, '')
}

function assessmentLabel(assessment: Row) {
  if (assessment.assessment_category === 'midterm') return `${t('Рубежка')} ${assessment.assessment_slot}`
  if (assessment.assessment_category === 'session') return t('Сессия')
  return t('Күнделікті')
}

function moveCell(event: KeyboardEvent, rowOffset: number, columnOffset: number) {
  if (!(event.currentTarget instanceof HTMLInputElement)) return
  const cell = event.currentTarget.closest('td')
  const row = cell?.parentElement
  if (!cell || !(row instanceof HTMLTableRowElement)) return
  const targetRow = rowOffset === 0 ? row : rowOffset < 0 ? row.previousElementSibling : row.nextElementSibling
  if (!(targetRow instanceof HTMLTableRowElement)) return
  const input = targetRow.cells[cell.cellIndex + columnOffset]?.querySelector('input')
  if (!input) return
  event.preventDefault()
  input.focus()
}

function formatDay(isoDate: string) {
  return formatDayMonth(new Date(`${isoDate}T12:00:00`))
}
</script>

<template>
  <div class="table-wrap max-h-[560px] rounded-xl border border-slate-100">
    <table class="min-w-max">
      <thead class="sticky top-0 z-10">
        <tr><th class="sticky left-0 z-20 min-w-48 bg-slate-50">{{ t('Студент') }}</th>
          <th v-for="assessment in assessments" :key="String(assessment.id)" class="min-w-40 gradebook-assessment-header">
            {{ formatDay(String(assessment.assessment_date).slice(0, 10)) }}
            <span class="mt-1 block max-w-36 truncate text-xs font-semibold normal-case text-slate-700">{{ assessmentLabel(assessment) }}</span>
            <span class="mt-1 block text-xs font-medium normal-case text-slate-500">{{ t('Тапсырма бойынша орташа:') }} {{ assessment.average_score ?? '—' }}</span>
          </th>
          <th class="sticky right-0 z-20 min-w-32 bg-slate-50 text-right">{{ t('Қорытынды / 100') }}</th>
        </tr>
      </thead>
      <tbody>
        <tr v-for="student in students" :key="String(student.id)">
          <td class="sticky left-0 z-[1] min-w-48 bg-white person-name text-slate-800">{{ student.full_name }}</td>
          <td v-for="assessment in assessments" :key="String(assessment.id)" class="gradebook-assessment-cell">
            <div class="flex items-center gap-1.5">
              <input
                :value="currentGrade(student, assessment)"
                @input="enterScore($event, student, assessment)"
                @focus="selectAbsence($event, student, assessment)"
                @click="selectAbsence($event, student, assessment)"
                type="text"
                inputmode="decimal"
                :readonly="saving"
                :placeholder="`${MIN_GRADE_SCORE}–${MAX_GRADE_SCORE}`"
                class="gradebook-score-input w-24 rounded-lg border border-slate-200 px-2 py-2 focus:border-blue-400"
                :class="{ 'gradebook-absence font-semibold': currentGrade(student, assessment) === 'НБ' }"
                :aria-label="`${student.full_name} · ${assessmentLabel(assessment)} · ${t('Баға')} (${MIN_GRADE_SCORE}–${MAX_GRADE_SCORE})`"
                @keydown.delete="clearAbsence($event, student, assessment)"
                @keydown.enter.prevent="$emit('saveScore', student, assessment)"
                @keydown.up="moveCell($event, -1, 0)"
                @keydown.down="moveCell($event, 1, 0)"
                @keydown.alt.left="moveCell($event, 0, -1)"
                @keydown.alt.right="moveCell($event, 0, 1)"
              >
              <button
                type="button"
                class="rounded-lg border border-slate-200 control-text px-2 py-2 text-orange-700 hover:bg-orange-50"
                :class="{ 'bg-orange-100': currentGrade(student, assessment) === 'НБ' }"
                :aria-pressed="currentGrade(student, assessment) === 'НБ'"
                :disabled="saving"
                @click="emit('changeScore', student, assessment, currentGrade(student, assessment) === 'НБ' ? '' : 'НБ')"
              >НБ</button>
              <button type="button" class="grid h-8 w-8 place-items-center rounded-lg bg-blue-50 control-text text-blue-700 hover:bg-blue-100 disabled:opacity-50" :disabled="saving" :aria-label="t('Бағаны сақтау немесе бос ұяшықты сақтау арқылы өшіру')" @click="$emit('saveScore', student, assessment)">✓</button>
            </div>
          </td>
          <td class="sticky right-0 z-[1] min-w-32 bg-white text-right font-bold text-blue-700">{{ student.average_score ?? '—' }}</td>
        </tr>
        <tr v-if="!students.length"><td :colspan="assessments.length + 2" class="py-10 text-center text-slate-400">{{ t('Сәйкес студент табылмады.') }}</td></tr>
      </tbody>
    </table>
  </div>
</template>

<style scoped>
.gradebook-absence { color: var(--warning); }
</style>
