BEGIN;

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

COMMIT;
