import assert from 'node:assert/strict'
import { test } from 'node:test'
import { googleCalendar, validEvent, type CoreEvent } from './provider.ts'

const event: CoreEvent = { title: '[LOG] Venue plan', startOn: '2027-01-10', endOn: '2027-01-11', description: 'Notes', path: '/calendar', colorId: null, guests: ['a@example.org'] }
const calendar = 'team@group.calendar.google.com'

/** Google with one existing entry, created by the portal before work was private. */
function google(visibility?: string) {
  const writes: { url: URL; body: Record<string, unknown> }[] = []
  const remote = { id: 'abcde1', status: 'confirmed', etag: '"1"', summary: event.title, description: 'Notes\n\nOpen in the TEDx portal: https://x.org/calendar',
    start: { date: event.startOn }, end: { date: event.endOn }, attendees: [{ email: 'a@example.org' }], extendedProperties: { private: { workspaceEvent: 'abcde1' } }, ...(visibility ? { visibility } : {}) }
  const fetcher = (async (input: URL, init: RequestInit) => {
    if (init.method === 'GET') return new Response(JSON.stringify(remote))
    const body = JSON.parse(String(init.body)) as Record<string, unknown>
    writes.push({ url: new URL(input), body })
    return new Response(JSON.stringify({ ...remote, ...body, etag: '"2"' }))
  }) as unknown as typeof fetch
  return { writes, api: googleCalendar(fetcher) }
}
const change = (e: CoreEvent) => ({ id: 'abcde1', version: 2, tombstone: false, etag: '"1"', event: e })

test('work already on the calendar becomes private without emailing anyone', async () => {
  const { writes, api } = google()
  await api.apply('token', calendar, change({ ...event, private: true }), 'https://x.org')
  assert.equal(writes.length, 1)
  assert.equal(writes[0].body.visibility, 'private')
  assert.equal(writes[0].url.searchParams.get('sendUpdates'), 'none')
})
test('entries that already match are not written again', async () => {
  const meeting = google(), work = google('private')
  await meeting.api.apply('token', calendar, change(event), 'https://x.org')
  await work.api.apply('token', calendar, change({ ...event, private: true }), 'https://x.org')
  assert.equal(meeting.writes.length + work.writes.length, 0)
})
test('the private flag must be a boolean', () => {
  assert.equal(validEvent({ ...event, private: true }), true)
  assert.equal(validEvent({ ...event, private: 'yes' }), false)
})
