<script setup lang="ts">
import {
  BookOpen, ClipboardList, GraduationCap, LayoutDashboard,
  Users, UserRound, LibraryBig, Layers3
} from '@lucide/vue'
import type { Component } from 'vue'
import type { UserRole } from '../../server/utils/auth'

const props = defineProps<{ role: UserRole; currentPath: string }>()
const { t } = useLocale()
const navigation: Record<UserRole, Array<{ label: string; path: string; icon: Component }>> = {
  student: [
    { label: 'Басты бет', path: '/student/dashboard', icon: LayoutDashboard },
    { label: 'Сабақ кестесі', path: '/student/schedule', icon: BookOpen },
    { label: 'Бағаларым', path: '/student/grades', icon: ClipboardList },
    { label: 'Профиль', path: '/student/profile', icon: UserRound }
  ],
  teacher: [
    { label: 'Басты бет', path: '/teacher/dashboard', icon: LayoutDashboard },
    { label: 'Топтарым', path: '/teacher/groups', icon: Users },
    { label: 'Баға журналы', path: '/teacher/gradebook', icon: ClipboardList },
    { label: 'Тапсырмалар', path: '/teacher/assessments', icon: BookOpen }
  ],
  admin: [
    { label: 'Басты бет', path: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Студенттер', path: '/admin/students', icon: GraduationCap },
    { label: 'Оқытушылар', path: '/admin/teachers', icon: UserRound },
    { label: 'Топтар', path: '/admin/groups', icon: Users },
    { label: 'Пәндер', path: '/admin/subjects', icon: LibraryBig },
    { label: 'Бекітулер', path: '/admin/assignments', icon: Layers3 },
    { label: 'Сабақ кестесі', path: '/admin/schedule', icon: BookOpen }
  ]
}

const items = computed(() => navigation[props.role])
</script>

<template>
  <aside class="flex h-full flex-col border-r border-slate-200/80 bg-white px-4 py-6">
    <NuxtLink to="/" class="mb-9 flex items-center gap-3 px-2">
      <span class="grid h-10 w-10 place-items-center rounded-xl bg-blue-600 text-white shadow-lg shadow-blue-200">
        <BookOpen :size="21" />
      </span>
      <span>
        <span class="block text-[17px] font-extrabold tracking-tight text-slate-900">EduJournal</span>
        <span class="block text-[10px] font-semibold uppercase tracking-[.15em] text-slate-400">Университет порталы</span>
      </span>
    </NuxtLink>
    <p class="mb-3 px-3 text-[10px] font-bold uppercase tracking-[.16em] text-slate-400">Жұмыс кеңістігі</p>
    <nav class="space-y-1">
      <NuxtLink
        v-for="item in items"
        :key="item.path"
        :to="item.path"
        class="flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-semibold transition"
        :class="currentPath === item.path
          ? 'bg-blue-50 text-blue-700'
          : 'text-slate-500 hover:bg-slate-50 hover:text-slate-800'"
      >
        <component :is="item.icon" :size="17" :stroke-width="1.9" />
        {{ t(item.label) }}
        <span v-if="currentPath === item.path" class="ml-auto h-1.5 w-1.5 rounded-full bg-blue-600" />
      </NuxtLink>
    </nav>
  </aside>
</template>
