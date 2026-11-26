<script setup lang="ts">
import { Plus } from '@lucide/vue'
import { assessmentDocumentAccept, assessmentRequest } from '~/utils/assessment-document'
import { assignmentTypeLabels, formatAssessmentTitle } from '~/utils/assignment-display'
import { apiFetch, getErrorMessage, text, type DashboardRow as Row } from '~/utils/dashboard-api'
const { t } = useLocale()
const { show: showToast } = useToast()
const saving = ref(false)
const formOpen = ref(false)
const formError = ref('')
const editingId = ref<string | null>(null)
const form = reactive<Record<string, string>>({})
const selectedDocument = ref<File | null>(null)
const currentDocument = ref('')
function chooseDocument(event: Event) {
  selectedDocument.value = (event.target as HTMLInputElement).files?.[0] ?? null
  form.documentName = selectedDocument.value?.name ?? ''
}
const { dirty, capture, mayLeave } = useUnsavedForm(form, formOpen, saving)

function closeForm() {
  if (mayLeave()) formOpen.value = false
}

function openCreate() {
  editingId.value = null
  currentDocument.value = ''
  selectedDocument.value = null
  for (const key of Object.keys(form)) delete form[key]
  form.documentName = ''
  formError.value = ''
  capture()
  formOpen.value = true
}
const { rows, loading, errorMessage, loadPage } = useDashboardData(() => apiFetch<Row>('/api/teacher/assessments'))

const selectedAssignment = computed(() => rows('assignments').find((item) => String(item.id) === form.assignmentId))

async function saveAssessment() {
  if (saving.value) return
  formError.value = ''
  saving.value = true
  try {
    const body = {
      assignmentId: Number(form.assignmentId),
      title: form.title,
      assessmentType: form.assessmentType,
      assessmentDate: form.assessmentDate
    }
    const endpoint: string = `/api/teacher/assessments${editingId.value ? `/${editingId.value}` : ''}`
    const method: 'PATCH' | 'POST' = editingId.value ? 'PATCH' : 'POST'
    await apiFetch(endpoint, {
      method,
      body: assessmentRequest(body, selectedDocument.value)
    })
    formOpen.value = false
    showToast(t(editingId.value ? 'Тапсырма жаңартылды.' : 'Тапсырма қосылды.'))
    await loadPage()
  } catch (error) {
    formError.value = t(getErrorMessage(error, error instanceof Error ? error.message : 'Тапсырма сақталмады.'))
  } finally {
    saving.value = false
  }
}

function openAssessmentEdit(row: Row) {
  editingId.value = String(row.id)
  currentDocument.value = typeof row.document_name === 'string' ? row.document_name : ''
  selectedDocument.value = null
  Object.assign(form, {
    assignmentId: String(row.assignment_id),
    title: formatAssessmentTitle(row.title),
    assessmentType: text(row.assessment_type),
    assessmentDate: String(row.assessment_date).slice(0, 10),
    documentName: ''
  })
  formError.value = ''
  capture()
  formOpen.value = true
}

async function removeAssessment(row: Row) {
  if (!confirm(t('Осы бағалау бағанындағы студенттердің бағаларын тазартасыз ба? Күн мен бағалау журналда қалады.'))) return
  try {
    const result = await apiFetch<{ clearedGrades: number }>(`/api/teacher/assessments/${row.id}`, { method: 'DELETE' })
    showToast(`${result.clearedGrades} ${t('баға тазартылды. Бағалау журналда сақталды.')}`)
    await loadPage()
  } catch (error) {
    showToast(t(getErrorMessage(error, 'Бағаларды тазарту мүмкін болмады.')))
  }
}
</script>

<template>
  <AssignmentsAssignmentList role="teacher" :items="rows()" :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <template #header>
      <button type="button" class="btn-primary" @click="openCreate">
        <Plus :size="16" class="shrink-0" aria-hidden="true" /> {{ t('Тапсырма қосу') }}
      </button>
    </template>
    <template #actions="{ item }">
      <button type="button" class="btn-secondary !min-h-9" @click="openAssessmentEdit(item)">{{ t('Өңдеу') }}</button>
      <button type="button" class="control-text text-red-600" @click="removeAssessment(item)">{{ t('Бағаларды тазарту') }}</button>
    </template>
  </AssignmentsAssignmentList>
  <UiDashboardDialog :model-value="formOpen" @update:model-value="closeForm" :title="t(editingId ? 'Тапсырманы өңдеу' : 'Тапсырма қосу')">
    <form class="space-y-4" @submit.prevent="saveAssessment">
      <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Топ / пән') }}</span><select v-model="form.assignmentId" class="input-field" :disabled="!!editingId" required><option value="" disabled>{{ t('Таңдаңыз') }}</option><option v-for="item in rows('assignments')" :key="String(item.id)" :value="String(item.id)">{{ item.group_name }} · {{ item.subject_name }} · {{ item.academic_year }} / {{ item.term }}</option></select></label>
      <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Тапсырма атауы') }}</span><input v-model="form.title" class="input-field" maxlength="160" required></label>
      <div class="grid gap-4 sm:grid-cols-2">
        <label class="block">
          <span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Түрі') }}</span>
          <select v-model="form.assessmentType" class="input-field" required>
            <option v-for="(label, value) in assignmentTypeLabels" :key="value" :value="value">{{ t(label) }}</option>
          </select>
        </label>
        <label class="block"><span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Өткізу күні') }}</span><input v-model="form.assessmentDate" type="date" class="input-field" :min="editingId ? undefined : String(selectedAssignment?.start_date ?? '')" :max="editingId ? undefined : String(selectedAssignment?.end_date ?? '')" required></label>
      </div>
      <label class="block">
        <span class="mb-1.5 block text-xs font-semibold text-slate-600">{{ t('Тапсырма файлы (DOC, DOCX, PDF · 8 МБ)') }}</span>
        <input type="file" class="input-field" :accept="assessmentDocumentAccept" @change="chooseDocument">
      </label>
      <a v-if="currentDocument" class="block text-xs text-blue-700 underline" :href="`/api/assessments/${editingId}/document`">{{ currentDocument }}</a>
      <p v-if="formError" role="alert" class="rounded-lg bg-red-50 p-3 text-sm text-red-700">{{ formError }}</p>
      <p v-if="dirty" role="status" class="text-xs text-slate-500">{{ t('Сақталмаған өзгерістер') }}</p>
      <div class="flex justify-end gap-2 pt-2"><button type="button" class="btn-secondary" :disabled="saving" @click="closeForm">{{ t('Болдырмау') }}</button><button class="btn-primary" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Сақтау') }}</button></div>
    </form>
  </UiDashboardDialog>
</template>
