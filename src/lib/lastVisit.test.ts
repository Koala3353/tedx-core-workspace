import assert from 'node:assert/strict'
import { test } from 'node:test'
import { forgetLastVisit, keepLastVisit, readLastVisit } from './lastVisit.ts'

function memory(): Storage {
  const kept = new Map<string, string>()
  return { get length() { return kept.size }, clear: () => kept.clear(), key: () => null, getItem: k => kept.get(k) ?? null, setItem: (k, v) => void kept.set(k, v), removeItem: k => void kept.delete(k) }
}
const visit = { context: { memberId: 'one' }, owner: 'm:one', reads: [['task.list', '["term"]', { items: [1] }], ['people.read', '["term"]', { items: ['email'] }]] as [string, string, unknown][] }

test('reopening shows the everyday lists, and never keeps the people directory', () => {
  const storage = memory()
  keepLastVisit(visit, 'a', storage)
  assert.deepEqual(readLastVisit('a', storage)?.reads, [visit.reads[0]])
})
test('a new build, an old visit or a sign-out leaves nothing behind', () => {
  const storage = memory()
  keepLastVisit(visit, 'a', storage)
  assert.equal(readLastVisit('b', storage), null)
  assert.equal(storage.getItem('tedx-last-visit'), null)
  keepLastVisit(visit, 'a', storage, 1000)
  assert.equal(readLastVisit('a', storage, 1000 + 4 * 86_400_000), null)
  keepLastVisit(visit, 'a', storage)
  forgetLastVisit(storage)
  assert.equal(readLastVisit('a', storage), null)
})
test('values that would not survive storage are left out', () => {
  const storage = memory()
  keepLastVisit({ ...visit, reads: [['task.list', '[]', { at: new Date() }], ['units.mine', '[]', [1]]] }, 'a', storage)
  assert.deepEqual(readLastVisit('a', storage)?.reads.map(r => r[0]), ['units.mine'])
})
