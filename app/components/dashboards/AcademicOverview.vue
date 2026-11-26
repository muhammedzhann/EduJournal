<script setup lang="ts">
import { ArrowUpRight, BookOpen, ClipboardList, GraduationCap, Layers3, Users } from '@lucide/vue'
import { workspaceNavigation } from '~/utils/workspace-navigation'
import { apiFetch, text, type DashboardRow as Row } from '~/utils/dashboard-api'
const props = defineProps<{ role: 'teacher' | 'admin' }>()
const role = toRef(props, 'role')
const { t } = useLocale()
const navItems = computed(() => workspaceNavigation[props.role])
const { data, rows, loading, errorMessage, loadPage } = useDashboardData(async () => {
  if (props.role === 'admin') return { stats: await apiFetch<Row>('/api/admin/stats') }
  const [overview, groups] = await Promise.all([
    apiFetch<Row>('/api/teacher/dashboard'),
    apiFetch<{ items: Row[] }>('/api/teacher/groups')
  ])
  return { overview, items: groups.items }
})

const dashboardMetrics = computed(() => {
  const info = (data.value.stats ?? data.value.overview ?? {}) as Row
  if (role.value === 'admin') return [
    { label: t('Студенттер'), value: metricValue(info.students), detail: t('Тіркелген студент саны'), icon: GraduationCap, tone: 'blue' as const },
    { label: t('Оқытушылар'), value: metricValue(info.teachers), detail: t('Белсенді оқытушылар'), icon: Users, tone: 'violet' as const },
    { label: t('Пәндер'), value: metricValue(info.subjects), detail: t('Оқу жоспарындағы пәндер'), icon: BookOpen, tone: 'green' as const },
    { label: t('Орташа балл'), value: metricValue(info.average_score, '—'), detail: t('Салмақталған пән бағалары'), icon: ClipboardList, tone: 'orange' as const }
  ]
  return [
    { label: t('Топтарым'), value: metricValue(info.group_count), detail: t('Сізге бекітілген топ'), icon: Users, tone: 'blue' as const },
    { label: t('Пәндер'), value: metricValue(info.subject_count), detail: t('Оқытатын пәндер'), icon: BookOpen, tone: 'violet' as const },
    { label: t('Тапсырмалар'), value: metricValue(info.assessment_count), detail: t('Жоспарланған тапсырма'), icon: Layers3, tone: 'green' as const },
    { label: t('Орташа балл'), value: metricValue(info.average_score, '—'), detail: t('Салмақталған пән бағалары'), icon: ClipboardList, tone: 'orange' as const }
  ]
})

function metricValue(value: unknown, fallback: string | number = 0): string | number {
  return typeof value === 'string' || typeof value === 'number' ? value : fallback
}

</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <div class="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
      <MetricCard v-for="metric in dashboardMetrics" :key="metric.label" v-bind="metric" />
    </div>
    <div class="mt-6 grid gap-5 xl:grid-cols-[1.4fr_.8fr]">
      <section v-if="role === 'teacher'" class="surface overflow-hidden">
        <div class="card-heading">
          <h3 class="card-title text-slate-900">{{ t('Топтарым') }}</h3>
          <Layers3 :size="18" class="text-blue-500" />
        </div>
        <div class="table-wrap">
          <table>
            <thead><tr><th>{{ t('Топ / курс') }}</th><th>{{ t('Пән · семестр') }}</th><th>{{ t('Студент') }}</th></tr></thead>
            <tbody>
              <tr v-for="item in rows().slice(0, 5)" :key="String(item.id)">
                <td class="font-semibold text-slate-700">{{ item.group_name }} · {{ item.course_number }} {{ t('курс') }}</td>
                <td>
                  <ul v-if="Array.isArray(item.subjects) && item.subjects.length" class="space-y-1">
                    <li v-for="subject in (item.subjects as Row[])" :key="`${subject.id}:${subject.term}`">
                      {{ subject.name }} · {{ subject.term }}-{{ t('семестр') }}
                    </li>
                  </ul>
                  <span v-else class="text-slate-400">{{ t('Пән бекітілмеген') }}</span>
                </td>
                <td>{{ item.student_count ?? 0 }}</td>
              </tr>
              <tr v-if="!rows().length"><td colspan="3" class="py-10 text-center text-slate-400">{{ t('Сізге топтар бекітілмеген.') }}</td></tr>
            </tbody>
          </table>
        </div>
      </section>
      <section v-else class="surface card-padding">
        <div class="flex items-center justify-between">
          <div><h3 class="card-title text-slate-900">{{ t('Әкімші әрекеттері') }}</h3><p class="mt-1 text-xs text-slate-400">{{ t('Негізгі бөлімдерге өтіңіз') }}</p></div>
          <Layers3 :size="18" class="text-blue-500" />
        </div>
        <div class="mt-4 grid grid-cols-2 gap-2">
          <NuxtLink v-for="item in navItems.filter((link) => link.path !== '/admin/dashboard').slice(0, 4)" :key="item.path" :to="item.path" class="rounded-xl border border-slate-100 p-3 text-xs font-semibold text-slate-600 hover:bg-slate-50">{{ t(item.label) }} <ArrowUpRight :size="13" class="ml-1 inline text-blue-600" /></NuxtLink>
        </div>
      </section>
      <section class="surface card-padding">
        <div class="flex items-center justify-between"><div><h3 class="card-title text-slate-900">{{ t('Оқу белсенділігі') }}</h3><p class="mt-1 text-xs text-slate-400">{{ t('Ағымдағы семестр') }}</p></div><div class="grid h-9 w-9 place-items-center rounded-xl bg-emerald-50 text-emerald-600"><ArrowUpRight :size="17" /></div></div>
        <div class="mt-4 flex items-end gap-2">
          <span class="metric-value font-bold tracking-tight text-slate-900">{{ role === 'admin' ? text((data.stats as Row | undefined)?.active_accounts ?? 0) : text((data.overview as Row | undefined)?.graded_count ?? 0) }}</span>
          <span class="pb-1 text-xs text-slate-400">{{ t(role === 'admin' ? 'белсенді аккаунт' : 'баға қойылды') }}</span>
        </div>

        <p class="mt-3 text-xs text-slate-400">{{ role === 'admin' ? `${text((data.stats as Row | undefined)?.groups ?? 0)} ${t('оқу тобы жүйеде бар')}` : t('Ағымдағы семестр') }}</p>
      </section>
    </div>
  </DashboardsDashboardDataState>
</template>
