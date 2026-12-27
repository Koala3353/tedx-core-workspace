import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { test } from 'node:test'
import { signedRun } from './handler.ts'

const secret = 'k'.repeat(40), now = 1_800_000_000_000, ts = '1800000000'
const good = JSON.stringify({ v: 1, kind: 'calendar-sync', ts })
const url = (body: string, key = secret, at = ts) =>
  new URL('https://x.org/calendar-sync?ts=' + at + '&sig=' + createHmac('sha256', key).update(at + '.' + body).digest('hex'))

test('a signed scheduled run is accepted', async () => assert.equal(await signedRun(url(good), good, secret, now), true))
test('a wrong key, changed body or old timestamp is refused', async () => {
  assert.equal(await signedRun(url(good, 'x'.repeat(40)), good, secret, now), false)
  assert.equal(await signedRun(url(good), good + ' ', secret, now), false)
  assert.equal(await signedRun(url(good), good, secret, now + 301_000), false)
})
test('a signature made for another job is refused', async () => {
  const report = JSON.stringify({ v: 1, kind: 'daily', ts })
  assert.equal(await signedRun(url(report), report, secret, now), false)
})
