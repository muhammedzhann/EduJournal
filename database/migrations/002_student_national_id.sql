-- Add a student sign-in identifier without changing or deleting existing rows.
ALTER TABLE public.students
    ADD COLUMN IF NOT EXISTS national_id CHAR(12);

CREATE UNIQUE INDEX IF NOT EXISTS students_national_id_unique_idx
    ON public.students (national_id);

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1
        FROM pg_constraint
        WHERE conname = 'students_national_id_format_check'
          AND conrelid = 'public.students'::regclass
    ) THEN
        ALTER TABLE public.students
            ADD CONSTRAINT students_national_id_format_check
            CHECK (national_id IS NULL OR national_id ~ '^[0-9]{12}$');
    END IF;
END;
$$;
