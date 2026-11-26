BEGIN;

ALTER TABLE public.grade_audit_events
    ADD COLUMN IF NOT EXISTS student_name TEXT,
    ADD COLUMN IF NOT EXISTS student_number TEXT,
    ADD COLUMN IF NOT EXISTS group_id BIGINT,
    ADD COLUMN IF NOT EXISTS group_name TEXT,
    ADD COLUMN IF NOT EXISTS subject_name TEXT,
    ADD COLUMN IF NOT EXISTS subject_code TEXT,
    ADD COLUMN IF NOT EXISTS academic_year TEXT,
    ADD COLUMN IF NOT EXISTS semester_term SMALLINT,
    ADD COLUMN IF NOT EXISTS assessment_title TEXT,
    ADD COLUMN IF NOT EXISTS actor_name TEXT,
    ADD COLUMN IF NOT EXISTS actor_username TEXT;

CREATE OR REPLACE FUNCTION public.grade_audit_context(student_key BIGINT, assessment_key BIGINT, actor_key BIGINT)
RETURNS TABLE (
    student_name TEXT, student_number TEXT, group_id BIGINT, group_name TEXT,
    subject_name TEXT, subject_code TEXT, academic_year TEXT, semester_term SMALLINT,
    assessment_title TEXT, actor_name TEXT, actor_username TEXT
)
LANGUAGE sql STABLE
AS $$
    SELECT student.full_name, student.student_number, course.group_id, cohort.name,
           subject.name, subject.code, semester.academic_year, semester.term,
           assessment.title, teacher.full_name, actor.username
    FROM (SELECT student_key, assessment_key, actor_key) keys
    LEFT JOIN public.students student ON student.id = keys.student_key
    LEFT JOIN public.assessments assessment ON assessment.id = keys.assessment_key
    LEFT JOIN public.teacher_assignments assignment ON assignment.id = assessment.teacher_assignment_id
    LEFT JOIN public.group_subjects course ON course.id = assignment.group_subject_id
    LEFT JOIN public.groups cohort ON cohort.id = course.group_id
    LEFT JOIN public.subjects subject ON subject.id = course.subject_id
    LEFT JOIN public.semesters semester ON semester.id = course.semester_id
    LEFT JOIN public.users actor ON actor.id = keys.actor_key
    LEFT JOIN public.teachers teacher ON teacher.user_id = actor.id;
$$;

-- Existing entries can only recover context still present in the database.
WITH snapshots AS (
    SELECT event.id, context.*
    FROM public.grade_audit_events event
    CROSS JOIN LATERAL public.grade_audit_context(event.student_id, event.assessment_id, event.actor_user_id) context
    WHERE event.student_name IS NULL OR event.assessment_title IS NULL
)
UPDATE public.grade_audit_events event
SET student_name = COALESCE(event.student_name, snapshots.student_name),
    student_number = COALESCE(event.student_number, snapshots.student_number),
    group_id = COALESCE(event.group_id, snapshots.group_id),
    group_name = COALESCE(event.group_name, snapshots.group_name),
    subject_name = COALESCE(event.subject_name, snapshots.subject_name),
    subject_code = COALESCE(event.subject_code, snapshots.subject_code),
    academic_year = COALESCE(event.academic_year, snapshots.academic_year),
    semester_term = COALESCE(event.semester_term, snapshots.semester_term),
    assessment_title = COALESCE(event.assessment_title, snapshots.assessment_title),
    actor_name = COALESCE(event.actor_name, snapshots.actor_name),
    actor_username = COALESCE(event.actor_username, snapshots.actor_username)
FROM snapshots
WHERE event.id = snapshots.id;

CREATE INDEX IF NOT EXISTS grade_audit_events_group_idx
    ON public.grade_audit_events (group_id, id DESC) WHERE group_id IS NOT NULL;

CREATE INDEX IF NOT EXISTS grade_audit_events_changed_at_idx
    ON public.grade_audit_events (changed_at);

CREATE OR REPLACE FUNCTION public.record_grade_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    student_key BIGINT := COALESCE(NEW.student_id, OLD.student_id);
    assessment_key BIGINT := COALESCE(NEW.assessment_id, OLD.assessment_id);
    actor_key BIGINT := NULLIF(current_setting('edujournal.actor_user_id', TRUE), '')::BIGINT;
BEGIN
    IF TG_OP = 'UPDATE'
        AND (OLD.score, OLD.is_absent, OLD.student_id, OLD.assessment_id)
            IS NOT DISTINCT FROM (NEW.score, NEW.is_absent, NEW.student_id, NEW.assessment_id) THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.grade_audit_events
        (grade_id, student_id, assessment_id, actor_user_id, operation,
         previous_score, previous_is_absent, next_score, next_is_absent,
         student_name, student_number, group_id, group_name, subject_name, subject_code,
         academic_year, semester_term, assessment_title, actor_name, actor_username)
    SELECT COALESCE(NEW.id, OLD.id), student_key, assessment_key, actor_key, TG_OP,
           OLD.score, OLD.is_absent, NEW.score, NEW.is_absent, context.*
    FROM public.grade_audit_context(student_key, assessment_key, actor_key) context;
    RETURN NULL;
END;
$$;

COMMIT;
