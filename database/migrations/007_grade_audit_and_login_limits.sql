BEGIN;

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

CREATE OR REPLACE FUNCTION public.record_grade_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    IF TG_OP = 'UPDATE'
        AND (OLD.score, OLD.is_absent, OLD.student_id, OLD.assessment_id)
            IS NOT DISTINCT FROM (NEW.score, NEW.is_absent, NEW.student_id, NEW.assessment_id) THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.grade_audit_events
        (grade_id, student_id, assessment_id, actor_user_id, operation,
         previous_score, previous_is_absent, next_score, next_is_absent)
    VALUES (
        COALESCE(NEW.id, OLD.id),
        COALESCE(NEW.student_id, OLD.student_id),
        COALESCE(NEW.assessment_id, OLD.assessment_id),
        NULLIF(current_setting('edujournal.actor_user_id', TRUE), '')::BIGINT,
        TG_OP,
        OLD.score, OLD.is_absent, NEW.score, NEW.is_absent
    );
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

COMMIT;
