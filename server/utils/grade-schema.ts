import { z } from 'zod'
import { GRADE_SCORE_MESSAGE, GRADE_SCORE_PATTERN, MAX_GRADE_SCORE, MIN_GRADE_SCORE } from '../../shared/constants/grade-scores.ts'

const gradeIdentifier = z.union([
  z.number().int().safe().positive(),
  z.string().regex(/^[1-9]\d{0,18}$/).refine((value) => BigInt(value) <= 9223372036854775807n)
])
const gradeScore = z.union([
  z.number(),
  z.string().trim().regex(GRADE_SCORE_PATTERN, GRADE_SCORE_MESSAGE).transform(Number)
], { errorMap: () => ({ message: GRADE_SCORE_MESSAGE }) })
  .pipe(z.number().finite(GRADE_SCORE_MESSAGE)
    .min(MIN_GRADE_SCORE, GRADE_SCORE_MESSAGE).max(MAX_GRADE_SCORE, GRADE_SCORE_MESSAGE))

export const gradeInputSchema = z.object({
  studentId: gradeIdentifier,
  assessmentId: gradeIdentifier,
  score: gradeScore.optional(),
  isAbsent: z.boolean().optional()
}).refine(
  (value) => value.isAbsent === true || value.score !== undefined,
  'Бағаны 0–100 аралығында енгізіңіз немесе НБ белгісін таңдаңыз.'
).refine(
  (value) => value.isAbsent !== true || value.score === undefined || value.score === 0,
  'НБ белгісі 0 баллмен сақталады.'
)

export type GradeInput = z.infer<typeof gradeInputSchema>
