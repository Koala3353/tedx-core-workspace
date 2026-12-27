// Runs the real apps-script/Code.gs with stand-ins for Google's services.
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'
import { signedRun } from './handler.ts'

type Call = { url: string; headers?: Record<string, string>; payload?: string }
const secrets: Record<string, string> = { HMAC_SECRET: 'h'.repeat(40), NOTIFICATION_DISPATCH_SECRET: 'n', EMAIL_DISPATCH_SECRET: 'e', TELEGRAM_DISPATCH_SECRET: 't' }

function run(clock: string, props = secrets, fail = false) {
  const rounds: Call[][] = [], errors: string[] = []
  const quiet = () => {}
  const context = vm.createContext({
    console: { log: quiet, warn: quiet, error: (line: string) => errors.push(line) },
    PropertiesService: { getScriptProperties: () => ({ getProperties: () => props }) },
    Utilities: { formatDate: () => clock, Charset: { UTF_8: 'utf8' }, computeHmacSha256Signature: (text: string, key: string) => [...createHmac('sha256', key).update(text).digest()].map(b => b > 127 ? b - 256 : b) },
    UrlFetchApp: { fetchAll: (calls: Call[]) => { rounds.push(calls); if (fail) throw Error('Address unavailable'); return calls.map(() => ({ getResponseCode: () => 200, getContentText: () => '{}' })) } },
  })
  vm.runInContext(readFileSync(new URL('../../../apps-script/Code.gs', import.meta.url), 'utf8') + '\nrunReminders()', context)
  return { rounds, errors, names: JSON.parse(JSON.stringify(rounds.map(r => r.map(c => new URL(c.url).pathname.split('/').pop())))) as string[][] }
}

test('by day, notifications and the calendar go first, then email and Telegram', () => {
  assert.deepEqual(run('14:21').names, [['dispatch-notifications', 'calendar-sync'], ['email-adapter', 'dispatch-telegram']])
  assert.equal(run('8:6').names.length, 2)
  assert.equal(run('20:51').names.length, 2)
})
test('at night, email and Telegram check in every half hour', () => {
  assert.equal(run('23:21').names.length, 1)
  assert.equal(run('23:36').names.length, 2)
  assert.equal(run('3:6').names.length, 2)
  assert.equal(run('7:51').names.length, 1)
})
test('the calendar call is signed the way calendar-sync checks it', async () => {
  const call = run('14:21').rounds[0][1]
  assert.equal(await signedRun(new URL(call.url), call.payload ?? '', secrets.HMAC_SECRET), true)
})
test('a failed round does not stop the next one, and a missing bot secret skips Telegram', () => {
  const failed = run('14:21', secrets, true)
  assert.equal(failed.rounds.length, 2)
  assert.equal(failed.errors.length, 2)
  assert.deepEqual(run('14:21', { ...secrets, TELEGRAM_DISPATCH_SECRET: '' }).names[1], ['email-adapter'])
})
