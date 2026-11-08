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
