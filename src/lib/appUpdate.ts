import { lazy, type ComponentType, type LazyExoticComponent } from 'react'

/**
 * New-build handling for a static host. GitHub Pages serves index.html with max-age=600 and
 * every deploy renames the hashed chunks, so a tab opened before a deploy can ask for a chunk
 * that no longer exists. The page never reloads on its own for that: it shows a small
 * "A new version is ready" notice and the person chooses when to reload.
 *
 * The one exception is opening a page whose code is missing: the person is already moving,
 * so one reload is allowed, at most once per build (keyed by this module's hashed URL).
 */
const updateEvent = 'tedx:update-ready'
// This module's URL carries the build's content hash in production, so it changes per deploy.
const buildId = import.meta.url
const reloadKey = 'tedx.chunk-reload:' + buildId
let ready = false

export function isUpdateReady(): boolean { return ready }

/** Show the "new version" notice. Safe to call more than once. */
export function announceUpdate(): void {
  if (ready) return
  ready = true
  window.dispatchEvent(new Event(updateEvent))
}

export function onUpdateReady(listener: () => void): () => void {
  window.addEventListener(updateEvent, listener)
  return () => window.removeEventListener(updateEvent, listener)
}

/** Reload from the site itself: forget the page kept on this device first (public/workspace-sw.js). */
export async function reloadFresh(): Promise<void> {
  const forget = async () => { for (const name of await caches.keys()) if (name.startsWith('tedx-app-shell-')) await caches.delete(name) }
  try { await Promise.race([forget(), new Promise(resolve => setTimeout(resolve, 800))]) } catch { /* Storage optional. */ }
  window.location.reload()
}

/** One reload per build for a missing page chunk during navigation. Returns false when already used. */
export function reloadOnceForMissingChunk(): boolean {
  try {
    if (sessionStorage.getItem(reloadKey) === '1') return false
    sessionStorage.setItem(reloadKey, '1')
  } catch { return false }
  void reloadFresh()
  return true
}

/** A chunk loaded fine, so this build works; a later missing chunk may reload once again. */
export function chunkLoaded(): void {
  try { sessionStorage.removeItem(reloadKey) } catch { /* Storage is optional. */ }
}

/** Vite reports failed preloads of dynamic imports here. Show the notice instead of failing hard. */
export function watchForStaleBuild(): void {
  window.addEventListener('vite:preloadError', event => { event.preventDefault(); announceUpdate() })
}

/**
 * React.lazy for one named export, safe across deploys. Because watchForStaleBuild cancels Vite's
 * preload error, a missing chunk resolves to undefined instead of failing; plain lazy() then crashes
 * with "_result is undefined" (seen on /notifications from tabs older than a deploy). Here a missing
 * module or export shows the "new version" notice and renders nothing, or, with reload, reloads once
 * per build like a page chunk.
 */
// eslint-disable-next-line @typescript-eslint/no-explicit-any
export function lazyExport<M, K extends keyof M>(load: () => Promise<M>, name: K, options: { reload?: boolean } = {}): LazyExoticComponent<M[K] & ComponentType<any>> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  type C = M[K] & ComponentType<any>
  return lazy(async () => {
    const module = await load().catch(() => undefined) as M | undefined
    const component = module?.[name]
    if (typeof component === 'function' || (typeof component === 'object' && component !== null)) {
      chunkLoaded()
      return { default: component as C }
    }
    if (options.reload && reloadOnceForMissingChunk()) return new Promise<never>(() => {})
    announceUpdate()
    return { default: Missing as unknown as C }
  })
}
function Missing() { return null }

/*
 * Every deploy renames the code files, so a tab left open across a deploy asks for files that are
 * gone the next time it opens a page it hasn't loaded yet. Instead of waiting for that to fail,
 * check now and then whether the site has a newer build; if it does, the next page change does a
 * full load of the destination, so the person lands on the new version without an error.
 */
let stale = false

/** True once a newer build than this tab's is live. */
export function isStaleBuild(): boolean { return stale }

function entryName(html: string | null): string | null {
  return html ? /assets\/(index-[\w-]+\.js)/.exec(html)?.[1] ?? null : null
}

/**
 * The service worker opens the app from this device, so it fetches a new build first and then says which
 * build the next open will use. The notice shows only after that, and Reload always opens the new version.
 * Null when it can't tell; undefined when there is no worker or it never answers (an older one).
 */
function askWorker(): Promise<string | null | undefined> {
  const worker = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null
  if (!worker) return Promise.resolve(undefined)
  return new Promise(resolve => {
    const { port1, port2 } = new MessageChannel()
    const timer = setTimeout(() => resolve(undefined), 30_000)
    port1.onmessage = event => { clearTimeout(timer); resolve((event.data as { build?: string | null }).build ?? null) }
    worker.postMessage({ type: 'refresh-shell' }, [port2])
  })
}

async function checkForNewBuild(): Promise<void> {
  if (stale) return
  const mine = entryName(document.querySelector<HTMLScriptElement>('script[type="module"][src*="/assets/index-"]')?.src ?? null)
  if (!mine) return // The dev server has no hashed entry.
  const next = await askWorker()
  if (next !== undefined) {
    if (next && next !== mine) { stale = true; announceUpdate() }
    return
  }
  try {
    // The query string keeps the service worker and the HTTP cache out of the way.
    const response = await fetch(`${import.meta.env.BASE_URL}index.html?build=${Date.now()}`, { cache: 'no-store', credentials: 'omit' })
    if (!response.ok) return
    const live = entryName(await response.text())
    if (live && live !== mine) { stale = true; announceUpdate() }
  } catch { /* Offline or blocked: try again later. */ }
}

/** Check on start, every 5 minutes while visible, and whenever the tab comes back into view. */
export function watchForNewBuilds(): void {
  void checkForNewBuild()
  window.setInterval(() => { if (document.visibilityState === 'visible') void checkForNewBuild() }, 5 * 60 * 1000)
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') void checkForNewBuild() })
}
