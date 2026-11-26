BEGIN;

CREATE TABLE IF NOT EXISTS public.notifications (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    user_id BIGINT NOT NULL REFERENCES public.users(id) ON DELETE CASCADE,
    kind TEXT NOT NULL,
    created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
    read_at TIMESTAMPTZ
);

ALTER TABLE public.notifications DROP CONSTRAINT IF EXISTS notifications_kind_check;
ALTER TABLE public.notifications ADD CONSTRAINT notifications_kind_check
    CHECK (kind IN ('grade_added', 'grade_changed', 'grade_removed', 'assessment_added', 'schedule_changed', 'group_changed'));

CREATE INDEX IF NOT EXISTS notifications_inbox_idx
    ON public.notifications (user_id, id DESC);

CREATE OR REPLACE FUNCTION public.notify_grade_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    IF TG_OP = 'UPDATE' AND (OLD.score, OLD.is_absent) IS NOT DISTINCT FROM (NEW.score, NEW.is_absent) THEN
        RETURN NULL;
    END IF;

    INSERT INTO public.notifications (user_id, kind)
    SELECT student.user_id, CASE TG_OP
        WHEN 'INSERT' THEN 'grade_added'
        WHEN 'UPDATE' THEN 'grade_changed'
        ELSE 'grade_removed' END
    FROM public.students student
    WHERE student.id = CASE WHEN TG_OP = 'DELETE' THEN OLD.student_id ELSE NEW.student_id END;
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_group_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
DECLARE
    assignments BIGINT[];
    notification_kind TEXT;
BEGIN
    IF TG_TABLE_NAME = 'schedule_entries' THEN
        notification_kind := 'schedule_changed';
    ELSE
        notification_kind := 'assessment_added';
    END IF;

    IF TG_OP = 'INSERT' THEN
        assignments := ARRAY[NEW.teacher_assignment_id];
    ELSIF TG_OP = 'DELETE' THEN
        assignments := ARRAY[OLD.teacher_assignment_id];
    ELSE
        IF OLD IS NOT DISTINCT FROM NEW THEN RETURN NULL; END IF;
        assignments := ARRAY[OLD.teacher_assignment_id, NEW.teacher_assignment_id];
    END IF;

    INSERT INTO public.notifications (user_id, kind)
    SELECT DISTINCT student.user_id, notification_kind
    FROM public.teacher_assignments assignment
    JOIN public.group_subjects subject ON subject.id = assignment.group_subject_id
    JOIN public.students student ON student.group_id = subject.group_id
    WHERE assignment.id = ANY(assignments);
    RETURN NULL;
END;
$$;

CREATE OR REPLACE FUNCTION public.notify_student_group_change()
RETURNS TRIGGER LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO public.notifications (user_id, kind)
    VALUES (NEW.user_id, 'group_changed');
    RETURN NULL;
END;
$$;

DROP TRIGGER IF EXISTS students_group_notifications ON public.students;
CREATE TRIGGER students_group_notifications AFTER UPDATE OF group_id ON public.students
    FOR EACH ROW WHEN (OLD.group_id IS DISTINCT FROM NEW.group_id)
    EXECUTE FUNCTION public.notify_student_group_change();

DROP TRIGGER IF EXISTS grades_notifications ON public.grades;
CREATE TRIGGER grades_notifications AFTER INSERT OR UPDATE OR DELETE ON public.grades
    FOR EACH ROW EXECUTE FUNCTION public.notify_grade_change();

DROP TRIGGER IF EXISTS assessments_notifications ON public.assessments;
CREATE TRIGGER assessments_notifications AFTER INSERT ON public.assessments
    FOR EACH ROW EXECUTE FUNCTION public.notify_group_change();

DROP TRIGGER IF EXISTS schedule_notifications ON public.schedule_entries;
CREATE TRIGGER schedule_notifications AFTER INSERT OR UPDATE OR DELETE ON public.schedule_entries
    FOR EACH ROW EXECUTE FUNCTION public.notify_group_change();

COMMIT;
