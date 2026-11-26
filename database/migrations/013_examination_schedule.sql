BEGIN;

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

COMMIT;
