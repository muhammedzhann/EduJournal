// The first four parameters are role, user ID, teacher ID, and student group ID.
export const announcementAudience = `($1 = 'admin' OR a.group_id IS NULL
  OR ($1 = 'student' AND a.group_id = $4)
  OR ($1 = 'teacher' AND EXISTS (
    SELECT 1 FROM public.teacher_assignments ta
    JOIN public.group_subjects gs ON gs.id = ta.group_subject_id
    WHERE ta.teacher_id = $3 AND gs.group_id = a.group_id
  )))`

export const activeAnnouncement = `(a.expires_on IS NULL OR a.expires_on >= (CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Almaty')::date)`
