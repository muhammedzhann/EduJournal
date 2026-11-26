<script setup lang="ts">
import { Users } from '@lucide/vue'
import { apiFetch, type DashboardRow as Row } from '~/utils/dashboard-api'
const { t } = useLocale()
const { rows, loading, errorMessage, loadPage } = useDashboardData(() => apiFetch<Row>('/api/teacher/groups'))
const expandedTeacherGroups = ref<Record<string, boolean>>({})
function toggleTeacherGroup(groupId: unknown) {
  const key = String(groupId)
  expandedTeacherGroups.value[key] = !expandedTeacherGroups.value[key]
}

function teacherGroupTerms(group: Row) {
  const subjects = Array.isArray(group.subjects) ? group.subjects as Row[] : []
  return [...new Set(subjects.map((subject) => String(subject.term)).filter((term) => term && term !== 'undefined'))]
    .sort()
}
</script>

<template>
  <DashboardsDashboardDataState :loading="loading" :error-message="errorMessage" @retry="loadPage">
    <section class="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
      <article v-for="item in rows()" :key="String(item.id)" class="surface card-padding">
        <div class="flex items-start justify-between"><span class="grid h-11 w-11 place-items-center rounded-xl bg-blue-50 text-blue-600"><Users :size="19" /></span><span class="status-pill">{{ Array.isArray(item.subjects) ? item.subjects.length : 0 }} {{ t('пән') }}</span></div>
        <h3 class="card-title mt-4 text-slate-900">{{ item.group_name }} · {{ item.course_number }} {{ t('курс') }}</h3>
        <p class="mt-1 text-xs font-medium text-slate-500">{{ teacherGroupTerms(item).map((term) => `${term}-${t('семестр')}`).join(' · ') || t('Семестр бекітілмеген') }}</p>
        <div class="mt-4 border-t border-slate-100 pt-4">
          <p class="text-xs font-bold uppercase tracking-wide text-slate-400">{{ t('Пәндер') }}</p>
          <ul class="mt-2 space-y-2">
            <li v-for="subject in (Array.isArray(item.subjects) ? item.subjects as Row[] : [])" :key="`${subject.id}:${subject.term}`" class="flex items-center justify-between gap-2 text-xs">
              <span class="font-semibold text-slate-700">{{ subject.name }}</span>
            </li>
            <li v-if="!Array.isArray(item.subjects) || !item.subjects.length" class="text-xs text-slate-400">{{ t('Пәндер бекітілмеген.') }}</li>
          </ul>
        </div>
        <button
          class="mt-4 flex w-full items-center justify-between border-t border-slate-100 pt-4 control-text"
          :aria-expanded="Boolean(expandedTeacherGroups[String(item.id)])"
          @click="toggleTeacherGroup(item.id)"
        >
          <span class="text-slate-500">{{ t('Студенттер') }}</span>
          <span class="font-bold text-blue-700">{{ item.student_count }} {{ t('студент') }} · {{ t(expandedTeacherGroups[String(item.id)] ? 'Жасыру' : 'Көру') }}</span>
        </button>
        <ul v-if="expandedTeacherGroups[String(item.id)]" class="mt-3 max-h-56 space-y-2 overflow-y-auto rounded-xl bg-slate-50 p-3">
          <li v-for="student in (Array.isArray(item.students) ? item.students as Row[] : [])" :key="String(student.id)" class="flex items-center justify-between gap-2 text-xs">
            <span class="person-name text-slate-700">{{ student.full_name }}</span>
          </li>
          <li v-if="!Array.isArray(item.students) || !item.students.length" class="text-xs text-slate-400">{{ t('Бұл топта студент жоқ.') }}</li>
        </ul>
      </article>
      <div v-if="!rows().length" class="surface col-span-full grid min-h-40 place-items-center text-sm text-slate-400">{{ t('Сізге топтар бекітілмеген.') }}</div>
    </section>
  </DashboardsDashboardDataState>
</template>
