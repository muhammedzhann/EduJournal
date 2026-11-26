<script setup lang="ts">
import { ArrowUpRight, Bell, CalendarRange, Camera, Globe, UserRound } from '@lucide/vue'
import { apiFetch, getErrorMessage } from '~/utils/dashboard-api'

const { t } = useLocale()
const { user, refresh: refreshUser } = useSession()
const { show: showToast } = useToast()
const { data, pending, error, refresh } = await useFetch<{
  contactEmail: string; phone: string; department: string | null; studentNumber: string | null
  groupName?: string | null; courseNumber?: number | null; nationalId?: string | null
  academicPeriod: {
    academic_year: string; term: number; start_date: string; end_date: string
    session_end_date: string | null; in_session: boolean
  } | null
}>('/api/settings')
const academicPeriod = computed(() => data.value?.academicPeriod)
const loadError = computed(() => error.value ? getErrorMessage(error.value, 'Ақпаратты жүктеу мүмкін болмады') : '')
const saving = ref(false)
const uploading = ref(false)
const formError = ref('')
const avatarError = ref('')
const form = reactive({ contactEmail: '', phone: '', notifications: 'yes' })
const { dirty, capture } = useUnsavedForm(form, ref(true), saving)
const initials = computed(() => (user.value?.fullName ?? '').trim().split(/\s+/).slice(0, 2)
  .map((part) => [...part][0]).join(''))
const roleLabel = computed(() => user.value?.role === 'teacher' ? 'Оқытушы' : user.value?.role === 'student' ? 'Студент' : 'Әкімші')

watch(data, (profile) => {
  if (!profile) return
  form.contactEmail = profile.contactEmail ?? ''
  form.phone = profile.phone ?? ''
  form.notifications = user.value?.showNotifications === false ? 'no' : 'yes'
  capture()
}, { immediate: true })
capture()

async function save() {
  if (saving.value || !dirty.value) return
  formError.value = ''
  saving.value = true
  try {
    await apiFetch('/api/settings', {
      method: 'PATCH',
      body: {
        contactEmail: form.contactEmail,
        phone: form.phone,
        ...(user.value?.role === 'student' ? { showNotifications: form.notifications === 'yes' } : {})
      }
    })
    await refreshUser()
    capture()
    await refresh()
    showToast(t('Өзгерістер сақталды.'))
  } catch (failure) {
    formError.value = getErrorMessage(failure, 'Баптаулар сақталмады.')
  } finally {
    saving.value = false
  }
}

async function changePhoto(event: Event) {
  const input = event.target as HTMLInputElement
  const file = input.files?.[0]
  if (!file || uploading.value) return
  input.value = ''
  avatarError.value = ''
  if (!['image/png', 'image/jpeg'].includes(file.type)) {
    avatarError.value = 'PNG немесе JPEG суретін таңдаңыз.'
    return
  }
  if (file.size > 512 * 1024) {
    avatarError.value = 'Сурет көлемі 512 КБ-тан аспауы керек.'
    return
  }
  uploading.value = true
  try {
    await $fetch('/api/settings/avatar', { method: 'PUT', body: file, headers: { 'Content-Type': file.type } })
    await refreshUser()
    showToast(t('Профиль суреті жаңартылды.'))
  } catch (failure) {
    avatarError.value = getErrorMessage(failure, 'Профиль суреті жаңартылмады.')
  } finally {
    uploading.value = false
  }
}
</script>

