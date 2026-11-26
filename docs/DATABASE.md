# Database

PostgreSQL owns session persistence, referential integrity, assessment uniqueness, weighted grades, audit events and notification delivery. Grades have a unique student and assessment pair and retain the existing 0–100 constraint and absence encoding. Grade writes use a scoped transaction to make the grade, audit history and inbox atomic.

Use `database/schema.sql` for a fresh database. For an existing database, apply unapplied migrations in sequence after reviewing their intended data changes. Migration 005 deletes the explicitly named legacy demo cohort. Migration 006 changes historical semester labels and should be scheduled separately. Additive migrations 007 and 008 install grade audit, shared login counters and the student inbox.

The notification inbox index follows its user filter and descending ID order. Login window, session expiry and user indexes support bounded operational cleanup. Set retention for audit and notification rows according to institutional policy. Validate query plans against representative data volumes before introducing further indexes.

Migration 009 assigns new students immutable registration numbers such as `EDJ-2026-01`. PostgreSQL allocates consecutive numbers for each calendar year in Asia/Almaty in the registration transaction. Existing student numbers remain valid.

Migration 010 defines teaching periods beginning on September 1 and March 1. Each lasts 105 days, followed by a 45-day exam session. Midterm assessments are restricted to the 7th and 15th seven-day weeks counted from the semester start. The 2026–2027 update keeps semester IDs referenced by teaching assignments and preserves historical assessment dates. Assignment documents are stored with the assessment and are limited to 8 MiB.

The optional seed writes demonstration fixtures to a database you explicitly designate for local development.
