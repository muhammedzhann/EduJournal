import {
  Bell, BookOpen, ClipboardList, GraduationCap, LayoutDashboard,
  Users, UserRound, LibraryBig, Layers3, CalendarDays, CalendarRange, FolderOpen, History, Settings
} from '@lucide/vue'
import type { Component } from 'vue'
import type { UserRole } from '#shared/types/authentication'

export const workspaceNavigation: Record<UserRole, Array<{ label: string; path: string; icon: Component }>> = {
  student: [
    { label: 'Басты бет', path: '/student/dashboard', icon: LayoutDashboard },
    { label: 'Сабақ кестесі', path: '/student/schedule', icon: CalendarDays },
    { label: 'Менің пәндерім', path: '/student/grades', icon: ClipboardList },
    { label: 'Тапсырмалар', path: '/student/assignments', icon: BookOpen },
    { label: 'Емтихан кестесі', path: '/student/examinations', icon: CalendarRange },
    { label: 'Хабарландыру тақтасы', path: '/announcements', icon: Bell },
    { label: 'Баптаулар', path: '/settings', icon: Settings }
  ],
  teacher: [
    { label: 'Басты бет', path: '/teacher/dashboard', icon: LayoutDashboard },
    { label: 'Топтарым', path: '/teacher/groups', icon: Users },
    { label: 'Баға журналы', path: '/teacher/gradebook', icon: ClipboardList },
    { label: 'Тапсырмалар', path: '/teacher/assessments', icon: BookOpen },
    { label: 'Бағалар тарихы', path: '/teacher/grade-audit', icon: History },
    { label: 'Емтихан кестесі', path: '/teacher/examinations', icon: CalendarRange },
    { label: 'Құжаттар', path: '/teacher/documents', icon: FolderOpen },
    { label: 'Хабарландыру тақтасы', path: '/announcements', icon: Bell },
    { label: 'Баптаулар', path: '/settings', icon: Settings }
  ],
  admin: [
    { label: 'Басты бет', path: '/admin/dashboard', icon: LayoutDashboard },
    { label: 'Студенттер', path: '/admin/students', icon: GraduationCap },
    { label: 'Оқытушылар', path: '/admin/teachers', icon: UserRound },
    { label: 'Топтар', path: '/admin/groups', icon: Users },
    { label: 'Пәндер', path: '/admin/subjects', icon: LibraryBig },
    { label: 'Бекітулер', path: '/admin/assignments', icon: Layers3 },
    { label: 'Сабақ кестесі', path: '/admin/schedule', icon: BookOpen },
    { label: 'Емтихандар', path: '/admin/examinations', icon: ClipboardList },
    { label: 'Құжаттар', path: '/admin/documents', icon: FolderOpen },
    { label: 'Семестрлер', path: '/admin/semesters', icon: CalendarRange },
    { label: 'Бағалар тарихы', path: '/admin/grade-audit', icon: History },
    { label: 'Хабарландыру тақтасы', path: '/announcements', icon: Bell },
    { label: 'Баптаулар', path: '/settings', icon: Settings }
  ]
}
