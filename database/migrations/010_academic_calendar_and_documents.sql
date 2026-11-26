BEGIN;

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

COMMIT;
