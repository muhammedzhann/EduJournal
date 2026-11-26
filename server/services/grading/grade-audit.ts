import type { GradeAuditEvent, GradeAuditFilters, GradeAuditGroup, GradeAuditResponse } from '#shared/types/grade-audit'
import { query } from '../../utils/db'

interface GradeAuditPage extends GradeAuditFilters {
  before: string | null
  teacherId?: string
  assessmentId?: string
}

export async function getGradeAuditPage({
  before, teacherId, assessmentId, search, groupId, operation, from, to
}: GradeAuditPage): Promise<GradeAuditResponse> {
  const limit = 50
  const result = await query<GradeAuditEvent>(
    `SELECT audit.id, audit.grade_id, audit.student_id, audit.student_name, audit.student_number,
            audit.group_name, audit.subject_name, audit.subject_code, audit.academic_year, audit.semester_term,
            audit.assessment_id, audit.assessment_title,
            audit.actor_user_id, audit.actor_name, audit.actor_username, audit.operation,
            audit.previous_score, audit.previous_is_absent,
            audit.next_score, audit.next_is_absent, to_char(audit.changed_at AT TIME ZONE 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS.MS"Z"') AS changed_at
     FROM public.grade_audit_events audit
     WHERE ($1::BIGINT IS NULL OR audit.id < $1)
       AND ($2::BIGINT IS NULL OR audit.assessment_id = $2)
       AND ($3::BIGINT IS NULL OR EXISTS (
         SELECT 1 FROM public.assessments a
         JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
         WHERE a.id = audit.assessment_id AND ta.teacher_id = $3
       ))
       AND ($4::TEXT IS NULL OR strpos(
         lower(concat_ws(chr(10), audit.student_name, audit.student_number,
                         audit.actor_name, audit.actor_username, audit.subject_name,
                         audit.subject_code, audit.assessment_title, audit.group_name)),
         lower($4)
       ) > 0)
       AND ($5::BIGINT IS NULL OR audit.group_id = $5)
       AND ($6::TEXT IS NULL OR audit.operation = $6)
       AND ($7::DATE IS NULL OR audit.changed_at >= $7::TIMESTAMP AT TIME ZONE 'Asia/Almaty')
       AND ($8::DATE IS NULL OR audit.changed_at < ($8::DATE + 1)::TIMESTAMP AT TIME ZONE 'Asia/Almaty')
     ORDER BY audit.id DESC
     LIMIT $9`,
    [before, assessmentId ?? null, teacherId ?? null, search ?? null, groupId ?? null,
      operation ?? null, from ?? null, to ?? null, limit + 1]
  )

  const events = result.rows.slice(0, limit)
  return { events, nextCursor: result.rows.length > limit ? events.at(-1)?.id ?? null : null }
}

export async function getGradeAuditGroups(): Promise<GradeAuditGroup[]> {
  const result = await query<GradeAuditGroup>(
    `SELECT id, name
     FROM (
       SELECT DISTINCT ON (audit.group_id) audit.group_id AS id, audit.group_name AS name
       FROM public.grade_audit_events audit
       WHERE audit.group_id IS NOT NULL AND audit.group_name IS NOT NULL
       ORDER BY audit.group_id, audit.id DESC
     ) groups
     ORDER BY name, id`
  )
  return result.rows
}
