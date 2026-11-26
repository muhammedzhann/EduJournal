-- Initial PostgreSQL schema. Safe to re-run: existing tables and rows are kept.
-- Applying this file only creates missing objects; it does not retrofit an
-- existing table. Use migrations/001_initial_schema.sql for additive upgrades.

CREATE TABLE IF NOT EXISTS public.users (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    username VARCHAR(50) NOT NULL UNIQUE,
    password_hash TEXT NOT NULL,
    role VARCHAR(20) NOT NULL CHECK (role IN ('student', 'teacher', 'admin')),
    is_active BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.groups (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(50) NOT NULL UNIQUE,
    course_number INTEGER NOT NULL CHECK (course_number BETWEEN 1 AND 4),
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

ALTER TABLE public.groups ADD COLUMN IF NOT EXISTS archived_at TIMESTAMPTZ;

CREATE TABLE IF NOT EXISTS public.students (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES public.users(id),
    full_name VARCHAR(150) NOT NULL,
    group_id BIGINT NOT NULL REFERENCES public.groups(id),
    student_number VARCHAR(30) NOT NULL UNIQUE,
    national_id CHAR(12),
    CONSTRAINT students_national_id_format_check
        CHECK (national_id IS NULL OR national_id ~ '^[0-9]{12}$')
);

CREATE TABLE IF NOT EXISTS public.teachers (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL UNIQUE REFERENCES public.users(id),
    full_name VARCHAR(150) NOT NULL,
    department VARCHAR(120) NOT NULL
);

CREATE TABLE IF NOT EXISTS public.subjects (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    name VARCHAR(120) NOT NULL UNIQUE,
    code VARCHAR(20) NOT NULL UNIQUE
);

CREATE TABLE IF NOT EXISTS public.semesters (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    academic_year VARCHAR(9) NOT NULL,
    term SMALLINT NOT NULL CHECK (term IN (1, 2)),
    start_date DATE NOT NULL,
    end_date DATE NOT NULL,
    CONSTRAINT semesters_year_term_dates_key UNIQUE (academic_year, term, start_date, end_date),
    CONSTRAINT semesters_date_range_check CHECK (end_date >= start_date)
);

CREATE TABLE IF NOT EXISTS public.group_subjects (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_id BIGINT NOT NULL REFERENCES public.groups(id),
    subject_id BIGINT NOT NULL REFERENCES public.subjects(id),
    semester_id BIGINT NOT NULL REFERENCES public.semesters(id),
    CONSTRAINT group_subjects_unique UNIQUE (group_id, subject_id, semester_id)
);

CREATE TABLE IF NOT EXISTS public.teacher_assignments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_id BIGINT NOT NULL REFERENCES public.teachers(id),
    group_subject_id BIGINT NOT NULL REFERENCES public.group_subjects(id),
    CONSTRAINT teacher_assignments_unique UNIQUE (teacher_id, group_subject_id)
);

CREATE TABLE IF NOT EXISTS public.schedule_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_assignment_id BIGINT NOT NULL REFERENCES public.teacher_assignments(id),
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    classroom VARCHAR(50) NOT NULL,
    CONSTRAINT schedule_entries_time_range_check CHECK (end_time > start_time)
);

ALTER TABLE public.schedule_entries
    ADD COLUMN IF NOT EXISTS lesson_type TEXT CHECK (lesson_type IN ('lecture', 'practical'));

CREATE TABLE IF NOT EXISTS public.assessments (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_assignment_id BIGINT NOT NULL REFERENCES public.teacher_assignments(id),
    title VARCHAR(160) NOT NULL,
    assessment_type VARCHAR(20) NOT NULL
        CHECK (assessment_type IN ('quiz', 'homework', 'exam', 'project', 'participation')),
    assessment_category VARCHAR(16) NOT NULL DEFAULT 'daily'
        CHECK (assessment_category IN ('daily', 'midterm', 'session')),
    assessment_slot SMALLINT,
    assessment_date DATE NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT assessments_category_slot_check CHECK (
        (assessment_category = 'daily' AND assessment_slot IS NULL)
        OR (assessment_category = 'midterm' AND assessment_slot IN (1, 2))
        OR (assessment_category = 'session' AND assessment_slot = 1)
    ),
    CONSTRAINT assessments_assignment_title_date_key
        UNIQUE (teacher_assignment_id, title, assessment_date)
);

