import { z } from 'zod'
import { scheduleLessonTypes } from '#shared/constants/schedule'

const time = z.string().regex(/^(?:[01]\d|2[0-3]):[0-5]\d$/)

export const scheduleEntrySchema = z.object({
  assignmentId: z.coerce.number().int().positive(),
  dayOfWeek: z.number().int().min(1).max(7),
  startTime: time,
  endTime: time,
  room: z.string().trim().min(1).max(50),
  lessonType: z.enum(scheduleLessonTypes).nullable().optional()
}).refine((value) => value.endTime > value.startTime, 'Сабақтың аяқталу уақыты басталу уақытынан кейін болуы керек.')
