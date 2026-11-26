CREATE TABLE IF NOT EXISTS public.admin_document_teacher_access (
    document_id BIGINT NOT NULL REFERENCES public.admin_documents(id) ON DELETE CASCADE,
    teacher_id BIGINT NOT NULL REFERENCES public.teachers(id) ON DELETE CASCADE,
    PRIMARY KEY (document_id, teacher_id)
);

CREATE INDEX IF NOT EXISTS admin_document_teacher_access_teacher_idx
    ON public.admin_document_teacher_access (teacher_id, document_id);
