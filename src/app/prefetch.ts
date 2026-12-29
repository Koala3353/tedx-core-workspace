import { stripBase } from '../lib/basePath'

/**
 * Warms route chunks before they are needed: when a pointer rests on, a finger lands on, or
 * focus reaches a link to a lazy page, and once the browser is idle after the first render.
 * Skipped on Save-Data and 2G. With `onData`, link intent (pointer or touch, not keyboard focus)
 * also starts the destination's first reads; the read cache keeps each to one request at a time.
 */
export type Preload = () => Promise<unknown>
type Rule = readonly [pattern: RegExp, preload: Preload]

function constrained(): boolean {
  const connection = (navigator as Navigator & { connection?: { saveData?: boolean; effectiveType?: string } }).connection
  return !!connection && (connection.saveData === true || /(?:^|-)2g$/.test(connection.effectiveType ?? ''))
}

function whenIdle(task: () => void, timeout = 4000) {
  const idle = (window as Window & { requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number }).requestIdleCallback
  if (idle) idle(task, { timeout })
  else window.setTimeout(task, 1500)
}

/**
 * Runs once the opening screen has gone and the first page has had a moment for its own data. "Idle"
 * alone is not enough: the browser is idle while it waits for the sign-in check, and the code of a
 * dozen other pages then competed with the page being opened.
 */
function afterOpening(task: () => void) {
  if (window.__tedxBoot && !window.__tedxBoot.released) window.setTimeout(() => afterOpening(task), 400)
  else window.setTimeout(() => whenIdle(task), 1200)
}

/** Pages most people open next: their first read runs once ahead of time, when the browser is idle. */
const idleData = ['/tasks', '/calendar', '/committees', '/people']

const warmed = new Set<Preload>()
function warm(preload: Preload) {
  if (warmed.has(preload)) return
  warmed.add(preload)
  // A failed prefetch is forgotten so a real visit retries (and recovers) normally.
  preload().catch(() => warmed.delete(preload))
}

/** Delegated listeners for every same-app link, plus an idle warm-up of the likely next pages. */
export function installRoutePrefetch(rules: readonly Rule[], onIdle: readonly Preload[], onData?: (path: string) => void): () => void {
  if (typeof document === 'undefined') return () => {}
  const forPath = (path: string) => rules.find(([pattern]) => pattern.test(path))?.[1]
  const onIntent = (event: Event) => {
    if (constrained()) return
    const anchor = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
    if (!anchor || anchor.origin !== window.location.origin || anchor.target === '_blank') return
    const path = stripBase(anchor.pathname)
    const preload = forPath(path)
    if (preload) warm(preload)
    if (onData && event.type !== 'focusin') { try { onData(path.replace(/(.)\/$/, '$1')) } catch { /* Prefetch is optional. */ } }
  }
  const options = { passive: true, capture: true } as const
  for (const type of ['pointerover', 'focusin', 'touchstart'] as const) document.addEventListener(type, onIntent, options)
  // Signed-out visitors on the sign-in pages don't need workspace pages yet.
  afterOpening(() => {
    if (constrained() || /^\/(?:login|auth|guest)(?:\/|$)/.test(stripBase(window.location.pathname))) return
    onIdle.forEach(warm)
    // Then every page in this person's own menu, one at a time, and the data of the busiest ones.
    window.setTimeout(() => {
      const paths = [...new Set([...document.querySelectorAll<HTMLAnchorElement>('nav a[href]')].filter(link => link.origin === window.location.origin).map(link => stripBase(link.pathname)))]
      const next = () => whenIdle(() => {
        const path = paths.shift()
        if (path === undefined || document.visibilityState === 'hidden') return
        const preload = forPath(path)
        if (preload) warm(preload)
        if (onData && idleData.includes(path)) { try { onData(path) } catch { /* Prefetch is optional. */ } }
        next()
      })
      next()
    }, 1500)
  })
  return () => { for (const type of ['pointerover', 'focusin', 'touchstart'] as const) document.removeEventListener(type, onIntent, options) }
}
