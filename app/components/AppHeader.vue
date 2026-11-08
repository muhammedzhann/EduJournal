<script setup lang="ts">
import { LockKeyhole, LogOut, Menu, Moon, Sun } from '@lucide/vue'
import type { AuthUser } from '../../server/utils/auth'

defineProps<{ user: AuthUser; title: string; subtitle: string }>()
const emit = defineEmits<{ toggleMenu: [] }>()
const { logout } = useSession()
const { isDark, toggleTheme } = useTheme()
const { t } = useLocale()
</script>

<template>
  <header class="flex h-[76px] items-center justify-between border-b border-slate-200/80 bg-white/90 px-5 backdrop-blur md:px-8">
    <div class="flex min-w-0 items-center gap-3">
      <button
        class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
        :title="t('Мәзірді ашу')"
        :aria-label="t('Мәзірді ашу')"
        @click="emit('toggleMenu')"
      >
        <Menu :size="19" />
      </button>
      <div class="min-w-0">
        <p class="truncate text-[10px] font-bold uppercase tracking-[.15em] text-slate-400">{{ subtitle }}</p>
        <h1 class="truncate text-[18px] font-bold text-slate-900">{{ title }}</h1>
      </div>
    </div>
    <div class="flex items-center gap-2 md:gap-4">
      <LocalePicker />
      <button
        class="grid h-9 w-9 place-items-center rounded-lg text-slate-500 hover:bg-slate-100"
        :title="t(isDark ? 'Жарық режим' : 'Қараңғы режим')"
        :aria-label="t(isDark ? 'Жарық режимге ауысу' : 'Қараңғы режимге ауысу')"
        @click="toggleTheme"
      >
        <Sun v-if="isDark" :size="17" /><Moon v-else :size="17" />
      </button>
      <span class="hidden items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-2 text-[10px] font-semibold text-emerald-700 sm:flex">
        <LockKeyhole :size="12" /> {{ t('Қауіпсіз сессия') }}
      </span>
      <span class="hidden h-8 w-px bg-slate-200 sm:block" />
      <div class="flex items-center gap-2">
        <span class="grid h-9 w-9 place-items-center rounded-xl bg-blue-50 text-xs font-bold text-blue-700">
          {{ user.fullName.split(' ').map((part) => part[0]).slice(0, 2).join('') }}
        </span>
        <span class="hidden max-w-36 sm:block">
          <span class="block truncate text-xs font-bold text-slate-800">{{ user.fullName }}</span>
          <span class="block text-[10px] text-slate-400">{{ t(user.role === 'admin' ? 'Әкімші' : user.role === 'teacher' ? 'Оқытушы' : 'Студент') }}</span>
        </span>
        <button class="ml-1 grid h-8 w-8 place-items-center rounded-lg text-slate-400 hover:bg-slate-50" :title="t('Шығу')" @click="logout">
          <LogOut :size="15" />
        </button>
      </div>
    </div>
  </header>
</template>
