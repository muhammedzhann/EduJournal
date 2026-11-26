<script setup lang="ts">
import { Eye, EyeOff, ShieldCheck } from '@lucide/vue'
import { brandName } from '#shared/constants/brand'
import type { AuthUser } from '#shared/types/authentication'

definePageMeta({ layout: false })

const adminMode = ref(false)
const identifier = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const errorMessage = ref('')
const { user } = useSession()
const { t } = useLocale()

onMounted(async () => {
  const result = await $fetch<{ user: AuthUser }>('/api/auth/me').catch(() => null)
  if (result) {
    user.value = result.user
    await navigateTo(`/${result.user.role}/dashboard`)
  }
})

async function submit() {
  if (busy.value) return
  errorMessage.value = ''
  busy.value = true
  try {
    const result = await $fetch<{ user: AuthUser }>('/api/auth/login', {
      method: 'POST',
      body: { ...(adminMode.value ? { role: 'admin' } : {}), identifier: identifier.value, password: password.value }
    })
    user.value = result.user
    await navigateTo(`/${result.user.role}/dashboard`)
  } catch (error) {
    errorMessage.value = error && typeof error === 'object' && 'data' in error
      ? String((error.data as { message?: string; statusMessage?: string }).message
        ?? (error.data as { statusMessage?: string }).statusMessage
        ?? 'Кіру мүмкін болмады.')
      : 'Серверге қосылу мүмкін болмады. Қайталап көріңіз.'
  } finally {
    busy.value = false
  }
}
</script>

<template>
  <main class="grid min-h-screen bg-white lg:grid-cols-[1.05fr_.95fr]">
    <section class="relative hidden overflow-hidden bg-gradient-to-br from-[#111623] via-[#162743] to-[#244a72] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div class="absolute -right-36 -top-32 h-[490px] w-[490px] rounded-full border border-white/10" />
      <div class="absolute -right-16 top-10 h-[330px] w-[330px] rounded-full border border-white/10" />
      <div class="absolute -bottom-48 -left-28 h-[520px] w-[520px] rounded-full bg-blue-500/10 blur-2xl" />
      <NuxtLink to="/" class="relative z-10 self-start">
        <AppBrand large inverted />
      </NuxtLink>
      <div class="relative z-10 max-w-xl py-12">
        <p class="text-3xl font-bold leading-tight tracking-tight xl:text-5xl">
          {{ t('Университеттің электрондық журналы') }}
        </p>
        <p class="mt-5 max-w-md text-base leading-relaxed text-blue-100">
          {{ t('Бағалар, сабақ кестесі және тапсырмалар бір жерде.') }}
        </p>
      </div>
      <p class="relative z-10 text-xs text-blue-100">© 2026 {{ brandName }}</p>
    </section>

    <section class="flex items-center justify-center px-6 py-6">
      <div class="w-full max-w-[410px]">
        <div class="mb-6 flex justify-end gap-2">
          <LocalePicker />
        </div>
        <NuxtLink to="/" class="mb-6 flex items-center justify-center lg:hidden">
          <AppBrand />
        </NuxtLink>
        <h1 id="login-title" class="mb-6 text-2xl font-bold text-slate-900">{{ t('Аккаунтқа кіру') }}</h1>
        <form class="space-y-5" aria-labelledby="login-title" @submit.prevent="submit">
          <div>
            <label class="block">
              <span class="mb-2 block text-sm font-bold text-slate-700">{{ t(adminMode ? 'Әкімші логині' : 'Логин немесе ЖСН') }}</span>
              <input
                v-model="identifier"
                class="input-field login-input"
                autocomplete="username"
                :maxlength="adminMode ? 50 : 150"
                :placeholder="t(adminMode ? 'Әкімші логині' : 'Логиніңіз немесе 12 цифрлы ЖСН')"
                :aria-describedby="adminMode ? undefined : 'login-identifier-hint'"
                required
              >
            </label>
            <p v-if="!adminMode" id="login-identifier-hint" class="mt-1.5 text-sm text-slate-600">{{ t('Студент Gmail, логин немесе ЖСН арқылы, оқытушы Gmail, логин немесе аты-жөні арқылы кіре алады.') }}</p>
          </div>
          <label class="block">
            <span class="mb-2 block text-sm font-bold text-slate-700">{{ t('Құпиясөз') }}</span>
            <span class="relative block">
              <input
                v-model="password"
                class="input-field login-input !pr-12"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                :placeholder="t('Құпиясөзіңіз')"
                required
              >
              <button type="button" class="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-600" @click="showPassword = !showPassword" :aria-label="t('Құпиясөзді көрсету')">
                <Eye v-if="!showPassword" :size="17" /><EyeOff v-else :size="17" />
              </button>
            </span>
          </label>
          <p v-if="errorMessage" role="alert" class="rounded-xl bg-red-50 px-3 py-2 text-sm font-medium text-red-700">{{ t(errorMessage) }}</p>
          <button class="btn-primary w-full !min-h-12" :disabled="busy">
            {{ t(busy ? 'Тексерілуде…' : 'Қауіпсіз кіру') }}
          </button>
        </form>

        <div class="mt-7 flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-sm leading-relaxed text-slate-600">
          <ShieldCheck :size="15" class="mt-0.5 shrink-0 text-emerald-600" />
          <span>{{ t('Жүйеге кіру деректерін әкімші береді. Өздігінен тіркелу қарастырылмаған.') }}</span>
        </div>
        <button
          type="button"
          class="mt-4 control-text text-slate-600 hover:underline"
          @click="adminMode = !adminMode; identifier = ''; password = ''; errorMessage = ''"
        >{{ t(adminMode ? 'Кіру бетіне қайту' : 'Клиенттерді қолдау қызметі') }}</button>
      </div>
    </section>
  </main>
</template>

<style scoped>
.login-input::placeholder {
  color: var(--muted);
  opacity: 1;
}
</style>
