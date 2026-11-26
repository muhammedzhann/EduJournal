<script setup lang="ts">
import { Menu } from '@lucide/vue'
import type { AuthUser } from '#shared/types/authentication'

defineProps<{ user: AuthUser }>()
const emit = defineEmits<{ toggleMenu: [] }>()
const { t } = useLocale()
</script>

<template>
  <header class="workspace-header flex min-h-[58px] items-center justify-between gap-3 px-3 md:px-8">
    <div class="flex items-center gap-1">
      <button
        type="button"
        class="toolbar-button"
        :title="t('Мәзірді ашу')"
        :aria-label="t('Мәзірді ашу')"
        @click="emit('toggleMenu')"
      >
        <Menu :size="19" aria-hidden="true" />
      </button>
      <WorkspaceCommandMenu :role="user.role" />
    </div>
    <WorkspaceNotifications :key="`${user.id}:${user.showNotifications}`" :role="user.role" />
  </header>
</template>
