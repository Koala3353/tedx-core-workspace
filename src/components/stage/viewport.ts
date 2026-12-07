import { useSyncExternalStore } from 'react'
import { prefersReducedMotion } from './springs'
import './viewport.css'

/*
 * The on-screen keyboard, measured once for the whole app.
 *
 * iOS Safari does not resize the page when the keyboard opens: it lays the keyboard over the
 * layout viewport and only window.visualViewport shrinks. Anything `position: fixed; bottom: 0`
 * or sized with 100vh/100dvh stays under the keyboard. So this module watches visualViewport and
 * writes, on <html>:
 *   --kb      px of layout viewport hidden under the keyboard (0 when closed)
 *   --vvh     visible height in px (the visual viewport)
 *   --vv-top  px the visual viewport is scrolled down inside the layout viewport
 *   data-keyboard="open" while a keyboard covers the page
 * viewport.css uses them to lift sheets, the save bar, toasts and docks above the keyboard, cap
 * sheet heights to what is visible and hide the bottom tab bar. Android Chrome resizes the page
 * itself (index.html asks for interactive-widget=resizes-content), so --kb stays 0 there.
 *
 * It also keeps the field you are typing in visible: after the keyboard settles, a focused field
 * inside a sheet, dialog or palette is centred in its scroll box; on a page it is scrolled into
 * view only when the keyboard or a fixed bar covers it.
 */

type KeyboardState = { open: boolean; inset: number; height: number }

const CLOSED: KeyboardState = { open: false, inset: 0, height: 0 }
let state: KeyboardState = CLOSED
let installed = false
const listeners = new Set<() => void>()

/** Containers whose own scroll box should centre the focused field. */
const SCROLL_HOSTS = '.st-sheet, dialog, [role="dialog"], .palette__panel, [data-kb-reveal]'
const EDITABLE = 'textarea, select, [contenteditable=""], [contenteditable="true"], input:not([type="checkbox"]):not([type="radio"]):not([type="button"]):not([type="submit"]):not([type="reset"]):not([type="range"]):not([type="color"]):not([type="file"]):not([type="hidden"])'

function isEditable(el: Element | null): el is HTMLElement {
  return el instanceof HTMLElement && el.matches(EDITABLE)
}

/** Height of the box fixed elements are laid out in (the layout viewport), measured directly. */
let probe: HTMLDivElement | null = null
function layoutHeight() {
  if (!probe) {
    probe = document.createElement('div')
    probe.setAttribute('aria-hidden', 'true')
    probe.style.cssText = 'position:fixed;top:0;bottom:0;left:0;width:0;visibility:hidden;pointer-events:none;'
    document.documentElement.appendChild(probe)
  }
  return probe.getBoundingClientRect().height || window.innerHeight
}

function measure() {
  const vv = window.visualViewport
  const root = document.documentElement
  if (!vv) return
  const full = layoutHeight()
  // Pinch zoom also shrinks the visual viewport; that is not a keyboard.
  const zoomed = vv.scale > 1.02
  const raw = full - vv.offsetTop - vv.height
  // Under ~40px is toolbar wobble, not a keyboard (a hardware keyboard's accessory bar is ~55px).
  const inset = !zoomed && raw > 40 ? Math.round(raw) : 0
  // Android Chrome (resizes-content) shrinks the page itself: --kb stays 0, but the keyboard is
  // still "open" for hiding the tab bar when the window lost a lot of height while typing.
  if (window.innerWidth !== baseWidth) { baseWidth = window.innerWidth; baseHeight = 0 }
  baseHeight = Math.max(baseHeight, window.innerHeight)
  const resized = isEditable(document.activeElement) && window.innerHeight < baseHeight - 120
  const open = inset > 0 || resized
  root.style.setProperty('--kb', inset + 'px')
  root.style.setProperty('--vvh', Math.round(zoomed ? full : vv.height) + 'px')
  root.style.setProperty('--vv-top', Math.round(open ? vv.offsetTop : 0) + 'px')
  if (open) root.setAttribute('data-keyboard', 'open')
  else root.removeAttribute('data-keyboard')
  if (open !== state.open || inset !== state.inset || Math.round(vv.height) !== state.height) {
    state = { open, inset, height: Math.round(vv.height) }
    for (const l of listeners) l()
  }
}

