export const MIN_GRADE_SCORE = 0
export const MAX_GRADE_SCORE = 100
export const GRADE_SCORE_PATTERN = /^\d+(?:\.\d+)?$/
export const GRADE_SCORE_MESSAGE = 'Бағаны 0–100 аралығында санмен енгізіңіз.'

export function parseGradeScore(value: string): number | null {
  const normalized = value.replace(',', '.')
  if (!GRADE_SCORE_PATTERN.test(normalized)) return null
  const score = Number(normalized)
  return score >= MIN_GRADE_SCORE && score <= MAX_GRADE_SCORE ? score : null
}
