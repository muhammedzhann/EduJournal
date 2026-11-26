export type NotificationKind = 'grade_added' | 'grade_changed' | 'grade_removed' | 'assessment_added' | 'schedule_changed' | 'group_changed'

export interface WorkspaceNotification {
  id: string
  kind: NotificationKind
  created_at: string
  read_at: string | null
}

export interface NotificationFeedItem extends Omit<WorkspaceNotification, 'kind'> {
  source: 'personal' | 'announcement'
  kind: NotificationKind | 'announcement'
  title: string | null
  message: string | null
  important: boolean
}

export interface UpcomingExamination {
  id: string
  subject_name: string
  group_name: string
  exam_date: string
  start_time: string
  classroom: string
}