CREATE TABLE IF NOT EXISTS public.grades (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id BIGINT NOT NULL REFERENCES public.students(id),
    assessment_id BIGINT NOT NULL REFERENCES public.assessments(id),
    score NUMERIC(5, 2) NOT NULL CHECK (score BETWEEN 0 AND 100),
    is_absent BOOLEAN NOT NULL DEFAULT FALSE,
    graded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT grades_absent_score_check CHECK (NOT is_absent OR score = 0),
    CONSTRAINT grades_student_assessment_unique UNIQUE (student_id, assessment_id)
);

CREATE TABLE IF NOT EXISTS public.auth_sessions (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    token_hash CHAR(64) NOT NULL UNIQUE,
    expires_at TIMESTAMPTZ NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS students_group_id_idx ON public.students(group_id);
CREATE UNIQUE INDEX IF NOT EXISTS students_national_id_unique_idx ON public.students(national_id);
CREATE INDEX IF NOT EXISTS group_subjects_subject_id_idx ON public.group_subjects(subject_id);
CREATE INDEX IF NOT EXISTS teacher_assignments_teacher_id_idx ON public.teacher_assignments(teacher_id);
CREATE INDEX IF NOT EXISTS schedule_entries_assignment_day_time_idx
    ON public.schedule_entries(teacher_assignment_id, day_of_week, start_time);
CREATE INDEX IF NOT EXISTS assessments_assignment_date_idx
    ON public.assessments(teacher_assignment_id, assessment_date);
CREATE INDEX IF NOT EXISTS grades_assessment_id_idx ON public.grades(assessment_id);
CREATE UNIQUE INDEX IF NOT EXISTS assessments_midterm_slot_unique_idx
    ON public.assessments (teacher_assignment_id, assessment_slot)
    WHERE assessment_category = 'midterm';
CREATE UNIQUE INDEX IF NOT EXISTS assessments_session_unique_idx
    ON public.assessments (teacher_assignment_id)
    WHERE assessment_category = 'session';
CREATE INDEX IF NOT EXISTS auth_sessions_expiry_idx ON public.auth_sessions(expires_at);

CREATE OR REPLACE FUNCTION public.calculate_subject_average(
    p_student_id BIGINT,
    p_group_subject_id BIGINT
)
RETURNS NUMERIC
LANGUAGE SQL
STABLE
AS $$
    WITH assessment_scores AS (
        SELECT a.assessment_category, gr.score, gr.is_absent
        FROM public.assessments a
        JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
        JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
        JOIN public.grades gr
          ON gr.assessment_id = a.id AND gr.student_id = p_student_id
        WHERE gs.id = p_group_subject_id
    ),
    components AS (
        SELECT assessment_category,
               SUM(score) / NULLIF(SUM(CASE WHEN is_absent THEN 2 ELSE 1 END), 0) AS score,
               COUNT(*) AS grade_count
        FROM assessment_scores
        GROUP BY assessment_category
    ),
    weighted_components AS (
        SELECT score,
               CASE assessment_category
                   WHEN 'daily' THEN 0.4::NUMERIC
                   WHEN 'midterm' THEN 0.1::NUMERIC * grade_count
                   WHEN 'session' THEN 0.4::NUMERIC
               END AS weight
        FROM components
    )
    SELECT ROUND(SUM(score * weight) / NULLIF(SUM(weight), 0), 1)
    FROM weighted_components
$$;

CREATE OR REPLACE FUNCTION public.validate_grade_assignment()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    student_group_id BIGINT;
    assigned_group_id BIGINT;
BEGIN
    SELECT group_id INTO student_group_id
    FROM public.students
    WHERE id = NEW.student_id;

    SELECT gs.group_id INTO assigned_group_id
    FROM public.assessments a
    JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
    JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
    WHERE a.id = NEW.assessment_id;

    IF student_group_id IS NULL OR assigned_group_id IS NULL
       OR student_group_id <> assigned_group_id THEN
        RAISE EXCEPTION 'Assessment is not assigned to the student''s group'
            USING ERRCODE = 'check_violation';
    END IF;

    IF TG_OP = 'UPDATE' THEN
        NEW.updated_at := CURRENT_TIMESTAMP;
    END IF;

    RETURN NEW;
END;
$$;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_trigger
        WHERE tgname = 'grades_assignment_group_check'
          AND tgrelid = 'public.grades'::regclass
          AND NOT tgisinternal
    ) THEN
        CREATE TRIGGER grades_assignment_group_check
        BEFORE INSERT OR UPDATE OF student_id, assessment_id, score, is_absent
        ON public.grades
        FOR EACH ROW EXECUTE FUNCTION public.validate_grade_assignment();
    END IF;
