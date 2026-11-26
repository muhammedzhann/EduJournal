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
