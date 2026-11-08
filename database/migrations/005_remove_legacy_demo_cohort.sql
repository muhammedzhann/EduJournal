-- Remove only the original CS demo cohort after explicit owner approval.
-- Course-subject catalog entries, staff accounts, and the imported IP groups remain.
BEGIN;

CREATE TEMP TABLE legacy_demo_student_users ON COMMIT DROP AS
SELECT s.user_id
FROM public.students s
JOIN public.groups g ON g.id = s.group_id
WHERE g.name IN ('CS-21', 'CS-22', 'CS-24');

DELETE FROM public.grades gr
WHERE gr.student_id IN (
    SELECT s.id
    FROM public.students s
    JOIN public.groups g ON g.id = s.group_id
    WHERE g.name IN ('CS-21', 'CS-22', 'CS-24')
)
OR gr.assessment_id IN (
    SELECT a.id
    FROM public.assessments a
    JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
    JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
    JOIN public.groups g ON g.id = gs.group_id
    WHERE g.name IN ('CS-21', 'CS-22', 'CS-24')
);

DELETE FROM public.schedule_entries entry
USING public.teacher_assignments ta, public.group_subjects gs, public.groups g
WHERE entry.teacher_assignment_id = ta.id
  AND ta.group_subject_id = gs.id
  AND gs.group_id = g.id
  AND g.name IN ('CS-21', 'CS-22', 'CS-24');

DELETE FROM public.assessments a
USING public.teacher_assignments ta, public.group_subjects gs, public.groups g
WHERE a.teacher_assignment_id = ta.id
  AND ta.group_subject_id = gs.id
  AND gs.group_id = g.id
  AND g.name IN ('CS-21', 'CS-22', 'CS-24');

DELETE FROM public.teacher_assignments ta
USING public.group_subjects gs, public.groups g
WHERE ta.group_subject_id = gs.id
  AND gs.group_id = g.id
  AND g.name IN ('CS-21', 'CS-22', 'CS-24');

DELETE FROM public.group_subjects gs
USING public.groups g
WHERE gs.group_id = g.id
  AND g.name IN ('CS-21', 'CS-22', 'CS-24');

DELETE FROM public.auth_sessions session
USING legacy_demo_student_users legacy
WHERE session.user_id = legacy.user_id;

DELETE FROM public.students s
USING public.groups g
WHERE s.group_id = g.id
  AND g.name IN ('CS-21', 'CS-22', 'CS-24');

DELETE FROM public.users u
USING legacy_demo_student_users legacy
WHERE u.id = legacy.user_id;

DELETE FROM public.groups
WHERE name IN ('CS-21', 'CS-22', 'CS-24');

COMMIT;
