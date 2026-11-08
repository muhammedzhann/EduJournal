-- Add weighted assessment categories and an explicit "НБ" grade marker.
-- Existing assessment and grade rows remain in place; existing assessments
-- receive the default daily category.
ALTER TABLE public.assessments
    ADD COLUMN IF NOT EXISTS assessment_category VARCHAR(16) NOT NULL DEFAULT 'daily',
    ADD COLUMN IF NOT EXISTS assessment_slot SMALLINT;

ALTER TABLE public.grades
    ADD COLUMN IF NOT EXISTS is_absent BOOLEAN NOT NULL DEFAULT FALSE;

DO $$
BEGIN
    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'assessments_category_slot_check'
          AND conrelid = 'public.assessments'::regclass
    ) THEN
        ALTER TABLE public.assessments
            ADD CONSTRAINT assessments_category_slot_check
            CHECK (
                (assessment_category = 'daily' AND assessment_slot IS NULL)
                OR (assessment_category = 'midterm' AND assessment_slot IN (1, 2))
                OR (assessment_category = 'session' AND assessment_slot = 1)
            );
    END IF;

    IF NOT EXISTS (
        SELECT 1 FROM pg_constraint
        WHERE conname = 'grades_absent_score_check'
          AND conrelid = 'public.grades'::regclass
    ) THEN
        ALTER TABLE public.grades
            ADD CONSTRAINT grades_absent_score_check
            CHECK (NOT is_absent OR score = 0);
    END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS assessments_midterm_slot_unique_idx
    ON public.assessments (teacher_assignment_id, assessment_slot)
    WHERE assessment_category = 'midterm';

CREATE UNIQUE INDEX IF NOT EXISTS assessments_session_unique_idx
    ON public.assessments (teacher_assignment_id)
    WHERE assessment_category = 'session';

CREATE OR REPLACE FUNCTION public.calculate_subject_average(
    p_student_id BIGINT,
    p_group_subject_id BIGINT
)
RETURNS NUMERIC
LANGUAGE SQL
STABLE
AS $$
    WITH assessment_scores AS (
        SELECT a.assessment_category, gr.score, gr.is_absent
        FROM public.assessments a
        JOIN public.teacher_assignments ta ON ta.id = a.teacher_assignment_id
        JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
        JOIN public.grades gr
          ON gr.assessment_id = a.id AND gr.student_id = p_student_id
        WHERE gs.id = p_group_subject_id
    ),
    components AS (
        SELECT assessment_category,
               SUM(score) / NULLIF(SUM(CASE WHEN is_absent THEN 2 ELSE 1 END), 0) AS score,
               COUNT(*) AS grade_count
        FROM assessment_scores
        GROUP BY assessment_category
    ),
    weighted_components AS (
        SELECT score,
               CASE assessment_category
                   WHEN 'daily' THEN 0.4::NUMERIC
                   WHEN 'midterm' THEN 0.1::NUMERIC * grade_count
                   WHEN 'session' THEN 0.4::NUMERIC
               END AS weight
        FROM components
    )
    SELECT ROUND(SUM(score * weight) / NULLIF(SUM(weight), 0), 1)
    FROM weighted_components
$$;
