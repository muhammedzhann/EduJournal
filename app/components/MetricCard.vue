<script setup lang="ts">
import type { Component } from 'vue'

defineProps<{
  label: string
  value: string | number
  detail: string
  icon: Component
  tone?: 'blue' | 'violet' | 'green' | 'orange'
}>()
const { t } = useLocale()

const tones = {
  blue: 'bg-blue-50 text-blue-600',
  violet: 'bg-violet-50 text-violet-600',
  green: 'bg-emerald-50 text-emerald-600',
  orange: 'bg-orange-50 text-orange-600'
}
</script>

<template>
  <div class="surface p-5">
    <div class="flex items-start justify-between">
      <div>
        <p class="text-xs font-semibold text-slate-500">{{ t(label) }}</p>
        <p class="mt-3 text-[28px] font-extrabold tracking-tight text-slate-900">{{ value ?? '—' }}</p>
      </div>
      <span class="grid h-10 w-10 place-items-center rounded-xl" :class="tones[tone ?? 'blue']">
        <component :is="icon" :size="19" />
      </span>
    </div>
    <p class="mt-3 text-[11px] text-slate-400">{{ t(detail) }}</p>
  </div>
</template>
