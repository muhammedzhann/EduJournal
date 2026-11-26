<script setup lang="ts">
import { Download, Eye, FileText, FileUp, Search, Trash2 } from '@lucide/vue'
import { documentCategories, documentCategoryLabels, teacherDocumentCategories, type DocumentEntry, type DocumentStudent, type DocumentTeacher } from '#shared/types/admin-documents'
import { assessmentDocumentAccept, documentUpload } from '~/utils/assessment-document'
import { apiFetch, getErrorMessage } from '~/utils/dashboard-api'

const props = withDefaults(defineProps<{ role?: 'admin' | 'teacher' }>(), { role: 'admin' })
const endpoint = computed(() => `/api/${props.role}/documents`)
const categories = computed(() => props.role === 'teacher' ? teacherDocumentCategories : documentCategories)
const { t, locale } = useLocale()
const { show: showToast } = useToast()
const { data, pending, error, refresh } = await useFetch<{
  items: DocumentEntry[]
  students: DocumentStudent[]
  teachers?: DocumentTeacher[]
}>(endpoint)
const filterCategories = computed(() => [...new Set([...categories.value, ...(data.value?.items ?? []).map((item) => item.category)])])
const loadError = computed(() => error.value ? getErrorMessage(error.value, 'Ақпаратты жүктеу мүмкін болмады') : '')
const search = ref('')
const category = ref('')
const selected = ref<DocumentEntry | null>(null)
const sharedTeacherIds = ref<string[]>([])
const sharing = ref(false)
const sharingError = ref('')
const deleting = ref(false)
const mutationError = ref('')
const visible = computed(() => {
  const needle = search.value.trim().toLocaleLowerCase(locale.value)
  return (data.value?.items ?? []).filter((item) =>
    (!category.value || item.category === category.value) &&
    [item.file_name, item.description, item.student_name].some((value) =>
      (value ?? '').toLocaleLowerCase(locale.value).includes(needle)))
})

const formOpen = ref(false)
const saving = ref(false)
const formError = ref('')
const file = shallowRef<File | null>(null)
const form = reactive({ category: 'academic', description: '', studentId: '', fileName: '' })
const { capture, mayLeave } = useUnsavedForm(form, formOpen, saving)

function openUpload() {
  Object.assign(form, { category: 'academic', description: '', studentId: '', fileName: '' })
  file.value = null
  formError.value = ''
  capture()
  formOpen.value = true
}

function chooseFile(event: Event) {
  file.value = (event.target as HTMLInputElement).files?.[0] ?? null
  form.fileName = file.value?.name ?? ''
}

function closeUpload() {
  if (mayLeave()) formOpen.value = false
}

async function upload() {
  if (saving.value || !file.value) return
  saving.value = true
  formError.value = ''
  try {
    const body = documentUpload({
      category: form.category, description: form.description, studentId: form.studentId || null
    }, file.value)
    await apiFetch(endpoint.value, { method: 'POST', body })
    formOpen.value = false
    showToast(t('Құжат жүктелді.'))
    await refresh()
  } catch (failure) {
    formError.value = getErrorMessage(failure, failure instanceof Error ? failure.message : 'Құжат жүктелмеді.')
  } finally {
    saving.value = false
  }
}

async function remove(document: DocumentEntry) {
  if (!canRemove(document) || deleting.value || !confirm(`${document.file_name}\n${t('Құжатты өшіресіз бе?')}`)) return
  deleting.value = true
  mutationError.value = ''
  try {
    await apiFetch(documentUrl(document), { method: 'DELETE' })
    showToast(t('Жазба өшірілді.'))
    await refresh()
  } catch (failure) {
    mutationError.value = getErrorMessage(failure, 'Құжат өшірілмеді.')
  } finally {
    deleting.value = false
  }
}

function fileInfo(item: DocumentEntry) {
  const size = (item.byte_size / 1024).toFixed(1)
  return `${item.file_name.split('.').at(-1)?.toUpperCase()} · ${size} KB`
}

function documentUrl(item: DocumentEntry) {
  if (item.source === 'assessment') return `/api/assessments/${item.id}/document`
  if (item.source === 'shared') return `/api/teacher/documents/shared/${item.id}`
  return `${endpoint.value}/${item.id}`
}

function canRemove(item: DocumentEntry) {
  return item.source !== 'assessment' && item.source !== 'shared'
}

function openDetails(item: DocumentEntry) {
  selected.value = item
  sharingError.value = ''
  const activeTeachers = new Set(data.value?.teachers?.map(({ id }) => id))
  sharedTeacherIds.value = (item.shared_teacher_ids ?? []).filter((id) => activeTeachers.has(id))
}

