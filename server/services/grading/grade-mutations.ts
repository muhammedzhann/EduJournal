import type { PoolClient } from 'pg'
import { withTransaction } from '../../utils/db'
import type { GradeInput } from '../../utils/grade-schema'

interface TeacherActor {
  userId: string
  teacherId: string
}

async function setGradeAuditActor(client: PoolClient, userId: string) {
  await client.query("SELECT set_config('edujournal.actor_user_id', $1, TRUE)", [userId])
}

export async function saveGrade(actor: TeacherActor, input: GradeInput) {
  return withTransaction(async (client) => {
    await setGradeAuditActor(client, actor.userId)
    const result = await client.query(
      `INSERT INTO public.grades (student_id, assessment_id, score, is_absent)
       SELECT s.id, a.id, CASE WHEN $4 THEN 0 ELSE $3::numeric END, $4
       FROM public.students s
       JOIN public.assessments a ON a.id = $2
       JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
       JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
       WHERE s.id = $1
         AND ta.teacher_id = $5
         AND s.group_id = gs.group_id
       FOR SHARE OF s, a, ta
       ON CONFLICT (student_id, assessment_id)
       DO UPDATE SET score = EXCLUDED.score, is_absent = EXCLUDED.is_absent,
                     graded_at = CURRENT_TIMESTAMP
       RETURNING id, student_id, assessment_id, score, is_absent, graded_at, updated_at`,
      [input.studentId, input.assessmentId, input.score ?? null, input.isAbsent === true, actor.teacherId]
    )
    if (!result.rows[0]) {
      throw createError({ statusCode: 403, message: 'Бұл студент пен тапсырмаға баға қоюға рұқсатыңыз жоқ.' })
    }
    return { grade: result.rows[0] }
  })
}

export async function removeGrade(actor: TeacherActor, assessmentId: string, studentId: string) {
  return withTransaction(async (client) => {
    await setGradeAuditActor(client, actor.userId)
    const { rows } = await client.query<{ allowed: boolean; removed: boolean }>(
      `WITH permitted AS MATERIALIZED (
         SELECT a.id AS assessment_id, s.id AS student_id
         FROM public.assessments a
         JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
         JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
         JOIN public.students s ON s.id = $2 AND s.group_id = gs.group_id
         WHERE a.id = $1 AND ta.teacher_id = $3
         FOR SHARE OF a, ta, s
       ), deleted AS (
         DELETE FROM public.grades gr USING permitted p
         WHERE gr.assessment_id = p.assessment_id AND gr.student_id = p.student_id
         RETURNING gr.id
       )
       SELECT EXISTS (SELECT 1 FROM permitted) AS allowed,
              EXISTS (SELECT 1 FROM deleted) AS removed`,
      [assessmentId, studentId, actor.teacherId]
    )
    if (!rows[0]?.allowed) {
      throw createError({ statusCode: 403, message: 'Бұл студенттің бағасын өзгертуге рұқсатыңыз жоқ.' })
    }
    return { success: true, removed: rows[0].removed }
  })
}

export async function clearAssessmentGrades(actor: TeacherActor, assessmentId: string) {
  return withTransaction(async (client) => {
    await setGradeAuditActor(client, actor.userId)
    const assessment = await client.query(
      `SELECT a.id FROM public.assessments a
       JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
       WHERE a.id = $1 AND ta.teacher_id = $2
       FOR UPDATE OF a FOR SHARE OF ta`,
      [assessmentId, actor.teacherId]
    )
    if (!assessment.rows[0]) throw createError({ statusCode: 404, message: 'Бағалау табылмады.' })

    const grades = await client.query(
      'DELETE FROM public.grades WHERE assessment_id = $1 RETURNING id',
      [assessmentId]
    )
    return { success: true, clearedGrades: grades.rowCount ?? 0 }
  })
}