END;
$$;

-- Grade identifiers are historical snapshots and deliberately have no foreign keys.
CREATE TABLE IF NOT EXISTS public.grade_audit_events (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    grade_id BIGINT NOT NULL,
    student_id BIGINT NOT NULL,
    assessment_id BIGINT NOT NULL,
    actor_user_id BIGINT,
    operation TEXT NOT NULL CHECK (operation IN ('INSERT', 'UPDATE', 'DELETE')),
    previous_score NUMERIC(5, 2),
    previous_is_absent BOOLEAN,
    next_score NUMERIC(5, 2),
    next_is_absent BOOLEAN,
    changed_at TIMESTAMPTZ NOT NULL DEFAULT clock_timestamp()
);

CREATE INDEX IF NOT EXISTS grade_audit_events_assessment_idx
    ON public.grade_audit_events (assessment_id, id DESC);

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

CREATE OR REPLACE TRIGGER grade_audit_events_record
AFTER INSERT OR UPDATE OR DELETE ON public.grades
FOR EACH ROW EXECUTE FUNCTION public.record_grade_audit_event();

-- PostgreSQL arbitrates the counter across application processes.
CREATE TABLE IF NOT EXISTS public.login_rate_limits (
    source_digest CHAR(64) PRIMARY KEY,
    window_started_at TIMESTAMPTZ NOT NULL,
    attempts SMALLINT NOT NULL CHECK (attempts BETWEEN 1 AND 10)
);

CREATE INDEX IF NOT EXISTS login_rate_limits_window_idx
    ON public.login_rate_limits (window_started_at);

CREATE INDEX IF NOT EXISTS auth_sessions_user_id_idx ON public.auth_sessions (user_id);

-- Student inbox and transaction-coupled academic notifications.
CREATE TABLE IF NOT EXISTS public.notifications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMPTZ
);

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_check
    CHECK (kind IN ('grade_added', 'grade_changed', 'grade_removed', 'assessment_added', 'schedule_changed', 'group_changed'));

CREATE INDEX IF NOT EXISTS notifications_inbox_idx
    ON public.notifications (user_id, id DESC);

CREATE OR REPLACE FUNCTION public.notify_grade_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (OLD.score, OLD.is_absent) IS NOT DISTINCT FROM (NEW.score, NEW.is_absent) THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.notifications (user_id, kind)
    SELECT student.user_id, CASE TG_OP
        WHEN 'INSERT' THEN 'grade_added'
        WHEN 'UPDATE' THEN 'grade_changed'
        ELSE 'grade_removed' END
    FROM public.students student
    WHERE student.id = CASE WHEN TG_OP = 'DELETE' THEN OLD.student_id ELSE NEW.student_id END;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_group_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    assignments BIGINT[];
    notification_kind TEXT;
BEGIN
    IF TG_TABLE_NAME = 'schedule_entries' THEN
        notification_kind := 'schedule_changed';
    ELSE
        notification_kind := 'assessment_added';
    END IF;

    IF TG_OP = 'INSERT' THEN
        assignments := ARRAY[NEW.teacher_assignment_id];
    ELSIF TG_OP = 'DELETE' THEN
        assignments := ARRAY[OLD.teacher_assignment_id];
    ELSE
        IF OLD IS NOT DISTINCT FROM NEW THEN RETURN NULL; END IF;
        assignments := ARRAY[OLD.teacher_assignment_id, NEW.teacher_assignment_id];
    END IF;

    INSERT INTO public.notifications (user_id, kind)
    SELECT DISTINCT student.user_id, notification_kind
    FROM public.teacher_assignments assignment
    JOIN public.group_subjects subject ON subject.id = assignment.group_subject_id
    JOIN public.students student ON student.group_id = subject.group_id
    WHERE assignment.id = ANY(assignments);
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_student_group_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.notifications (user_id, kind)
    VALUES (NEW.user_id, 'group_changed');
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS students_group_notifications ON public.students;
CREATE TRIGGER students_group_notifications AFTER UPDATE OF group_id ON public.students
    FOR EACH ROW WHEN (OLD.group_id IS DISTINCT FROM NEW.group_id)
    EXECUTE FUNCTION public.notify_student_group_change();

