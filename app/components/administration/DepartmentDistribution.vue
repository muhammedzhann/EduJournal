<script setup lang="ts">
import { BookOpen, UsersRound } from '@lucide/vue'

defineProps<{
  departments: { name: string; teacherCount: number; subjectCount: number }[]
}>()
const { locale, t } = useLocale()
const formatNumber = computed(() => new Intl.NumberFormat(locale.value))
</script>

<template>
  <section class="surface card-padding mt-6" aria-labelledby="department-distribution-title">
    <h3 id="department-distribution-title" class="section-title mb-4 text-slate-900">
      {{ t('Кафедралар бойынша шолу') }}
    </h3>
    <p v-if="!departments.length" class="text-sm text-slate-500">{{ t('Кафедралар әлі қосылмаған') }}</p>
    <ul v-else class="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
      <li v-for="department in departments" :key="department.name" class="department-card min-w-0 rounded-2xl p-4 md:p-5">
        <h4 class="card-title break-words text-slate-900">{{ department.name }}</h4>
        <dl class="mt-3 space-y-2 text-sm text-slate-600">
          <div class="flex items-center gap-2">
            <dt class="flex items-center gap-2">
              <UsersRound :size="17" class="department-icon shrink-0" aria-hidden="true" /> {{ t('Оқытушылар') }}
            </dt>
            <dd class="ml-auto font-semibold tabular-nums text-slate-900">{{ formatNumber.format(department.teacherCount) }}</dd>
          </div>
          <div class="flex items-center gap-2">
            <dt class="flex items-center gap-2">
              <BookOpen :size="17" class="department-icon shrink-0" aria-hidden="true" /> {{ t('Пәндер') }}
            </dt>
            <dd class="ml-auto font-semibold tabular-nums text-slate-900">{{ formatNumber.format(department.subjectCount) }}</dd>
          </div>
        </dl>
      </li>
    </ul>
  </section>
</template>

<style scoped>
.department-card {
  border: 1px solid var(--separator);
  background-color: color-mix(in srgb, var(--surface-muted) 28%, var(--surface));
}

.department-icon {
  color: var(--accent);
}
</style>
