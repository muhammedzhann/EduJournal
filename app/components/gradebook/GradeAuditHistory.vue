<script setup lang="ts">
import { ArrowRight, RefreshCw } from '@lucide/vue'
import { gradeAuditOperations, type GradeAuditEvent, type GradeAuditFilters, type GradeAuditGroup, type GradeAuditResponse } from '#shared/types/grade-audit'
import { getErrorMessage } from '~/utils/dashboard-api'

const props = defineProps<{ role: 'teacher' | 'admin' }>()
const { locale, t } = useLocale()
const isAdmin = computed(() => props.role === 'admin')
const events = ref<GradeAuditEvent[]>([])
const nextCursor = ref<string | null>(null)
const groups = ref<GradeAuditGroup[]>([])
const groupError = ref('')
const draft = ref<GradeAuditFilters>({})
const appliedFilters = ref<GradeAuditFilters>({})
const pageCursors = ref<(string | null)[]>([null])
const loading = ref(true)
const errorMessage = ref('')
const operations = { INSERT: 'Баға қойылды', UPDATE: 'Баға өзгертілді', DELETE: 'Баға өшірілді' }
const dateTime = computed(() => new Intl.DateTimeFormat(locale.value, { dateStyle: 'medium', timeStyle: 'short', timeZone: 'Asia/Almaty' }))
const scoreFormat = computed(() => new Intl.NumberFormat(locale.value, { maximumFractionDigits: 2 }))
const hasFilters = computed(() => Object.values(appliedFilters.value).some(Boolean))

async function fetchEvents(cursors: (string | null)[], filters = appliedFilters.value) {
  const before = cursors.at(-1) ?? undefined
  loading.value = true
  errorMessage.value = ''
  try {
    const result = await $fetch<GradeAuditResponse>(`/api/${props.role}/grade-audit`, { query: { ...filters, before } })
    events.value = !isAdmin.value && before ? [...events.value, ...result.events] : result.events
    nextCursor.value = result.nextCursor
    pageCursors.value = cursors
    appliedFilters.value = filters
  } catch (error) {
    errorMessage.value = getErrorMessage(error, 'Ақпаратты жүктеу мүмкін болмады')
  } finally {
    loading.value = false
  }
}

async function loadGroups() {
  groupError.value = ''
  try {
    const result = await $fetch<{ groups: GradeAuditGroup[] }>('/api/admin/grade-audit/groups')
    groups.value = result.groups
  } catch {
    groupError.value = 'Топтар тізімін жүктеу мүмкін болмады.'
  }
}

function refresh() {
  if (isAdmin.value) void loadGroups()
  return fetchEvents([null])
}

function applyFilters() {
  const { search, groupId, operation, from, to } = draft.value
  return fetchEvents([null], {
    search: search?.trim() || undefined,
    groupId: groupId || undefined,
    operation: operation || undefined,
    from: from || undefined,
    to: to || undefined
  })
}

function resetFilters() {
  draft.value = {}
  return applyFilters()
}

function goToNextPage() {
  if (nextCursor.value) return fetchEvents([...pageCursors.value, nextCursor.value])
}

function formatScore(score: string | null, absent: boolean | null) {
  if (absent) return t('НБ')
  return score === null ? '—' : scoreFormat.value.format(Number(score))
}

onMounted(refresh)
</script>

