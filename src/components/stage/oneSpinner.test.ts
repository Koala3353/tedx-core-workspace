import assert from 'node:assert/strict'
import { test } from 'node:test'
import { joinGroup, trackPress } from './oneSpinner.ts'

const run = async (pressed: number[]) => {
  const shown: number[] = []
  pressed.forEach((at, i) => joinGroup({ pressedAt: () => at, show: () => shown.push(i) }))
  await Promise.resolve()
  return shown
}

test('only the button pressed last shows the loader', async () => assert.deepEqual(await run([5, 9, 0]), [1]))
test('a button pressed earlier for something else stays quiet', async () => assert.deepEqual(await run([3, 0, 8]), [2]))
test('when nothing was pressed, every busy button shows it', async () => assert.deepEqual(await run([0, 0]), [0, 1]))
test('separate moments are separate groups', async () => { assert.deepEqual(await run([4]), [0]); assert.deepEqual(await run([0]), [0]) })
test('a button that already shows its own loader keeps the rest quiet', async () => {
  const done = trackPress(7)
  assert.deepEqual(await run([0, 3]), [])
  done()
  assert.deepEqual(await run([0, 3]), [1])
})