DROP TRIGGER IF EXISTS grades_notifications ON public.grades;
CREATE TRIGGER grades_notifications AFTER INSERT OR UPDATE OR DELETE ON public.grades
    FOR EACH ROW EXECUTE FUNCTION public.notify_grade_change();

DROP TRIGGER IF EXISTS assessments_notifications ON public.assessments;
CREATE TRIGGER assessments_notifications AFTER INSERT ON public.assessments
    FOR EACH ROW EXECUTE FUNCTION public.notify_group_change();

DROP TRIGGER IF EXISTS schedule_notifications ON public.schedule_entries;
CREATE TRIGGER schedule_notifications AFTER INSERT OR UPDATE OR DELETE ON public.schedule_entries
    FOR EACH ROW EXECUTE FUNCTION public.notify_group_change();

-- Annual registration numbers for new students.
CREATE TABLE IF NOT EXISTS public.student_number_counters (
    registration_year INTEGER PRIMARY KEY,
    last_number BIGINT NOT NULL CHECK (last_number > 0)
);

INSERT INTO public.student_number_counters (registration_year, last_number)
SELECT parts[1]::integer, MAX(parts[2]::bigint)
FROM public.students
CROSS JOIN LATERAL regexp_match(student_number, '^EDJ-([0-9]{4})-([0-9]{2,18})$') AS matches(parts)
WHERE parts[2]::bigint > 0
GROUP BY parts[1]::integer
ON CONFLICT (registration_year) DO UPDATE
SET last_number = GREATEST(student_number_counters.last_number, EXCLUDED.last_number);

CREATE OR REPLACE FUNCTION public.allocate_student_number()
RETURNS VARCHAR
LANGUAGE plpgsql
AS $$
DECLARE
    registration_year INTEGER := EXTRACT(YEAR FROM statement_timestamp() AT TIME ZONE 'Asia/Almaty');
    sequence_number BIGINT;
BEGIN
    INSERT INTO public.student_number_counters AS counters (registration_year, last_number)
    VALUES (registration_year, 1)
    ON CONFLICT ON CONSTRAINT student_number_counters_pkey DO UPDATE
    SET last_number = counters.last_number + 1
    RETURNING last_number INTO sequence_number;

    RETURN 'EDJ-' || registration_year || '-' || CASE WHEN sequence_number < 10 THEN '0' ELSE '' END || sequence_number;
END;
$$;

ALTER TABLE public.students ALTER COLUMN student_number SET DEFAULT public.allocate_student_number();

CREATE OR REPLACE FUNCTION public.reject_student_number_change()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF NEW.student_number IS DISTINCT FROM OLD.student_number THEN
        RAISE EXCEPTION USING ERRCODE = '23514', MESSAGE = 'Student number cannot be changed';
    END IF;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER student_number_immutable
BEFORE UPDATE OF student_number ON public.students
FOR EACH ROW EXECUTE FUNCTION public.reject_student_number_change();

-- Academic calendar and assignment documents.
ALTER TABLE public.semesters ADD COLUMN IF NOT EXISTS session_end_date DATE;

CREATE OR REPLACE FUNCTION public.set_semester_calendar()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    first_year INTEGER;
BEGIN
    IF NEW.academic_year !~ '^[0-9]{4}-[0-9]{4}$' THEN
        RAISE EXCEPTION 'Invalid academic year' USING ERRCODE = '23514';
    END IF;
    first_year := left(NEW.academic_year, 4)::integer;
    IF first_year NOT BETWEEN 1000 AND 9998 OR right(NEW.academic_year, 4)::integer <> first_year + 1 THEN
        RAISE EXCEPTION 'Invalid academic year' USING ERRCODE = '23514';
    END IF;

    NEW.start_date := CASE NEW.term WHEN 1 THEN make_date(first_year, 9, 1)
                                    WHEN 2 THEN make_date(first_year + 1, 3, 1) END;
    NEW.end_date := NEW.start_date + 104;
    NEW.session_end_date := NEW.end_date + 45;
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER semesters_academic_calendar
BEFORE INSERT OR UPDATE OF academic_year, term, start_date, end_date, session_end_date ON public.semesters
FOR EACH ROW EXECUTE FUNCTION public.set_semester_calendar();

-- Preserve the semester IDs linked to teaching and grading. Remove only the
-- obsolete, unreferenced January placeholder introduced by migration 006.
DO $$
DECLARE
    autumn_id BIGINT;
    spring_id BIGINT;
