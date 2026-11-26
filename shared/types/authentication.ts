import type { AppLocale } from '../constants/locales'

export type UserRole = 'student' | 'teacher' | 'admin'

export interface AuthUser {
  id: string
  username: string
  role: UserRole
  fullName: string
  isActive: boolean
  studentId: string | null
  teacherId: string | null
  groupId: string | null
  avatarVersion: string | null
  showNotifications: boolean
  locale: AppLocale | null
}
