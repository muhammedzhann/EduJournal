-- Demo reference data; run through `npm run db:seed` after applying the schema.
-- User passwords are bcrypt-hashed by scripts/seed.mjs, never stored here.
-- Every insert is additive and uses a natural-key conflict target.

INSERT INTO public.groups (name, course_number)
VALUES
    ('ИП-24-3к1', 3), ('ИП-24-3к2', 3), ('ИП-24-3к3', 3),
    ('ИП-24-4к1', 4), ('ИП-24-4к2', 4), ('ИП-24-4к3', 4)
ON CONFLICT (name) DO NOTHING;

INSERT INTO public.subjects (name, code)
VALUES
    ('Деректер қоры', 'DB-301'),
    ('Веб-бағдарламалау', 'WEB-302'),
    ('Алгоритмдер', 'ALG-303'),
    ('Бағдарламалық инженерия', 'SE-304'),
    ('Компьютерлік желілер', 'NET-305'),
    ('Ақпараттық қауіпсіздік негіздері', 'SEC-306'),
    ('Автомат басқару ж/е шешім қабыл теория негіз', 'IP3-01'),
    ('Ақпараттық қауіпсіздік ж/е ақпаратты қорғау', 'IP3-02'),
    ('Деректер қорын басқару жүйелері', 'IP3-03'),
    ('JavaScript ортасында бағдарламалау', 'IP3-04'),
    ('Django платформа бағдарламалау', 'IP3-05'),
    ('Операц жүйе, орта ж/е қабықшалар', 'IP3-06'),
    ('Желілік технологиялар', 'IP3-07'),
    ('Python негіз Web-қосымша әзірлеу', 'IP3-08'),
    ('Клиенттік Web-қосымша әзірлеу', 'IP3-09'),
    ('Ақпараттық технол сала ғылыми зерттеу негіз', 'IP3-10'),
    ('Ақпаратты қорғаудың криптограф әдістері', 'IP3-11'),
    ('Стандарттау ж/е сертификаттау', 'IP4-01'),
    ('Электр энерг математ есептер ж/е компьютер модельдеу', 'IP4-02'),
    ('Электр машиналары', 'IP4-03'),
    ('Санды ж/е микропроц техника', 'IP4-04'),
    ('Электротехн теоретик негіздері ІІІ', 'IP4-05'),
    ('Ақпарат өлшеуіш техн', 'IP4-06')
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.semesters (academic_year, term, start_date, end_date)
VALUES
    ('2026-2027', 1, DATE '2026-09-01', DATE '2027-01-15'),
    ('2026-2027', 1, DATE '2027-01-16', DATE '2027-06-30'),
    ('2026-2027', 2, DATE '2027-01-16', DATE '2027-06-30')
ON CONFLICT (academic_year, term, start_date, end_date) DO NOTHING;
