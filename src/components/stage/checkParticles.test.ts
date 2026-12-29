import assert from 'node:assert/strict'
import { test } from 'node:test'
import { alongCheck, CHECK_PATH, CHECK_POINTS } from './checkParticles.ts'

test('the dots run from the start of the check, through its corner, to the end', () => {
  assert.deepEqual(alongCheck(0), [...CHECK_POINTS[0]])
  assert.deepEqual(alongCheck(1), [...CHECK_POINTS[2]])
  const first = Math.hypot(4.5, 4.5), all = first + Math.hypot(9.5, 9.75)
  const [x, y] = alongCheck(first / all)
  assert.ok(Math.abs(x - 9.5) < 1e-9 && Math.abs(y - 17.25) < 1e-9)
})
test('positions outside the check stop at its ends', () => {
  assert.deepEqual(alongCheck(-1), alongCheck(0)); assert.deepEqual(alongCheck(2), alongCheck(1))
})
test('the drawn check matches the points the dots land on', () => {
  assert.equal(CHECK_PATH, 'M5 12.75l4.5 4.5L19 7.5')
  assert.deepEqual(CHECK_POINTS[1], [5 + 4.5, 12.75 + 4.5])
})
