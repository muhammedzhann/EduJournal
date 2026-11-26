ALTER TABLE public.schedule_entries
    ADD COLUMN IF NOT EXISTS lesson_type TEXT CHECK (lesson_type IN ('lecture', 'practical'));
