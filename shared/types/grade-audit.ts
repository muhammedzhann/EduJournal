export const gradeAuditOperations = ['INSERT', 'UPDATE', 'DELETE'] as const
export type GradeAuditOperation = typeof gradeAuditOperations[number]

export interface GradeAuditEvent {
  id: string
  grade_id: string
  student_id: string
  student_name: string | null
  student_number: string | null
  group_name: string | null
  subject_name: string | null
  subject_code: string | null
  academic_year: string | null
  semester_term: number | null
  assessment_id: string
  assessment_title: string | null
  actor_user_id: string | null
  actor_name: string | null
  actor_username: string | null
  operation: GradeAuditOperation
  previous_score: string | null
  previous_is_absent: boolean | null
  next_score: string | null
  next_is_absent: boolean | null
  changed_at: string
}

export interface GradeAuditFilters {
  search?: string
  groupId?: string
  operation?: GradeAuditOperation
  from?: string
  to?: string
}

export interface GradeAuditGroup {
  id: string
  name: string
}

export interface GradeAuditResponse {
  events: GradeAuditEvent[]
  nextCursor: string | null
}
