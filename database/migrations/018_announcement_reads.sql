CREATE TABLE IF NOT EXISTS public.announcement_reads (
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    announcement_id BIGINT NOT NULL REFERENCES public.announcements(id) ON DELETE CASCADE,
    read_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    PRIMARY KEY (user_id, announcement_id)
);

CREATE INDEX IF NOT EXISTS announcement_reads_announcement_idx ON public.announcement_reads (announcement_id);
