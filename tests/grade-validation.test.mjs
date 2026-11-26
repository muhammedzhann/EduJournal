import assert from 'node:assert/strict'
import test from 'node:test'
import { gradeInputSchema } from '../server/utils/grade-schema.ts'
import { parseGradeScore } from '../shared/constants/grade-scores.ts'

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

test('grade input rejects empty and nonnumeric coercions', () => {
  for (const score of ['', ' ', null, false, true, [], '0x0', '1e2', 'НБ', '+98', '50 балл', '101']) {
    assert.equal(gradeInputSchema.safeParse({ studentId: '1', assessmentId: '1', score }).success, false)
  }
  for (const studentId of [true, [1], '9223372036854775808', Number.MAX_SAFE_INTEGER + 1]) {
    assert.equal(gradeInputSchema.safeParse({ studentId, assessmentId: 1, score: 25 }).success, false)
  }
  const grade = gradeInputSchema.parse({ studentId: '9223372036854775807', assessmentId: '1', score: '85.25' })
  assert.equal(grade.studentId, '9223372036854775807')
  assert.equal(grade.score, 85.25)
})

test('gradebook parses only numbers in the 0–100 range', () => {
  for (const [value, score] of [['0', 0], ['100', 100], ['100.00', 100], ['93,25', 93.25], ['93.25', 93.25]]) {
    assert.equal(parseGradeScore(value), score)
  }
  for (const value of ['', ' 90', '-1', '101', '100,01', '1e2', '0x50', 'НБ', '90,', '9.2,3', '75 points']) {
    assert.equal(parseGradeScore(value), null)
  }
})
