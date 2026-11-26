ALTER TABLE public.examinations
    ADD COLUMN IF NOT EXISTS instructions TEXT
    CONSTRAINT examinations_instructions_length CHECK (char_length(instructions) <= 2000);
