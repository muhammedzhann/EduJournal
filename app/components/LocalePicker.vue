<script setup lang="ts">
import type { AppLocale } from '../composables/useLocale'

const { locale, setLocale } = useLocale()
const { t } = useLocale()

function changeLocale(event: Event) {
  const value = (event.target as HTMLSelectElement).value
  if (value === 'kk' || value === 'ru' || value === 'en') setLocale(value)
}
</script>

<template>
  <select
    :value="locale"
    class="locale-picker rounded-lg border border-slate-200 bg-transparent px-2 py-2 text-[11px] font-semibold text-slate-600 outline-none"
    :aria-label="t('Тіл')"
    @change="changeLocale"
  >
    <option value="kk">ҚАЗ</option>
    <option value="ru">РУС</option>
    <option value="en">ENG</option>
  </select>
</template>
