import { z } from 'zod'

export const gradeInputSchema = z.object({
  studentId: z.coerce.number().int().positive(),
  assessmentId: z.coerce.number().int().positive(),
  score: z.coerce.number().min(0).max(100).optional(),
  isAbsent: z.boolean().optional()
}).refine(
  (value) => value.isAbsent === true || value.score !== undefined,
  'Бағаны 0–100 аралығында енгізіңіз немесе НБ белгісін таңдаңыз.'
).refine(
  (value) => value.isAbsent !== true || value.score === undefined || value.score === 0,
  'НБ белгісі 0 баллмен сақталады.'
)
