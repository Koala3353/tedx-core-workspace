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

/*
 * Only a focused text field can raise a keyboard. Without that guard, iOS rubber-band overscroll
 * (visualViewport.offsetTop goes negative for a moment) and Safari's toolbar collapsing (the
 * layout and visual viewports disagree by ~80px mid-animation) both looked like a keyboard: the
 * tab bar vanished and fixed things moved, and if no later event fired the page stayed that way.
 * So: the keyboard is open only while an editable element has focus AND the visible area is more
 * than KB_MIN px shorter than the layout viewport. Opening waits for two agreeing measurements
 * (OPEN_DELAY apart); closing is immediate, and blur clears it at once.
 */
const KB_MIN = 120
const OPEN_DELAY = 90
let openTimer = 0

function write(open: boolean, inset: number, vvh: number, top: number) {
  const root = document.documentElement
  root.style.setProperty('--kb', inset + 'px')
  root.style.setProperty('--vvh', vvh + 'px')
  root.style.setProperty('--vv-top', top + 'px')
  if (open) root.setAttribute('data-keyboard', 'open')
  else root.removeAttribute('data-keyboard')
  if (open !== state.open || inset !== state.inset || vvh !== state.height) {
    state = { open, inset, height: vvh }
    for (const l of listeners) l()
  }
}

/** What the viewport says right now, without applying it. */
function read() {
  const vv = window.visualViewport
  if (!vv) return null
  const full = layoutHeight()
  // Pinch zoom also shrinks the visual viewport; that is not a keyboard.
  const zoomed = vv.scale > 1.02
  // Overscroll at the top pulls offsetTop below 0 (and past the bottom, above its maximum):
  // clamp it to the layout viewport so a bounce never reads as a hidden strip.
  const offsetTop = Math.min(Math.max(0, vv.offsetTop), Math.max(0, full - vv.height))
  const height = Math.min(full, vv.height)
  const typing = isEditable(document.activeElement)
  const raw = full - offsetTop - height
  const inset = typing && !zoomed && raw > KB_MIN ? Math.round(raw) : 0
  // Android Chrome (resizes-content) shrinks the page itself: --kb stays 0, but the keyboard is
  // still "open" for hiding the tab bar when the window lost a lot of height while typing.
  if (window.innerWidth !== baseWidth) { baseWidth = window.innerWidth; baseHeight = 0 }
  baseHeight = Math.max(baseHeight, window.innerHeight)
  const resized = typing && window.innerHeight < baseHeight - KB_MIN
  const open = inset > 0 || resized
  return { open, inset, vvh: Math.round(zoomed ? full : height), top: open ? Math.round(offsetTop) : 0 }
}

function measure() {
  const next = read()
  if (!next) return
  if (next.open && !state.open) {
    // Debounce opening: a transient overscroll or toolbar animation will not survive the wait.
    if (!openTimer) {
      openTimer = window.setTimeout(() => {
        openTimer = 0
        const again = read()
        if (again) write(again.open, again.inset, again.vvh, again.top)
      }, OPEN_DELAY)
    }
    // Keep the closed layout meanwhile, but let sheets track the visible height.
    write(false, 0, next.vvh, 0)
    return
  }
  if (openTimer && !next.open) { clearTimeout(openTimer); openTimer = 0 }
  write(next.open, next.inset, next.vvh, next.top)
}

/** Field lost focus to something that is not a field: the keyboard is going away, drop it now. */
function onFocusOut(event: FocusEvent) {
  if (!isEditable(event.relatedTarget as Element | null)) {
    if (openTimer) { clearTimeout(openTimer); openTimer = 0 }
    if (state.open) write(false, 0, state.height, 0)
  }
  // iOS can leave a stale inset after a field blurs and the keyboard drops without a resize.
  window.setTimeout(schedule, 120)
  window.setTimeout(schedule, 450)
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
  document.addEventListener('focusout', onFocusOut)
  // Back from another app or tab: the keyboard is gone whatever the last event said.
  window.addEventListener('pageshow', schedule)
  document.addEventListener('visibilitychange', schedule)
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
