<script setup lang="ts" generic="T extends boolean | Record<string, unknown> | null">
import { X } from '@lucide/vue'

defineProps<{ title: string; wide?: boolean }>()
const model = defineModel<T>({ required: true })
const { t } = useLocale()
const dialog = ref<HTMLDialogElement | null>(null)
const titleId = useId()

function close() {
  model.value = (typeof model.value === 'boolean' ? false : null) as T
}

watch([model, dialog], ([open, element]) => {
  if (!element) return
  if (open && !element.open) element.showModal()
  if (!open && element.open) element.close()
}, { flush: 'post' })
</script>

<template>
  <dialog
    ref="dialog"
    :aria-labelledby="titleId"
    class="surface m-auto max-h-[85vh] w-[calc(100%-2rem)] overflow-auto card-padding backdrop:bg-slate-900/45"
    :class="wide ? 'max-w-5xl' : 'max-w-xl'"
    @cancel.prevent="close"
    @click.self="close"
  >
    <div v-if="model">
      <div class="mb-4 flex items-center justify-between gap-4">
        <h2 :id="titleId" class="section-title min-w-0 break-words text-slate-900">{{ title }}</h2>
        <button type="button" class="grid h-9 w-9 shrink-0 place-items-center rounded-lg text-slate-500 hover:bg-slate-50" :aria-label="t('Жабу')" @click="close">
          <X :size="17" />
        </button>
      </div>
      <slot />
    </div>
  </dialog>
</template>
