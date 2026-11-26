CREATE TABLE IF NOT EXISTS public.account_settings (
    user_id BIGINT PRIMARY KEY REFERENCES public.users(id) ON DELETE CASCADE,
    contact_email VARCHAR(254),
    phone VARCHAR(32),
    show_notifications BOOLEAN NOT NULL DEFAULT TRUE,
    avatar_data BYTEA CHECK (octet_length(avatar_data) BETWEEN 1 AND 524288),
    avatar_mime TEXT CHECK (avatar_mime IN ('image/png', 'image/jpeg')),
    avatar_updated_at TIMESTAMPTZ
);
