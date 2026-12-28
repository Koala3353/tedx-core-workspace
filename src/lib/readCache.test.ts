import assert from 'node:assert/strict'
import { beforeEach, test } from 'node:test'
import { clearReadCache, followRead, markReadCacheStale, peekRead, setReadCacheOwner } from './readCache.ts'

const settle = () => new Promise(resolve => setTimeout(resolve, 0))
function follow(load: () => Promise<unknown>, epoch = 0) {
  const seen: unknown[] = [], failed: unknown[] = []
  const stop = followRead('list', ['term'], load, value => seen.push(value), error => failed.push(error), epoch)
  return { seen, failed, stop }
}
beforeEach(() => { clearReadCache(); setReadCacheOwner('m:one') })

test('a return visit shows the last result at once, then the fresh one', async () => {
  const first = follow(async () => 'old'); await settle(); first.stop()
  markReadCacheStale()
  const second = follow(async () => 'new')
  assert.deepEqual(second.seen, ['old'])
  await settle()
  assert.deepEqual(second.seen, ['old', 'new'])
})

test('a refresh reads from the server and never replays an older result', async () => {
  follow(async () => 'old'); await settle()
  const again = follow(async () => 'new', 1)
  assert.deepEqual(again.seen, [])
  await settle()
  assert.deepEqual(again.seen, ['new'])
})

test('a failed read keeps the last result, and reports only when there was nothing to show', async () => {
  const empty = follow(async () => { throw new Error('down') }); await settle()
  assert.equal(empty.failed.length, 1)
  follow(async () => 'kept'); await settle(); markReadCacheStale()
  const later = follow(async () => { throw new Error('down') }); await settle()
  assert.deepEqual([later.seen, later.failed], [['kept'], []])
})

test('another person never sees what the last one loaded', async () => {
  follow(async () => 'private'); await settle()
  setReadCacheOwner('m:two')
  assert.equal(peekRead('list', ['term']), undefined)
  const other = follow(async () => 'theirs')
  assert.deepEqual(other.seen, [])
  await settle()
  assert.deepEqual(other.seen, ['theirs'])
})

test('nothing arrives after the page is left', async () => {
  const left = follow(async () => 'late'); left.stop(); await settle()
  assert.deepEqual(left.seen, [])
})
