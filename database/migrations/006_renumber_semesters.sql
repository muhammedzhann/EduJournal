BEGIN;

CREATE TEMP TABLE semester_two_ranges ON COMMIT DROP AS
SELECT sem.id, sem.academic_year, sem.start_date, sem.end_date
FROM public.semesters sem
WHERE sem.term = 2
  AND EXISTS (
      SELECT 1
      FROM public.group_subjects gs
      WHERE gs.semester_id = sem.id
  );

ALTER TABLE public.semesters
    DROP CONSTRAINT IF EXISTS semesters_year_term_key,
    DROP CONSTRAINT IF EXISTS semesters_year_term_dates_key;

UPDATE public.semesters
SET term = 1
WHERE id IN (SELECT id FROM semester_two_ranges);

INSERT INTO public.semesters (academic_year, term, start_date, end_date)
SELECT original.academic_year, 2, original.start_date, original.end_date
FROM semester_two_ranges original
WHERE NOT EXISTS (
    SELECT 1
    FROM public.semesters current_term
    WHERE current_term.academic_year = original.academic_year
      AND current_term.term = 2
      AND current_term.start_date = original.start_date
      AND current_term.end_date = original.end_date
);

ALTER TABLE public.semesters
    ADD CONSTRAINT semesters_year_term_dates_key
    UNIQUE (academic_year, term, start_date, end_date);

COMMIT;
