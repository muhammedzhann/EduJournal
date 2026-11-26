<script setup lang="ts">
import { Bell, CalendarDays, Plus, Trash2 } from '@lucide/vue'
import type { UserRole } from '#shared/types/authentication'
import { apiFetch, getErrorMessage } from '~/utils/dashboard-api'

defineProps<{ role: UserRole }>()
const { t } = useLocale()
const { data, pending, error, refresh } = await useFetch<{
  items: {
    id: string; title: string; message: string; important: boolean; expires_on: string | null;
    published_on: string; author_name: string | null; group_name: string | null; expired: boolean; can_delete: boolean
  }[]
  groups: { id: string; name: string }[]
}>('/api/announcements')
const loadError = computed(() => error.value ? getErrorMessage(error.value, 'Ақпаратты жүктеу мүмкін болмады') : '')
const form = reactive({ title: '', message: '', groupId: '', expiresOn: '' })
const important = ref(false)
const formOpen = ref(false)
const busy = ref(false)
const formError = ref('')
const boardError = ref('')
const { capture, mayLeave } = useUnsavedForm(form, formOpen, busy)

function openForm() {
  Object.assign(form, { title: '', message: '', groupId: '', expiresOn: '' })
  important.value = false
  formError.value = ''
  capture()
  formOpen.value = true
}

function closeForm() {
  if (mayLeave()) formOpen.value = false
}

async function publish() {
  if (busy.value) return
  busy.value = true
  formError.value = ''
  try {
    await apiFetch('/api/announcements', {
      method: 'POST', body: { ...form, important: important.value, groupId: form.groupId || null, expiresOn: form.expiresOn || null }
    })
    formOpen.value = false
    await refresh()
  } catch (failure) {
    formError.value = getErrorMessage(failure, 'Хабарландыру сақталмады.')
  } finally {
    busy.value = false
  }
}

async function remove(id: string) {
  if (busy.value || !confirm(t('Хабарландыруды өшіресіз бе?'))) return
  busy.value = true
  boardError.value = ''
  try {
    await apiFetch(`/api/announcements/${id}`, { method: 'DELETE' })
    await refresh()
  } catch (failure) {
    boardError.value = getErrorMessage(failure, 'Хабарландыру өшірілмеді.')
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <DashboardsDashboardDataState :loading="pending" :error-message="loadError" @retry="refresh">
    <section class="surface overflow-hidden" aria-labelledby="announcement-list-title">
      <div class="card-heading">
        <h2 id="announcement-list-title" class="card-title">{{ t('Хабарландыру тақтасы') }}</h2>
        <div v-if="role !== 'student'" class="card-actions">
          <button type="button" class="btn-primary" @click="openForm"><Plus :size="17" class="shrink-0" aria-hidden="true" /> {{ t('Жаңа хабарландыру') }}</button>
        </div>
      </div>
      <div class="card-controls space-y-3">
        <p v-if="boardError" class="text-sm text-red-700" role="alert">{{ t(boardError) }}</p>
        <ul v-if="data?.items?.length" class="space-y-4">
          <li v-for="item in data.items" :key="item.id" class="surface card-padding overflow-hidden border-l-4" :class="item.important ? '!border-l-amber-400' : '!border-l-blue-400'">
            <div class="flex items-start justify-between gap-3">
              <div class="min-w-0">
                <h3 class="card-title break-words">{{ item.title }}</h3>
                <div class="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-600">
                  <span class="inline-flex items-center gap-1"><CalendarDays :size="14" aria-hidden="true" /> {{ item.published_on }}</span>
                  <span v-if="item.author_name">{{ item.author_name }}</span>
                  <span>{{ item.group_name ?? t('Барлығына') }}</span>
                  <span v-if="item.expires_on">{{ t('Жарамды мерзімі') }} {{ item.expires_on }}</span>
                  <span v-if="item.important" class="status-pill !bg-amber-50 !text-amber-800">{{ t('Маңызды') }}</span>
                  <span v-if="item.expired" class="status-pill !bg-red-50 !text-red-700">{{ t('Мерзімі өтті') }}</span>
                </div>
              </div>
              <button v-if="item.can_delete" type="button" class="toolbar-button !text-red-700" :aria-label="t('Өшіру')" :title="t('Өшіру')" :disabled="busy" @click="remove(item.id)"><Trash2 :size="17" aria-hidden="true" /></button>
            </div>
            <p class="mt-4 whitespace-pre-wrap break-words text-sm leading-relaxed">{{ item.message }}</p>
          </li>
        </ul>
        <p v-else class="flex items-center gap-2 text-sm text-slate-600"><Bell :size="17" aria-hidden="true" /> {{ t('Хабарландырулар жоқ') }}</p>
      </div>
    </section>
  </DashboardsDashboardDataState>

  <UiDashboardDialog :model-value="formOpen" :title="t('Жаңа хабарландыру')" @update:model-value="closeForm">
    <form class="space-y-4" @submit.prevent="publish">
      <label class="block text-xs font-semibold">{{ t('Тақырып') }}<input v-model="form.title" class="input-field mt-1" maxlength="120" required></label>
      <label class="block text-xs font-semibold">{{ t('Хабарлама') }}<textarea v-model="form.message" class="input-field mt-1" rows="4" maxlength="4000" required /></label>
      <div class="grid gap-3 sm:grid-cols-2">
        <label class="block text-xs font-semibold">{{ t('Топ') }}
          <select v-model="form.groupId" class="input-field mt-1" :required="role === 'teacher'">
            <option value="" :disabled="role === 'teacher'">{{ t(role === 'admin' ? 'Барлығына' : 'Таңдаңыз') }}</option>
            <option v-for="group in data?.groups" :key="group.id" :value="group.id">{{ group.name }}</option>
          </select>
        </label>
        <label class="block text-xs font-semibold">{{ t('Жарамды мерзімі') }}<input v-model="form.expiresOn" type="date" class="input-field mt-1"></label>
      </div>
      <label class="flex items-center gap-2 text-sm"><input v-model="important" type="checkbox"> {{ t('Маңызды') }}</label>
      <p v-if="formError" class="text-sm text-red-700" role="alert">{{ t(formError) }}</p>
      <div class="flex justify-end gap-2">
        <button type="button" class="btn-secondary" :disabled="busy" @click="closeForm">{{ t('Болдырмау') }}</button>
        <button class="btn-primary" :disabled="busy">{{ t('Жариялау') }}</button>
      </div>
    </form>
  </UiDashboardDialog>
</template>
