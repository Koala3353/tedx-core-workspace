import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import vm from 'node:vm'

// Runs public/workspace-sw.js against a small stand-in for the browser's caches and the site.
const origin = 'https://site.test', base = '/app/'
const page = (build: string, boot = '1') => `<link href="${base}boot.css?v=${boot}"><script src="${base}assets/index-${build}.js"></script><script src="${base}assets/vendor-x.js"></script>`

function start() {
  const site = new Map<string, string>(), stores = new Map<string, Map<string, Response>>(), asked: string[] = []
  const pathOf = (key: string | { url: string }) => { const url = new URL(typeof key === 'string' ? key : key.url, origin); return url.pathname + url.search }
  const caches = {
    open: (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>(); stores.set(name, store)
      return Promise.resolve({
        match: (key: string | { url: string }) => Promise.resolve(store.get(pathOf(key))?.clone()),
        put: (key: string, value: Response) => { store.set(pathOf(key), value); return Promise.resolve() },
        delete: (key: { url: string }) => Promise.resolve(store.delete(pathOf(key))),
        keys: () => Promise.resolve([...store.keys()].map(key => ({ url: origin + key }))),
        addAll: () => Promise.resolve(),
      })
    },
    keys: () => Promise.resolve([...stores.keys()]), delete: (name: string) => Promise.resolve(stores.delete(name)),
  }
  const fetch = (key: string | { url: string }) => { const path = pathOf(key); asked.push(path); const body = site.get(path); return Promise.resolve(new Response(body ?? 'missing', { status: body === undefined ? 404 : 200 })) }
  type Handler = (event: Record<string, unknown>) => void
  const handlers = new Map<string, Handler>(), navigator = { onLine: true }
  const self = { registration: { scope: origin + base }, location: { origin }, navigator, clients: { claim: () => Promise.resolve() }, skipWaiting: () => Promise.resolve(), addEventListener: (name: string, run: Handler) => handlers.set(name, run) }
  vm.runInNewContext(readFileSync(new URL('../../public/workspace-sw.js', import.meta.url), 'utf8'), { self, caches, fetch, Request: class { url: string; constructor(url: string) { this.url = origin + url } }, Response, URL, clients: self.clients })
  const send = async (name: string, event: Record<string, unknown>) => {
    const waits: Promise<unknown>[] = []; let reply: Promise<Response> | undefined
    handlers.get(name)!({ ...event, waitUntil: (work: Promise<unknown>) => waits.push(work), respondWith: (answer: Promise<Response>) => { reply = answer } })
    const response = await reply; await Promise.all(waits); return response
  }
  const open = async (path = '') => (await send('fetch', { request: { method: 'GET', mode: 'navigate', url: origin + base + path, headers: new Headers() } }))!.text()
  const publish = (build: string, boot?: string) => { site.set(base, page(build, boot)); site.set(`${base}assets/index-${build}.js`, build); site.set(`${base}assets/vendor-x.js`, 'v'); site.set(`${base}boot.css?v=${boot ?? '1'}`, 'css') }
  return { site, stores, asked, navigator, send, open, publish }
}

test('the app opens from this device, and a new version waits for the next open', async () => {
  const app = start()
  app.publish('one'); await app.send('install', {})
  assert.equal(await app.open('tasks'), page('one'))
  app.publish('two', '2')
  assert.equal(await app.open(), page('one'))
  assert.equal(await app.open(), page('two', '2'))
  assert.deepEqual([...app.stores.get('tedx-app-shell-1')!.keys()].sort(), [base, `${base}boot.css?v=2`])
})

test('a version with a missing file never replaces the one that works', async () => {
  const app = start()
  app.publish('one'); await app.send('install', {})
  app.publish('two'); app.site.delete(`${base}assets/index-two.js`)
  await app.open()
  assert.equal(await app.open(), page('one'))
  app.publish('two'); await app.open()
  assert.equal(await app.open(), page('two'))
})

test('an unchanged version downloads only the page again', async () => {
  const app = start()
  app.publish('one'); await app.send('install', {}); app.asked.length = 0
  await app.open()
  assert.deepEqual(app.asked, [base])
})

test('without a kept page, or offline, the site is asked as before', async () => {
  const app = start()
  app.publish('one')
  assert.equal(await app.open(), page('one'))
  app.navigator.onLine = false; app.site.set(base, 'from the site')
  assert.equal(await app.open(), 'from the site')
})