BEGIN
    SELECT id INTO autumn_id FROM public.semesters
    WHERE academic_year = '2026-2027' AND term = 1 AND start_date = DATE '2026-09-01'
    ORDER BY (session_end_date IS NOT NULL) DESC, id LIMIT 1;
    IF autumn_id IS NULL THEN
        INSERT INTO public.semesters (academic_year, term) VALUES ('2026-2027', 1);
    ELSE
        UPDATE public.semesters SET term = 1 WHERE id = autumn_id;
    END IF;

    SELECT sem.id INTO spring_id FROM public.semesters sem
    WHERE sem.academic_year = '2026-2027'
      AND ((sem.term = 2 AND sem.start_date = DATE '2027-03-01')
           OR (sem.term IN (1, 2) AND sem.start_date = DATE '2027-01-16'))
    ORDER BY (sem.term = 2 AND sem.start_date = DATE '2027-03-01') DESC,
             EXISTS (SELECT 1 FROM public.group_subjects gs WHERE gs.semester_id = sem.id) DESC,
             sem.term DESC, sem.id
    LIMIT 1;

    IF spring_id IS NULL THEN
        INSERT INTO public.semesters (academic_year, term) VALUES ('2026-2027', 2);
    ELSE
        UPDATE public.semesters SET term = 2 WHERE id = spring_id;
    END IF;

    DELETE FROM public.semesters sem
    WHERE sem.academic_year = '2026-2027'
      AND sem.start_date = DATE '2027-01-16' AND sem.end_date = DATE '2027-06-30'
      AND NOT EXISTS (SELECT 1 FROM public.group_subjects gs WHERE gs.semester_id = sem.id);
END;
$$;

CREATE OR REPLACE FUNCTION public.validate_assessment_period()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    period RECORD;
    day_offset INTEGER;
BEGIN
    IF TG_OP = 'UPDATE'
       AND (OLD.teacher_assignment_id, OLD.assessment_date, OLD.assessment_category, OLD.assessment_slot)
           IS NOT DISTINCT FROM
           (NEW.teacher_assignment_id, NEW.assessment_date, NEW.assessment_category, NEW.assessment_slot) THEN
        RETURN NEW;
    END IF;

    SELECT sem.start_date, sem.end_date, sem.session_end_date INTO period
    FROM public.teacher_assignments ta
    JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
    JOIN public.semesters sem ON sem.id = gs.semester_id
    WHERE ta.id = NEW.teacher_assignment_id
    FOR SHARE OF sem;

    IF period.session_end_date IS NULL THEN RETURN NEW; END IF;
    day_offset := NEW.assessment_date - period.start_date;
    IF (NEW.assessment_category = 'daily' AND NEW.assessment_date BETWEEN period.start_date AND period.end_date)
       OR (NEW.assessment_category = 'midterm' AND NEW.assessment_slot = 1 AND day_offset BETWEEN 42 AND 48)
       OR (NEW.assessment_category = 'midterm' AND NEW.assessment_slot = 2 AND day_offset BETWEEN 98 AND 104)
       OR (NEW.assessment_category = 'session' AND NEW.assessment_date > period.end_date AND NEW.assessment_date <= period.session_end_date) THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION 'Assessment date falls outside its academic period'
        USING ERRCODE = '23514', CONSTRAINT = 'assessments_academic_period';
END;
$$;

CREATE OR REPLACE TRIGGER assessments_academic_period
BEFORE INSERT OR UPDATE OF teacher_assignment_id, assessment_date, assessment_category, assessment_slot ON public.assessments
FOR EACH ROW EXECUTE FUNCTION public.validate_assessment_period();

ALTER TABLE public.assessments
    ADD COLUMN IF NOT EXISTS document_name TEXT,
    ADD COLUMN IF NOT EXISTS document_data BYTEA;

-- Date-specific examinations during the exam session.
CREATE TABLE IF NOT EXISTS public.examinations (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    group_subject_id BIGINT NOT NULL REFERENCES public.group_subjects(id),
    exam_date DATE NOT NULL,
    start_time TIME NOT NULL,
    duration_minutes SMALLINT NOT NULL CHECK (duration_minutes BETWEEN 1 AND 1440),
    classroom VARCHAR(50) NOT NULL CHECK (btrim(classroom) <> ''),
    exam_type TEXT NOT NULL CHECK (exam_type IN ('written', 'oral', 'practical')),
    CONSTRAINT examinations_end_of_day CHECK (EXTRACT(EPOCH FROM start_time) + duration_minutes * 60 <= 86400),
    CONSTRAINT examinations_unique_slot UNIQUE (group_subject_id, exam_date, start_time)
);

