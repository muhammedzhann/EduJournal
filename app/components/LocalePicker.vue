<script setup lang="ts">
import { ChevronDown, Globe } from '@lucide/vue'
import { isAppLocale } from '#shared/constants/locales'

const { locale, setLocale, t } = useLocale()
const { show: showToast } = useToast()
const saving = ref(false)

async function changeLocale(event: Event) {
  if (!(event.target instanceof HTMLSelectElement) || saving.value) return
  const field = event.target
  const value = field.value
  if (!isAppLocale(value)) return
  saving.value = true
  try {
    await setLocale(value)
  } catch {
    field.value = locale.value
    showToast(t('Баптаулар сақталмады.'))
  } finally {
    saving.value = false
  }
}
</script>

<template>
  <label class="relative inline-flex w-fit items-center text-slate-600">
    <Globe :size="16" class="pointer-events-none absolute left-2.5" aria-hidden="true" />
    <select
      :value="locale"
      :disabled="saving"
      class="locale-picker appearance-none rounded-lg border border-slate-200 bg-transparent py-2 pl-8 pr-7 font-medium"
      :aria-label="t('Тіл')"
      @change="changeLocale"
    >
      <option value="kk" lang="kk">Қазақша</option>
      <option value="ru" lang="ru">Русский</option>
      <option value="en" lang="en">English</option>
    </select>
    <ChevronDown :size="13" class="pointer-events-none absolute right-2" aria-hidden="true" />
  </label>
</template>
