export const examinationTypes = ['written', 'oral', 'practical'] as const
export type ExaminationType = typeof examinationTypes[number]
export const examinationInstructionsLimit = 2000

export const examinationTypeLabels: Record<ExaminationType, string> = {
  written: 'Жазбаша',
  oral: 'Ауызша',
  practical: 'Практика'
}

interface ExaminationSubject {
  subject_name: string
  subject_code: string
  group_name: string
  academic_year: string
  term: number
}

export interface ExaminationCourse extends ExaminationSubject {
  id: string
  session_start: string | null
  session_end: string | null
  available: boolean
  teacher_names: string[]
}

export interface Examination extends ExaminationSubject {
  id: string
  course_id: string
  exam_date: string
  start_time: string
  duration_minutes: number
  classroom: string
  exam_type: ExaminationType
  instructions: string | null
}

export interface ExaminationSchedule {
  items: (Examination & { teacher_names: string[] })[]
  courses: ExaminationCourse[]
}

export interface ScheduledExamination extends Examination {
  is_upcoming: boolean
}
