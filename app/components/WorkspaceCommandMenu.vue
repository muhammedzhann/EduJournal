<script setup lang="ts">
import { ArrowUpRight, Search, X } from '@lucide/vue'
import type { UserRole } from '#shared/types/authentication'
import { workspaceNavigation } from '~/utils/workspace-navigation'

const props = defineProps<{ role: UserRole }>()
const { locale, t } = useLocale()
const dialog = useTemplateRef('dialog')
const field = useTemplateRef('field')
const query = ref('')
const results = computed(() => {
  const search = query.value.trim().toLocaleLowerCase(locale.value)
  return workspaceNavigation[props.role].filter(({ label, path }) =>
    t(label).toLocaleLowerCase(locale.value).includes(search) || path.includes(search)
  )
})

function open() {
  if (!dialog.value || dialog.value.open || document.querySelector('dialog[open]')) return
  query.value = ''
  dialog.value.showModal()
  field.value?.focus()
}

function shortcut(event: KeyboardEvent) {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k' && !event.altKey && !event.shiftKey) {
    event.preventDefault()
    open()
  }
}

async function selectFirst() {
  if (!results.value[0]) return
  dialog.value?.close()
  await navigateTo(results.value[0].path)
}

onMounted(() => window.addEventListener('keydown', shortcut))
onBeforeUnmount(() => window.removeEventListener('keydown', shortcut))
</script>

<template>
  <button class="toolbar-button w-32 !justify-start border border-slate-200 bg-slate-50 !px-3 md:w-48" type="button" :title="t('Бөлімді іздеу')" :aria-label="t('Бөлімді іздеу')" aria-keyshortcuts="Meta+K Control+K" aria-haspopup="dialog" @click="open">
    <Search :size="18" aria-hidden="true" />
    <span class="truncate text-sm" aria-hidden="true">{{ t('Іздеу…') }}</span>
  </button>
  <dialog ref="dialog" class="workspace-dialog" aria-labelledby="workspace-command-title" @click.self="dialog?.close()">
    <div class="dialog-content">
      <div class="dialog-heading">
        <h2 id="workspace-command-title" class="section-title">{{ t('Бөлімді іздеу') }}</h2>
        <button type="button" class="toolbar-button" :title="t('Жабу')" :aria-label="t('Жабу')" @click="dialog?.close()">
          <X :size="19" aria-hidden="true" />
        </button>
      </div>
      <input ref="field" v-model="query" type="search" class="input-field" :aria-label="t('Бөлімді іздеу')" :placeholder="t('Іздеу…')" @keydown.enter.prevent="selectFirst">
      <ul v-if="results.length" class="mt-3 space-y-1">
        <li v-for="item in results" :key="item.path">
          <NuxtLink :to="item.path" class="command-result" @click="dialog?.close()">
            <component :is="item.icon" :size="18" aria-hidden="true" />
            {{ t(item.label) }}
            <ArrowUpRight class="ml-auto" :size="15" aria-hidden="true" />
          </NuxtLink>
        </li>
      </ul>
      <p v-else class="mt-4 text-sm text-slate-500" role="status">{{ t('Нәтиже табылмады') }}</p>
    </div>
  </dialog>
</template>
