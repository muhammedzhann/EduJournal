<script setup lang="ts">
import { BookOpen, CalendarDays, MapPin, UsersRound } from '@lucide/vue'

defineProps<{
  years: string[]
  semesters: { value: string; label: string }[]
  metrics: { lessons: number; subjects: number; teachers: number; rooms: number }
}>()

const year = defineModel<string>('year', { required: true })
const semester = defineModel<string>('semester', { required: true })
const { t, locale } = useLocale()
const formatNumber = computed(() => new Intl.NumberFormat(locale.value))
const metricsList = [
  { key: 'lessons', label: 'Сабақтар саны', icon: CalendarDays },
  { key: 'subjects', label: 'Пәндер', icon: BookOpen },
  { key: 'teachers', label: 'Оқытушылар', icon: UsersRound },
  { key: 'rooms', label: 'Аудиториялар', icon: MapPin }
] as const
</script>

<template>
  <div class="surface card-padding mb-4 grid gap-4 sm:grid-cols-[minmax(0,14rem)_minmax(0,20rem)]">
    <label class="min-w-0 flex-1 text-xs font-semibold text-slate-600 sm:max-w-56">
      {{ t('Оқу жылы') }}
      <select v-model="year" class="input-field mt-1.5">
        <option value="">{{ t('Барлық оқу жылдары') }}</option>
        <option v-for="item in years" :key="item" :value="item">{{ item }}</option>
      </select>
    </label>
    <label class="min-w-0 flex-1 text-xs font-semibold text-slate-600 sm:max-w-80">
      {{ t('Семестр') }}
      <select v-model="semester" class="input-field mt-1.5">
        <option value="">{{ t('Барлық семестрлер') }}</option>
        <option v-for="item in semesters" :key="item.value" :value="item.value">{{ item.label }}</option>
      </select>
    </label>
  </div>

  <dl class="mb-5 grid grid-cols-2 gap-3 xl:grid-cols-4">
    <div v-for="item in metricsList" :key="item.key" class="surface relative flex min-w-0 flex-col gap-2 p-4 sm:p-6 md:p-7">
      <dt class="order-2 break-words text-sm font-semibold text-slate-600">{{ t(item.label) }}</dt>
      <dd class="order-1 flex items-center justify-between gap-2 metric-value font-bold tabular-nums text-slate-900">
        {{ formatNumber.format(metrics[item.key]) }}
        <component :is="item.icon" :size="19" class="shrink-0 text-blue-600" aria-hidden="true" />
      </dd>
    </div>
  </dl>
</template>
