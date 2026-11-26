<script setup lang="ts">
import { LogOut } from '@lucide/vue'
import type { AuthUser } from '#shared/types/authentication'
import { workspaceNavigation } from '~/utils/workspace-navigation'

const props = defineProps<{ user: AuthUser; currentPath: string }>()
const { t } = useLocale()
const { logout } = useSession()
const items = computed(() => workspaceNavigation[props.user.role])
const initials = computed(() => props.user.fullName.trim().split(/\s+/).slice(0, 2)
  .map((name) => [...name][0]).join(''))
const roleLabel = computed(() => t(props.user.role === 'admin' ? 'Әкімші'
  : props.user.role === 'teacher' ? 'Оқытушы' : 'Студент'))
</script>

<template>
  <aside class="workspace-sidebar flex h-full flex-col overflow-hidden px-4 pt-6">
    <NuxtLink to="/" class="mb-7 flex shrink-0 items-center px-2">
      <AppBrand />
    </NuxtLink>
    <nav class="min-h-0 flex-1 space-y-1 overflow-y-auto pb-3">
      <NuxtLink
        v-for="item in items"
        :key="item.path"
        :to="item.path"
        :aria-current="currentPath === item.path ? 'page' : undefined"
        class="flex items-center nav-item gap-3 rounded-xl px-3 py-2 transition"
        :class="currentPath === item.path
          ? 'bg-blue-50 text-blue-700'
          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'"
      >
        <component :is="item.icon" :size="17" :stroke-width="1.9" class="shrink-0" />
        {{ t(item.label) }}
        <span v-if="currentPath === item.path" class="ml-auto h-1.5 w-1.5 rounded-full bg-blue-600" />
      </NuxtLink>
    </nav>
    <footer class="shrink-0 border-t border-slate-200 py-3">
      <div class="flex min-w-0 items-center gap-2 rounded-xl bg-slate-50 px-2 py-2">
        <span class="grid h-8 w-8 shrink-0 place-items-center overflow-hidden rounded-lg bg-blue-50 text-xs font-bold text-blue-700" aria-hidden="true">
          <img v-if="user.avatarVersion" :src="`/api/settings/avatar?v=${encodeURIComponent(user.avatarVersion)}`" alt="" class="h-full w-full object-cover">
          <span v-else>{{ initials }}</span>
        </span>
        <div class="min-w-0 flex-1">
          <p class="person-name truncate text-slate-900" :title="user.fullName">{{ user.fullName }}</p>
          <p class="truncate text-xs text-slate-500" :title="user.username">{{ roleLabel }} · {{ user.username }}</p>
        </div>
        <button type="button" class="toolbar-button shrink-0" :title="t('Шығу')" :aria-label="t('Шығу')" @click="logout">
          <LogOut :size="17" aria-hidden="true" />
        </button>
      </div>
    </footer>
  </aside>
</template>
