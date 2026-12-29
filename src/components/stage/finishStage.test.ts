import assert from 'node:assert/strict'
import { test } from 'node:test'
import { onDisc } from './finishStage.ts'

test('every dot lands inside the circle, from the middle outwards', () => {
  let before = 0
  for (let i = 0; i < 620; i++) {
    const r = Math.hypot(...onDisc(i, 620))
    assert.ok(r > before && r < 1); before = r
  }
})
test('the dots are spread evenly, so the circle has no holes', () => {
  const inner = Array.from({ length: 620 }, (_, i) => onDisc(i, 620))
  // Each quarter holds about a quarter of them.
  for (const [sx, sy] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
    const n = inner.filter(([x, y]) => x * sx > 0 && y * sy > 0).length
    assert.ok(Math.abs(n - 155) < 10, String(n))
  }
})
