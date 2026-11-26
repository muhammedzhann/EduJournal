export const documentCategories = ['identity', 'academic', 'system', 'other'] as const
export const teacherDocumentCategories = ['academic', 'other'] as const
export type DocumentCategory = typeof documentCategories[number]

export const documentCategoryLabels: Record<DocumentCategory, string> = {
  identity: 'Жеке құжат',
  academic: 'Оқу құжаты',
  system: 'Жүйелік құжат',
  other: 'Басқа'
}

export interface DocumentEntry {
  id: string
  file_name: string
  category: DocumentCategory
  description: string
  student_name: string | null
  uploaded_date: string | null
  byte_size: number
  source?: 'assessment' | 'library' | 'shared'
  can_share?: boolean
  shared_teacher_ids?: string[]
}

export interface DocumentStudent {
  id: string
  full_name: string
  student_number: string
}

export interface DocumentTeacher {
  id: string
  full_name: string
}
