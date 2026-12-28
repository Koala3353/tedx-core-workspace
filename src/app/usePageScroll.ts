import { useEffect, useLayoutEffect, useRef } from 'react'
import { useLocation, useNavigationType } from 'react-router'

const MAX_KEPT = 60
/** How long Back waits for a page's rows to load before it gives up on the old position. */
const RESTORE_MS = 1500

/**
 * Where a page opens: a new page starts at the top, Back and Forward return to where the person
 * was. Filters, tabs and page numbers (same address, other query) leave the scroll alone, and an
 * address with a # part is left to the page that handles it.
 */
export function usePageScroll() {
  const location = useLocation(), type = useNavigationType()
  const kept = useRef(new Map<string, number>())
  const at = useRef({ key: location.key, path: location.pathname })

  useEffect(() => {
    const before = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    // A reload is the browser's to restore.
    const leave = () => { window.history.scrollRestoration = 'auto' }
    let frame = 0
    const note = () => {
      cancelAnimationFrame(frame)
      frame = requestAnimationFrame(() => {
        const map = kept.current
        map.delete(at.current.key)
        map.set(at.current.key, window.scrollY)
        while (map.size > MAX_KEPT) map.delete(map.keys().next().value as string)
      })
    }
    window.addEventListener('pagehide', leave)
    window.addEventListener('scroll', note, { passive: true })
    return () => { cancelAnimationFrame(frame); window.removeEventListener('pagehide', leave); window.removeEventListener('scroll', note); window.history.scrollRestoration = before }
  }, [])

  useLayoutEffect(() => {
    const moved = at.current.path !== location.pathname
    at.current = { key: location.key, path: location.pathname }
    if (!moved || location.hash) return
    const target = type === 'POP' ? kept.current.get(location.key) ?? 0 : 0
    window.scrollTo(0, target)
    if (target === 0) return
    // The rows may still be loading: keep trying until the page is tall enough or the person moves.
    let frame = 0
    const until = performance.now() + RESTORE_MS
    const stop = () => { cancelAnimationFrame(frame); for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.removeEventListener(event, stop) }
    const again = () => {
      if (Math.abs(window.scrollY - target) < 2 || performance.now() > until) { stop(); return }
      window.scrollTo(0, target)
      frame = requestAnimationFrame(again)
    }
    for (const event of ['wheel', 'touchstart', 'keydown', 'pointerdown']) window.addEventListener(event, stop, { passive: true })
    frame = requestAnimationFrame(again)
    return stop
  }, [location.key, location.pathname, location.hash, type])
}