ALTER TABLE public.examinations
    ADD COLUMN IF NOT EXISTS instructions TEXT
    CONSTRAINT examinations_instructions_length CHECK (char_length(instructions) <= 2000);

CREATE OR REPLACE FUNCTION public.validate_examination_period()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    course RECORD;
BEGIN
    IF TG_OP = 'UPDATE'
       AND (OLD.group_subject_id, OLD.exam_date) IS NOT DISTINCT FROM (NEW.group_subject_id, NEW.exam_date) THEN
        RETURN NEW;
    END IF;
    SELECT sem.end_date, sem.session_end_date, g.archived_at INTO course
    FROM public.group_subjects gs
    JOIN public.semesters sem ON sem.id = gs.semester_id
    JOIN public.groups g ON g.id = gs.group_id
    WHERE gs.id = NEW.group_subject_id
    FOR SHARE OF sem, g;

    IF NOT FOUND OR course.session_end_date IS NULL OR NEW.exam_date <= course.end_date
       OR NEW.exam_date > course.session_end_date
       OR (course.archived_at IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.group_subject_id <> OLD.group_subject_id)) THEN
        RAISE EXCEPTION 'Exam must be assigned to a course within its exam session'
            USING ERRCODE = '23514', CONSTRAINT = 'examinations_academic_period';
    END IF;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER examinations_academic_period
BEFORE INSERT OR UPDATE OF group_subject_id, exam_date ON public.examinations
FOR EACH ROW EXECUTE FUNCTION public.validate_examination_period();
CREATE TABLE IF NOT EXISTS public.admin_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id BIGINT REFERENCES public.students(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('identity', 'academic', 'system', 'other')),
    description VARCHAR(500) NOT NULL DEFAULT '',
    file_name VARCHAR(200) NOT NULL,
    file_data BYTEA NOT NULL CHECK (octet_length(file_data) BETWEEN 1 AND 8388608),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS admin_documents_student_idx ON public.admin_documents (student_id);

CREATE TABLE IF NOT EXISTS public.account_settings (
    user_id BIGINT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    contact_email VARCHAR(254),
    phone VARCHAR(32),
    show_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_data BYTEA CHECK (octet_length(avatar_data) BETWEEN 1 AND 524288),
    avatar_mime TEXT CHECK (avatar_mime IN ('image/png', 'image/jpeg')),
    avatar_updated_at TIMESTAMPTZ
);

ALTER TABLE public.account_settings
    ADD COLUMN IF NOT EXISTS locale TEXT CHECK (locale IN ('kk', 'ru', 'en'));

CREATE TABLE IF NOT EXISTS public.announcements (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    author_id BIGINT REFERENCES public.users(id) ON DELETE SET NULL,
    group_id BIGINT REFERENCES public.groups(id),
    title VARCHAR(120) NOT NULL,
    message VARCHAR(4000) NOT NULL,
    important BOOLEAN NOT NULL DEFAULT FALSE,
    expires_on DATE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE TABLE IF NOT EXISTS public.announcement_reads (
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    announcement_id BIGINT NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, announcement_id)
);

CREATE INDEX IF NOT EXISTS announcement_reads_announcement_idx ON public.announcement_reads (announcement_id);

CREATE TABLE IF NOT EXISTS public.teacher_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_id BIGINT NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
    student_id BIGINT REFERENCES public.students(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('academic', 'other')),
    description VARCHAR(500) NOT NULL DEFAULT '',
    file_name VARCHAR(200) NOT NULL,
    file_data BYTEA NOT NULL CHECK (octet_length(file_data) BETWEEN 1 AND 8388608),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS teacher_documents_owner_idx ON public.teacher_documents (teacher_id, uploaded_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS teacher_documents_student_idx ON public.teacher_documents (student_id);

CREATE TABLE IF NOT EXISTS public.admin_document_teacher_access (
    document_id BIGINT NOT NULL REFERENCES public.admin_documents(id) ON DELETE CASCADE,
    teacher_id BIGINT NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
    PRIMARY KEY (document_id, teacher_id)
);

CREATE INDEX IF NOT EXISTS admin_document_teacher_access_teacher_idx
    ON public.admin_document_teacher_access (teacher_id, document_id);