<template>
  <DashboardsDashboardDataState :loading="pending" :error-message="loadError" @retry="refresh">
    <form class="max-w-3xl space-y-4" @submit.prevent="save">
      <section class="surface overflow-hidden" aria-labelledby="profile-settings-title">
        <h2 id="profile-settings-title" class="card-title card-padding flex items-center gap-2 border-b border-slate-100">
          <UserRound :size="18" class="text-blue-600" aria-hidden="true" /> {{ t('Профиль мәліметтері') }}
        </h2>
        <div class="card-padding space-y-4">
          <div class="flex flex-wrap items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50 p-4">
            <span class="grid h-14 w-14 shrink-0 place-items-center overflow-hidden rounded-2xl bg-blue-50 text-lg font-bold text-blue-700">
              <img v-if="user?.avatarVersion" :src="`/api/settings/avatar?v=${encodeURIComponent(user.avatarVersion)}`" alt="" class="h-full w-full object-cover">
              <span v-else aria-hidden="true">{{ initials }}</span>
            </span>
            <div class="min-w-0 flex-1">
              <p class="person-name break-words">{{ user?.fullName }}</p>
              <p class="text-sm text-slate-500">{{ t(roleLabel) }}</p>
            </div>
            <label class="relative inline-flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2 control-text focus-within:ring-2 focus-within:ring-blue-600">
              <Camera :size="16" aria-hidden="true" /> {{ t(uploading ? 'Сақталуда…' : 'Суретті өзгерту') }}
              <input type="file" class="absolute inset-0 h-full w-full cursor-pointer opacity-0" accept="image/png,image/jpeg"
                :aria-label="t('Суретті өзгерту')" :disabled="uploading" @change="changePhoto">
            </label>
          </div>
          <p v-if="avatarError" class="text-sm text-red-700" role="alert">{{ t(avatarError) }}</p>
          <div class="grid gap-4 sm:grid-cols-2">
            <label class="block text-xs font-semibold text-slate-600">{{ t('Аты-жөні') }}
              <input :value="user?.fullName" class="input-field mt-1.5" readonly>
            </label>
            <label class="block text-xs font-semibold text-slate-600">{{ t('Логин / Gmail') }}
              <input :value="user?.username" class="input-field mt-1.5" readonly>
            </label>
            <label class="block text-xs font-semibold text-slate-600">{{ t('Байланыс поштасы') }}
              <input v-model="form.contactEmail" type="email" autocomplete="email" maxlength="254" class="input-field mt-1.5">
            </label>
            <label class="block text-xs font-semibold text-slate-600">{{ t('Телефон') }}
              <input v-model="form.phone" type="tel" autocomplete="tel" maxlength="32" class="input-field mt-1.5">
            </label>
            <label v-if="data?.department" class="block text-xs font-semibold text-slate-600">{{ t('Кафедра') }}
              <input :value="data.department" class="input-field mt-1.5" readonly>
            </label>
            <label v-if="data?.studentNumber" class="block text-xs font-semibold text-slate-600">{{ t('Студент нөмірі') }}
              <input :value="data.studentNumber" class="input-field mt-1.5" readonly>
            </label>
            <template v-if="user?.role === 'student'">
              <label class="block text-xs font-semibold text-slate-600">{{ t('Оқу тобы') }}
                <input :value="data?.groupName ?? '—'" class="input-field mt-1.5" readonly>
              </label>
              <label class="block text-xs font-semibold text-slate-600">{{ t('Курс') }}
                <input :value="data?.courseNumber ?? '—'" class="input-field mt-1.5" readonly>
              </label>
              <label class="block text-xs font-semibold text-slate-600">{{ t('Демо ЖСН') }}
                <input :value="data?.nationalId ?? '—'" class="input-field mt-1.5" readonly>
              </label>
            </template>
          </div>
        </div>
      </section>
      <section class="surface overflow-hidden" aria-labelledby="profile-preferences-title">
        <h2 id="profile-preferences-title" class="card-title card-padding flex items-center gap-2 border-b border-slate-100">
          <Bell :size="18" class="text-blue-600" aria-hidden="true" /> {{ t('Жеке параметрлер') }}
        </h2>
        <div class="divide-y divide-slate-100 px-5 md:px-6">
          <div class="flex flex-wrap items-center justify-between gap-3 py-4">
            <p class="flex items-center gap-2 text-sm font-medium"><Globe :size="16" aria-hidden="true" /> {{ t('Интерфейс тілі') }}</p>
            <LocalePicker />
          </div>
          <div v-if="user?.role === 'student'" class="flex items-center justify-between gap-3 py-4">
            <div class="min-w-0">
              <p id="profile-notification-label" class="text-sm font-medium">{{ t('Хабарландырулар') }}</p>
              <p class="mt-1 text-xs text-slate-500">{{ t('Шапкада жеке оқу хабарландыруларын көрсету') }}</p>
            </div>
            <button type="button" role="switch" aria-labelledby="profile-notification-label" :aria-checked="form.notifications === 'yes'"
              class="relative h-7 w-12 shrink-0 rounded-full transition-colors" :class="form.notifications === 'yes' ? 'bg-blue-600' : 'bg-slate-300'"
              @click="form.notifications = form.notifications === 'yes' ? 'no' : 'yes'">
              <span class="absolute left-1 top-1 h-5 w-5 rounded-full bg-white shadow-sm transition-transform" :class="{ 'translate-x-5': form.notifications === 'yes' }" />
            </button>
          </div>
        </div>
      </section>
      <p v-if="formError" class="text-sm text-red-700" role="alert">{{ t(formError) }}</p>
      <div class="flex justify-end">
        <button class="btn-primary" :disabled="saving || !dirty">{{ t(saving ? 'Сақталуда…' : 'Өзгерістерді сақтау') }}</button>
      </div>
    </form>
    <section class="surface mt-4 max-w-3xl overflow-hidden" aria-labelledby="academic-period-title">
      <div class="card-heading border-b border-slate-100">
        <h2 id="academic-period-title" class="card-title flex items-center gap-2">
          <CalendarRange :size="18" class="text-blue-600" aria-hidden="true" /> {{ t('Оқу кезеңі') }}
        </h2>
        <span v-if="academicPeriod" class="status-pill">{{ t(academicPeriod.in_session ? 'Сессия' : 'Оқу аптасы') }}</span>
      </div>
      <dl v-if="academicPeriod" class="card-padding grid grid-cols-2 gap-4">
        <div class="rounded-xl bg-slate-50 p-3">
          <dt class="text-xs font-semibold text-slate-600">{{ t('Ағымдағы семестр') }}</dt>
          <dd class="mt-1 font-semibold">{{ academicPeriod.term }}-{{ t('семестр') }}</dd>
        </div>
        <div class="rounded-xl bg-slate-50 p-3">
          <dt class="text-xs font-semibold text-slate-600">{{ t('Оқу жылы') }}</dt>
          <dd class="mt-1 font-semibold">{{ academicPeriod.academic_year }}</dd>
        </div>
        <div>
          <dt class="text-xs text-slate-500">{{ t('Сабақтың аяқталуы') }}</dt>
          <dd class="mt-1 text-sm"><time :datetime="academicPeriod.end_date">{{ academicPeriod.end_date }}</time></dd>
        </div>
        <div v-if="academicPeriod.session_end_date">
          <dt class="text-xs text-slate-500">{{ t('Сессияның аяқталуы') }}</dt>
          <dd class="mt-1 text-sm"><time :datetime="academicPeriod.session_end_date">{{ academicPeriod.session_end_date }}</time></dd>
        </div>
      </dl>
      <p v-else class="p-5 text-sm text-slate-500 md:p-6">{{ t('Ағымдағы оқу кезеңі жоқ.') }}</p>
      <div v-if="user?.role === 'admin'" class="border-t border-slate-100 px-5 py-3 md:px-6">
        <NuxtLink to="/admin/semesters" class="btn-secondary">
          {{ t('Семестрлерді ашу') }} <ArrowUpRight :size="15" aria-hidden="true" />
        </NuxtLink>
      </div>
    </section>
  </DashboardsDashboardDataState>
</template>