let frame = 0
let baseWidth = 0, baseHeight = 0
function schedule() {
  if (frame) return
  frame = requestAnimationFrame(() => { frame = 0; measure() })
}

/** Nearest ancestor that actually scrolls vertically. */
function scrollParent(el: HTMLElement, stop: Element | null): HTMLElement | null {
  for (let node = el.parentElement; node && node !== stop?.parentElement; node = node.parentElement) {
    const oy = getComputedStyle(node).overflowY
    if ((oy === 'auto' || oy === 'scroll') && node.scrollHeight > node.clientHeight + 1) return node
  }
  return null
}

/** Height covered at the bottom of the visible area by fixed bars that sit above the keyboard. */
function bottomCover() {
  let cover = 0
  for (const el of document.querySelectorAll<HTMLElement>('.st-savebar[data-open], .td-rail, .spot-bar')) {
    const r = el.getBoundingClientRect()
    if (!r.height || getComputedStyle(el).visibility === 'hidden' || getComputedStyle(el).display === 'none') continue
    const vv = window.visualViewport
    const bottom = vv ? vv.offsetTop + vv.height : window.innerHeight
    if (r.top < bottom && r.bottom > bottom - 4) cover = Math.max(cover, bottom - r.top)
  }
  return cover
}

/** Keep a focused field visible above the keyboard. Exported for components that open a field late. */
export function revealField(el: HTMLElement) {
  if (!el.isConnected || document.activeElement !== el) return
  const behavior: ScrollBehavior = prefersReducedMotion() ? 'auto' : 'smooth'
  const host = el.closest(SCROLL_HOSTS)
  if (host) {
    const box = scrollParent(el, host)
    if (!box) return
    const r = el.getBoundingClientRect(), b = box.getBoundingClientRect()
    // Tall textareas: show the top of the field (where the caret usually is) rather than its middle.
    const target = r.height > b.height * 0.6 ? r.top - b.top - 12 : (r.top + r.height / 2) - (b.top + b.height / 2)
    if (Math.abs(target) > 8) box.scrollBy({ top: target, behavior })
    return
  }
  const vv = window.visualViewport
  const top = vv ? vv.offsetTop : 0
  const bottom = (vv ? vv.offsetTop + vv.height : window.innerHeight) - bottomCover()
  const r = el.getBoundingClientRect()
  if (r.top < top + 72 || r.bottom > bottom - 12) el.scrollIntoView({ block: 'center', behavior })
}

function onFocusIn(event: FocusEvent) {
  const el = event.target as Element | null
  if (!isEditable(el) || !window.matchMedia('(pointer: coarse)').matches) return
  // Wait for the keyboard to finish rising (iOS ~250ms), then once more in case it was slow.
  const run = () => { measure(); revealField(el) }
  window.setTimeout(run, 320)
  window.setTimeout(run, 650)
}

/** Install the listeners once. Safe to call many times; the kit calls it on import. */
export function installViewportVars() {
  if (installed || typeof window === 'undefined' || typeof document === 'undefined') return
  installed = true
  const vv = window.visualViewport
  vv?.addEventListener('resize', schedule)
  vv?.addEventListener('scroll', schedule)
  window.addEventListener('resize', schedule)
  window.addEventListener('orientationchange', schedule)
  document.addEventListener('focusin', onFocusIn)
  // iOS can leave a stale inset after a field blurs and the keyboard drops without a resize.
  document.addEventListener('focusout', () => window.setTimeout(schedule, 120))
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', measure, { once: true })
  else measure()
}

const subscribe = (l: () => void) => { installViewportVars(); listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => state
const serverSnapshot = () => CLOSED

/** `{ open, inset, height }` of the on-screen keyboard. Re-renders only when it changes. */
export function useKeyboard(): KeyboardState {
  return useSyncExternalStore(subscribe, snapshot, serverSnapshot)
}

installViewportVars()
