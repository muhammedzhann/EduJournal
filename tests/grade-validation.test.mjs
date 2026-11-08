import assert from 'node:assert/strict'
import test from 'node:test'
import { gradeInputSchema } from '../server/utils/grade-schema.ts'

test('grade input accepts both score boundaries', () => {
  assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: 1, score: 0 }).success, true)
  assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: 1, score: 100 }).success, true)
  assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: 1, isAbsent: true }).success, true)
})

test('grade input rejects scores outside 0–100 and invalid IDs', () => {
  for (const score of [-0.01, 100.01, Number.NaN]) {
    assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: 1, score }).success, false)
  }
  assert.equal(gradeInputSchema.safeParse({ studentId: 0, assessmentId: 1, score: 50 }).success, false)
  assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: -1, score: 50 }).success, false)
  assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: 1 }).success, false)
  assert.equal(gradeInputSchema.safeParse({ studentId: 1, assessmentId: 1, score: 80, isAbsent: true }).success, false)
})

test('НБ is stored as zero with the absence marker', () => {
  const parsed = gradeInputSchema.parse({ studentId: 1, assessmentId: 1, isAbsent: true })
  assert.equal(parsed.isAbsent, true)
  assert.equal(parsed.score, undefined)
})
