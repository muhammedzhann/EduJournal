<script setup lang="ts">
import { BookOpen, Eye, EyeOff, GraduationCap, Moon, ShieldCheck, Sun } from '@lucide/vue'
import type { AuthUser } from '../../server/utils/auth'

definePageMeta({ layout: false })

const adminMode = ref(false)
const identifier = ref('')
const password = ref('')
const showPassword = ref(false)
const busy = ref(false)
const errorMessage = ref('')
const { user } = useSession()
const { isDark, toggleTheme } = useTheme()
const { t } = useLocale()

onMounted(async () => {
  const result = await $fetch<{ user: AuthUser }>('/api/auth/me').catch(() => null)
  if (result) {
    user.value = result.user
    await navigateTo(`/${result.user.role}/dashboard`)
  }
})

async function submit() {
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
    <section class="relative hidden overflow-hidden bg-[#10264a] px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between xl:px-20">
      <div class="absolute -right-36 -top-32 h-[490px] w-[490px] rounded-full border border-white/10" />
      <div class="absolute -right-16 top-10 h-[330px] w-[330px] rounded-full border border-white/10" />
      <div class="absolute -bottom-48 -left-28 h-[520px] w-[520px] rounded-full bg-blue-500/10 blur-2xl" />
      <NuxtLink to="/" class="relative z-10 flex items-center gap-3">
        <span class="grid h-11 w-11 place-items-center rounded-xl bg-blue-500"><BookOpen :size="22" /></span>
        <span class="text-lg font-extrabold tracking-tight">EduJournal</span>
      </NuxtLink>
      <div class="relative z-10 max-w-xl pb-16">
        <span class="mb-5 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-semibold text-blue-100">
          <GraduationCap :size="14" /> {{ t('Университеттің цифрлық кеңістігі') }}
        </span>
        <h1 class="text-4xl font-extrabold leading-tight tracking-tight xl:text-5xl">
          {{ t('Білім сапасын') }}<br><span class="text-blue-300">{{ t('бірге арттырайық.') }}</span>
        </h1>
        <p class="mt-5 max-w-md text-sm leading-7 text-blue-100/70">
          {{ t('Бағалар, оқу топтары және тапсырмалар — оқу үдерісінің бәрі бір сенімді платформада.') }}
        </p>
        <div class="mt-10 flex gap-7">
          <div><p class="text-xl font-bold">10+</p><p class="mt-1 text-[11px] text-blue-100/60">{{ t('студент') }}</p></div>
          <div class="h-10 w-px bg-white/15" />
          <div><p class="text-xl font-bold">4</p><p class="mt-1 text-[11px] text-blue-100/60">{{ t('пән') }}</p></div>
          <div class="h-10 w-px bg-white/15" />
          <div><p class="text-xl font-bold">24/7</p><p class="mt-1 text-[11px] text-blue-100/60">қолжетімділік</p></div>
        </div>
      </div>
      <p class="relative z-10 text-[11px] text-blue-100/50">{{ t('© 2026 EduJournal · Университеттің электронды журналы') }}</p>
    </section>

    <section class="flex items-center justify-center px-6 py-12">
      <div class="w-full max-w-[410px]">
        <div class="mb-6 flex justify-end gap-2">
          <LocalePicker />
          <button
            type="button"
            class="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
            :title="t(isDark ? 'Жарық режим' : 'Қараңғы режим')"
            :aria-label="t(isDark ? 'Жарық режимге ауысу' : 'Қараңғы режимге ауысу')"
            @click="toggleTheme"
          >
            <Sun v-if="isDark" :size="17" /><Moon v-else :size="17" />
          </button>
        </div>
        <NuxtLink to="/" class="mb-12 flex items-center justify-center gap-2 text-lg font-extrabold text-slate-900 lg:hidden">
          <BookOpen :size="22" class="text-blue-600" /> EduJournal
        </NuxtLink>
        <div class="mb-9">
          <span class="mb-4 grid h-12 w-12 place-items-center rounded-2xl bg-blue-50 text-blue-600"><ShieldCheck :size="23" /></span>
          <p class="text-xs font-bold uppercase tracking-[.13em] text-blue-600">{{ t('Қош келдіңіз') }}</p>
          <h2 class="mt-2 text-3xl font-extrabold tracking-tight text-slate-900">{{ t('Аккаунтқа кіру') }}</h2>
          <p class="mt-2 text-sm text-slate-500">{{ t('Жалғастыру үшін логин мен құпиясөзді енгізіңіз.') }}</p>
        </div>

        <form class="space-y-5" @submit.prevent="submit">
          <label class="block">
            <span class="mb-2 block text-xs font-bold text-slate-700">{{ t(adminMode ? 'Әкімші логині' : 'Логин немесе ЖСН') }}</span>
            <input
              v-model="identifier"
              class="input-field"
              autocomplete="username"
              :maxlength="adminMode ? 50 : 150"
              :placeholder="t(adminMode ? 'Әкімші логині' : 'Логиніңіз немесе 12 цифрлы ЖСН')"
              required
            >
            <span v-if="!adminMode" class="mt-1.5 block text-[10px] text-slate-400">{{ t('Студент ЖСН-мен не логинмен, оқытушы логинімен кіреді.') }}</span>
          </label>
          <label class="block">
            <span class="mb-2 block text-xs font-bold text-slate-700">{{ t('Құпиясөз') }}</span>
            <span class="relative block">
              <input
                v-model="password"
                class="input-field pr-12"
                :type="showPassword ? 'text' : 'password'"
                autocomplete="current-password"
                :placeholder="t('Құпиясөзіңіз')"
                required
              >
              <button type="button" class="absolute inset-y-0 right-0 grid w-11 place-items-center text-slate-400" @click="showPassword = !showPassword" :aria-label="t('Құпиясөзді көрсету')">
                <Eye v-if="!showPassword" :size="17" /><EyeOff v-else :size="17" />
              </button>
            </span>
          </label>
          <p v-if="errorMessage" class="rounded-xl bg-red-50 px-3 py-2.5 text-xs font-medium text-red-700">{{ errorMessage }}</p>
          <button class="btn-primary w-full !min-h-12" :disabled="busy">
            {{ t(busy ? 'Тексерілуде…' : 'Қауіпсіз кіру') }}
          </button>
        </form>

        <div class="mt-7 flex items-start gap-2 rounded-xl bg-slate-50 p-3.5 text-[11px] leading-relaxed text-slate-500">
          <ShieldCheck :size="15" class="mt-0.5 shrink-0 text-emerald-600" />
          <span>{{ t('Жүйеге кіру деректерін әкімші береді. Өздігінен тіркелу қарастырылмаған.') }}</span>
        </div>
        <button
          type="button"
          class="mt-4 text-xs font-semibold text-slate-500 hover:underline"
          @click="adminMode = !adminMode; identifier = ''; password = ''; errorMessage = ''"
        >{{ t(adminMode ? 'Кіру бетіне қайту' : 'Клиенттерді қолдау қызметі') }}</button>
        <p class="mt-8 text-center text-[10px] text-slate-400">{{ t('Құпиясөз bcrypt арқылы қорғалады · Қауіпсіз сессия') }}</p>
      </div>
    </section>
  </main>
</template>