<template>
  <section class="surface overflow-hidden" aria-labelledby="audit-title" :aria-busy="loading">
    <div class="card-heading">
      <h3 id="audit-title" class="card-title">{{ t('Бағалар тарихы') }}</h3>
      <button type="button" class="toolbar-button" :title="t('Жаңарту')" :aria-label="t('Жаңарту')" :disabled="loading" @click="refresh">
        <RefreshCw :size="18" :class="{ 'motion-safe:animate-spin': loading }" aria-hidden="true" />
      </button>
    </div>
    <form v-if="isAdmin" class="card-controls" @submit.prevent="applyFilters">
      <fieldset :disabled="loading" class="audit-filters">
        <label class="audit-search">
          {{ t('Журнал бойынша іздеу') }}
          <input
            v-model="draft.search"
            type="search"
            maxlength="160"
            class="input-field"
            :placeholder="t('Аты-жөні, тіркеу нөмірі, логин немесе пән')"
          >
        </label>
        <label>
          {{ t('Топ') }}
          <select v-model="draft.groupId" class="input-field">
            <option :value="undefined">{{ t('Барлық топтар') }}</option>
            <option v-for="group in groups" :key="group.id" :value="group.id">{{ group.name }}</option>
          </select>
        </label>
        <label>
          {{ t('Әрекет') }}
          <select v-model="draft.operation" class="input-field">
            <option :value="undefined">{{ t('Барлық әрекеттер') }}</option>
            <option v-for="operation in gradeAuditOperations" :key="operation" :value="operation">{{ t(operations[operation]) }}</option>
          </select>
        </label>
        <label>
          {{ t('Бастапқы күн') }}
          <input v-model="draft.from" type="date" class="input-field" :max="draft.to || '9999-12-31'" min="0001-01-01">
        </label>
        <label>
          {{ t('Аяқталу күні') }}
          <input v-model="draft.to" type="date" class="input-field" :min="draft.from || '0001-01-01'" max="9999-12-31">
        </label>
        <div class="audit-filter-actions">
          <button type="button" class="btn-secondary" @click="resetFilters">{{ t('Сүзгілерді тазарту') }}</button>
          <button type="submit" class="btn-primary">{{ t('Сүзгілерді қолдану') }}</button>
        </div>
      </fieldset>
      <p v-if="groupError" role="alert" class="mt-3">{{ t(groupError) }}</p>
    </form>
    <p v-if="errorMessage" role="alert" class="px-4 pb-4 md:px-6">{{ t(errorMessage) }}</p>
    <p v-if="loading" role="status" class="px-4 pb-4 md:px-6">{{ t('Жүктелуде…') }}</p>
    <p v-else-if="!events.length && !errorMessage" class="px-4 pb-4 md:px-6">
      {{ t(hasFilters ? 'Сүзгілерге сай баға өзгерісі табылмады.' : 'Баға өзгерістері әлі тіркелмеген.') }}
    </p>
    <div v-if="events.length" class="table-wrap" tabindex="0" role="region" :aria-label="t('Бағалар тарихы')">
      <table :class="isAdmin ? 'min-w-[880px]' : 'min-w-[650px]'">
        <thead>
          <tr>
            <th scope="col">{{ t('Күні') }}</th>
            <th scope="col">{{ t('Студент') }}</th>
            <th v-if="isAdmin" scope="col">{{ t('Топ') }}</th>
            <th v-if="isAdmin" scope="col">{{ t('Пән') }}</th>
            <th scope="col">{{ t('Тапсырма') }}</th>
            <th scope="col">{{ t('Әрекет') }}</th>
            <th v-if="isAdmin" scope="col">{{ t('Баға өзгерісі') }}</th>
            <template v-else>
              <th scope="col">{{ t('Алдыңғы баға') }}</th>
              <th scope="col">{{ t('Жаңа баға') }}</th>
            </template>
            <th scope="col">{{ t('Өзгерткен') }}</th>
          </tr>
        </thead>
        <tbody>
          <tr v-for="event in events" :key="event.id">
            <td class="whitespace-nowrap"><time :datetime="event.changed_at">{{ dateTime.format(new Date(event.changed_at)) }}</time></td>
            <td>
              <span class="person-name">{{ event.student_name ?? `#${event.student_id}` }}</span>
              <span v-if="isAdmin && event.student_number" class="audit-secondary whitespace-nowrap">{{ event.student_number }}</span>
            </td>
            <td v-if="isAdmin">
              {{ event.group_name ?? '—' }}
              <span v-if="event.academic_year && event.semester_term" class="audit-secondary whitespace-nowrap">
                {{ event.academic_year }} · {{ t('Семестр {term}').replace('{term}', String(event.semester_term)) }}
              </span>
            </td>
            <td v-if="isAdmin">
              {{ event.subject_name ?? '—' }}
              <span v-if="event.subject_code" class="audit-secondary">{{ event.subject_code }}</span>
            </td>
            <td>{{ event.assessment_title ?? `#${event.assessment_id}` }}</td>
            <td>{{ t(operations[event.operation]) }}</td>
            <td v-if="isAdmin">
              <span class="inline-flex items-center gap-2 whitespace-nowrap">
                <span :aria-label="`${t('Алдыңғы баға')}: ${formatScore(event.previous_score, event.previous_is_absent)}`">
                  {{ formatScore(event.previous_score, event.previous_is_absent) }}
                </span>
                <ArrowRight :size="14" aria-hidden="true" />
                <strong :aria-label="`${t('Жаңа баға')}: ${formatScore(event.next_score, event.next_is_absent)}`">
                  {{ formatScore(event.next_score, event.next_is_absent) }}
                </strong>
              </span>
            </td>
            <template v-else>
              <td>{{ formatScore(event.previous_score, event.previous_is_absent) }}</td>
              <td>{{ formatScore(event.next_score, event.next_is_absent) }}</td>
            </template>
            <td>
              <span v-if="isAdmin && event.actor_name" class="person-name">{{ event.actor_name }}</span>
              <span v-if="!isAdmin || !event.actor_name || event.actor_username" :class="{ 'audit-secondary': isAdmin && event.actor_name }">
                {{ event.actor_username ?? (event.actor_user_id ? `#${event.actor_user_id}` : t('Авторы көрсетілмеген')) }}
              </span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <nav v-if="isAdmin && (nextCursor || pageCursors.length > 1)" class="audit-pagination" :aria-label="t('Кесте беттері')">
      <button type="button" class="btn-secondary" :disabled="loading || pageCursors.length === 1" @click="fetchEvents(pageCursors.slice(0, -1))">
        {{ t('Алдыңғы бет') }}
      </button>
      <span aria-live="polite">{{ t('{page}-бет').replace('{page}', String(pageCursors.length)) }}</span>
      <button type="button" class="btn-secondary" :disabled="loading || !nextCursor" @click="goToNextPage">
        {{ t('Келесі бет') }}
      </button>
    </nav>
    <div v-else-if="!isAdmin && nextCursor" class="p-4 md:p-6">
      <button type="button" class="btn-secondary" :disabled="loading" @click="goToNextPage">
        {{ t('Көбірек көрсету') }}
      </button>
    </div>
  </section>
</template>

<style scoped>
.audit-filters {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 175px), 1fr));
  align-items: end;
  gap: var(--space-12) var(--space-16);
}
.audit-filters label {
  display: grid;
  gap: var(--space-8);
  color: var(--muted);
  font-weight: 600;
}
.audit-filters label .input-field { font-weight: 400; }
.audit-search { grid-column: 1 / -1; }
.audit-filter-actions {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-8);
  grid-column: 1 / -1;
  justify-content: flex-end;
}
.audit-secondary {
  display: block;
  margin-top: 2px;
  color: var(--muted);
  font-size: var(--type-caption);
  overflow-wrap: anywhere;
}
.audit-pagination {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: flex-end;
  gap: var(--space-12);
  padding: var(--space-16) var(--card-inset);
}
</style>
