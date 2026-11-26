CREATE TABLE IF NOT EXISTS public.admin_documents (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    student_id BIGINT REFERENCES public.students(id) ON DELETE SET NULL,
    category TEXT NOT NULL CHECK (category IN ('identity', 'academic', 'system', 'other')),
    description VARCHAR(500) NOT NULL DEFAULT '',
    file_name VARCHAR(200) NOT NULL,
    file_data BYTEA NOT NULL CHECK (octet_length(file_data) BETWEEN 1 AND 8388608),
    uploaded_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
);

CREATE INDEX IF NOT EXISTS admin_documents_student_idx ON public.admin_documents (student_id);