async function saveSharing() {
  if (!selected.value?.can_share || sharing.value) return
  sharing.value = true
  sharingError.value = ''
  try {
    await apiFetch(`${documentUrl(selected.value)}/sharing`, { method: 'PATCH', body: { teacherIds: sharedTeacherIds.value } })
    showToast(t('Өзгерістер сақталды.'))
    await refresh()
  } catch (error) {
    sharingError.value = getErrorMessage(error, 'Әрекетті орындау мүмкін болмады')
  } finally {
    sharing.value = false
  }
}
</script>

<template>
  <DashboardsDashboardDataState :loading="pending" :error-message="loadError" @retry="refresh">
    <section class="surface overflow-hidden" aria-labelledby="document-library-title">
      <div class="card-heading">
        <h2 id="document-library-title" class="card-title flex items-center gap-2">
          <FileText :size="19" class="shrink-0 text-blue-600" aria-hidden="true" /> {{ t('Құжаттар') }} ({{ visible.length }})
        </h2>
        <div class="card-actions">
          <button type="button" class="btn-primary" @click="openUpload"><FileUp :size="17" class="shrink-0" aria-hidden="true" /> {{ t('Құжат жүктеу') }}</button>
        </div>
      </div>
      <div class="card-controls flex flex-wrap gap-3 border-b border-slate-100">
        <label class="relative min-w-0 flex-1 basis-48">
          <Search :size="17" class="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-500" aria-hidden="true" />
          <input v-model="search" type="search" class="input-field !pl-10" :aria-label="t('Құжат іздеу')" :placeholder="t('Құжат іздеу')">
        </label>
        <select v-model="category" class="input-field sm:!w-auto" :aria-label="t('Санат')">
          <option value="">{{ t('Барлық санаттар') }}</option>
          <option v-for="value in filterCategories" :key="value" :value="value">{{ t(documentCategoryLabels[value]) }}</option>
        </select>
      </div>
      <p v-if="mutationError" class="bg-red-50 px-5 py-3 text-sm text-red-700" role="alert">{{ t(mutationError) }}</p>
      <div v-if="visible.length" class="table-wrap" tabindex="0" role="region" aria-labelledby="document-library-title">
        <table class="document-table">
          <thead><tr><th v-for="label in ['Файл', 'Санат', 'Сипаттама', 'Студент', 'Жүктелген күні']" :key="label" scope="col">{{ t(label) }}</th><th scope="col" class="text-right">{{ t('Әрекет') }}</th></tr></thead>
          <tbody>
            <tr v-for="item in visible" :key="documentUrl(item)">
              <td class="min-w-48">
                <div class="flex items-start gap-2">
                  <FileText :size="17" class="mt-0.5 shrink-0 text-blue-600" aria-hidden="true" />
                  <div class="min-w-0">
                    <p class="max-w-56 break-all font-semibold text-slate-900">{{ item.file_name }}</p>
                    <p class="mt-0.5 text-xs text-slate-500">
                      {{ fileInfo(item) }}<template v-if="item.source === 'assessment'"> · {{ t('Тапсырма файлы') }}</template><template v-else-if="item.source === 'shared'"> · {{ t('Әкімші бөліскен') }}</template>
                    </p>
                  </div>
                </div>
              </td>
              <td><span class="status-pill whitespace-nowrap">{{ t(documentCategoryLabels[item.category]) }}</span></td>
              <td><p class="min-w-24 max-w-72 whitespace-pre-wrap break-words">{{ item.description || '—' }}</p></td>
              <td><span class="person-name block min-w-24">{{ item.student_name ?? '—' }}</span></td>
              <td class="whitespace-nowrap tabular-nums">
                <time v-if="item.uploaded_date" :datetime="item.uploaded_date">{{ item.uploaded_date.split('-').reverse().join('.') }}</time>
                <span v-else>—</span>
              </td>
              <td>
                <div class="flex justify-end gap-1">
                  <a class="document-action" :href="documentUrl(item)" :aria-label="t('Жүктеп алу')" :title="t('Жүктеп алу')"><Download :size="17" aria-hidden="true" /></a>
                  <button type="button" class="document-action" :aria-label="t('Құжат мәліметтері')" :title="t('Құжат мәліметтері')" @click="openDetails(item)"><Eye :size="17" aria-hidden="true" /></button>
                  <button v-if="canRemove(item)" type="button" class="document-action document-delete" :disabled="deleting" :aria-label="t('Өшіру')" :title="t('Өшіру')" @click="remove(item)"><Trash2 :size="17" aria-hidden="true" /></button>
                </div>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <p v-else class="border-t border-slate-100 px-5 py-8 text-center text-sm text-slate-500">{{ t(search || category ? 'Сәйкес жазба табылмады' : 'Құжаттар әлі жүктелмеген') }}</p>
    </section>

    <section class="surface card-padding mt-5">
      <h3 class="card-title">{{ t('Файл жүктеу талаптары') }}</h3>
      <p class="mt-3 text-sm text-slate-500">{{ t('Қолдау көрсетілетін файлдар: DOC, DOCX және PDF. Ең үлкен көлемі — 8 МБ.') }}</p>
    </section>
  </DashboardsDashboardDataState>

  <UiDashboardDialog :model-value="formOpen" :title="t('Құжат жүктеу')" @update:model-value="closeUpload">
    <form class="space-y-4" @submit.prevent="upload">
      <label class="block text-xs font-semibold text-slate-600">
        {{ t('Файл') }}
        <input type="file" class="input-field mt-1.5" :accept="assessmentDocumentAccept" required @change="chooseFile">
      </label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block text-xs font-semibold text-slate-600">
          {{ t('Санат') }}
          <select v-model="form.category" class="input-field mt-1.5" required>
            <option v-for="value in categories" :key="value" :value="value">{{ t(documentCategoryLabels[value]) }}</option>
          </select>
        </label>
        <label class="block text-xs font-semibold text-slate-600">
          {{ t('Студент') }}
          <select v-model="form.studentId" class="input-field mt-1.5">
            <option value="">{{ t('Студентке бекітілмеген') }}</option>
            <option v-for="student in data?.students" :key="student.id" :value="student.id">{{ student.full_name }} · {{ student.student_number }}</option>
          </select>
        </label>
      </div>
      <label class="block text-xs font-semibold text-slate-600">
        {{ t('Сипаттама') }}
        <textarea v-model="form.description" class="input-field mt-1.5" rows="3" maxlength="500" />
      </label>
      <p v-if="formError" class="rounded-xl bg-red-50 p-3 text-sm text-red-700" role="alert">{{ t(formError) }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" :disabled="saving" @click="closeUpload">{{ t('Болдырмау') }}</button>
        <button class="btn-primary" :disabled="saving">{{ t(saving ? 'Сақталуда…' : 'Құжат жүктеу') }}</button>
      </div>
    </form>
  </UiDashboardDialog>

  <UiDashboardDialog :model-value="!!selected" :title="t('Құжат мәліметтері')" @update:model-value="selected = null">
    <div v-if="selected" class="space-y-3">
      <p class="break-all font-semibold">{{ selected.file_name }}</p>
      <p class="text-sm text-slate-500">{{ t(documentCategoryLabels[selected.category]) }} · {{ fileInfo(selected) }}<template v-if="selected.uploaded_date"> · {{ selected.uploaded_date }}</template></p>
      <p v-if="selected.student_name" class="person-name">{{ selected.student_name }}</p>
      <p v-if="selected.description" class="whitespace-pre-wrap break-words text-sm">{{ selected.description }}</p>
      <a class="btn-secondary" :href="documentUrl(selected)"><Download :size="16" aria-hidden="true" /> {{ t('Жүктеп алу') }}</a>
      <form v-if="selected.can_share" class="space-y-3 border-t border-slate-100 pt-4" @submit.prevent="saveSharing">
        <fieldset>
          <legend class="font-semibold text-slate-900">{{ t('Оқытушыларға қолжетімділік') }}</legend>
          <div v-if="data?.teachers?.length" class="mt-2 max-h-44 space-y-2 overflow-y-auto px-1 py-1">
            <label v-for="teacher in data.teachers" :key="teacher.id" class="flex items-center gap-2 text-sm">
              <input v-model="sharedTeacherIds" type="checkbox" :value="teacher.id" :disabled="sharing">
              {{ teacher.full_name }}
            </label>
          </div>
          <p v-else class="mt-2 text-sm text-slate-500">{{ t('Белсенді оқытушылар жоқ.') }}</p>
        </fieldset>
        <p v-if="sharingError" role="alert" class="text-sm text-rose-700">{{ t(sharingError) }}</p>
        <button v-if="data?.teachers?.length" type="submit" class="btn-primary" :disabled="sharing">{{ t('Сақтау') }}</button>
      </form>
    </div>
  </UiDashboardDialog>
</template>

<style scoped>
.document-table :is(th, td) { background-color: var(--surface); border-color: var(--separator); }
.document-table th { color: var(--text); letter-spacing: 0; text-transform: none; }
.document-action { display: inline-grid; place-items: center; flex-shrink: 0; width: 2.25rem; height: 2.25rem; border-radius: 0.6rem; }
.document-action:hover { background-color: var(--surface-muted); }
.document-delete { color: var(--danger); }
</style>
