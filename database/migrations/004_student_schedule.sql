-- Weekly timetable entries are additive and reference existing group/subject/teacher assignments.
CREATE TABLE IF NOT EXISTS public.schedule_entries (
    id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    teacher_assignment_id BIGINT NOT NULL REFERENCES public.teacher_assignments(id),
    day_of_week SMALLINT NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
    start_time TIME NOT NULL,
    end_time TIME NOT NULL,
    classroom VARCHAR(50) NOT NULL,
    CONSTRAINT schedule_entries_time_range_check CHECK (end_time > start_time)
);

CREATE INDEX IF NOT EXISTS schedule_entries_assignment_day_time_idx
    ON public.schedule_entries(teacher_assignment_id, day_of_week, start_time);
