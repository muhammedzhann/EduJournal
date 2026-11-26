ALTER TABLE public.account_settings
    ADD COLUMN IF NOT EXISTS locale TEXT CHECK (locale IN ('kk', 'ru', 'en'));
