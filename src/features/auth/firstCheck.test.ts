import test from 'node:test'
import assert from 'node:assert/strict'
import { firstCheck } from './firstCheck.ts'

const after = (ms: number, state: string) => new Promise<{ state: string }>(resolve => setTimeout(() => resolve({ state }), ms))
const run = (answers: [number, string][]) => { let asked = 0; return { ask: () => { const [ms, state] = answers[asked++]; return after(ms, state) }, asked: () => asked } }

test('a quick answer is used and nothing is asked twice', async () => {
  const r = run([[5, 'authorized']])
  assert.equal((await firstCheck(r.ask, 40)).state, 'authorized'); assert.equal(r.asked(), 1)
})
test('a stalled request is overtaken by a second one', async () => {
  const r = run([[600, 'error'], [5, 'authorized']]), began = Date.now()
  assert.equal((await firstCheck(r.ask, 20)).state, 'authorized'); assert.ok(Date.now() - began < 300)
})
test('a slow first answer still counts when the second fails', async () => {
  assert.equal((await firstCheck(run([[60, 'authorized'], [5, 'error']]).ask, 20)).state, 'authorized')
})
test('a failed request is tried once more, and two failures are an error', async () => {
  const r = run([[5, 'error'], [5, 'error']])
  assert.equal((await firstCheck(r.ask, 40)).state, 'error'); assert.equal(r.asked(), 2)
})
