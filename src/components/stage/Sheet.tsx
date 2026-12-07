import { useEffect, useId, useLayoutEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode, type RefObject } from 'react'
import { createPortal } from 'react-dom'
import { X } from 'lucide-react'
import { prefersReducedMotion } from './springs'
import './stage.css'
import './viewport'

export type SheetProps = {
  open: boolean
  /** Called on Esc, scrim tap, the close button or a swipe down (when dismissible). */
  onClose: () => void
  title: ReactNode
  /** One plain sentence under the title. */
  description?: ReactNode
  children?: ReactNode
  /** Actions pinned under the scrolling body (use <SheetActions>). */
  footer?: ReactNode
  /** false: no close button, Esc and scrim do nothing (a decision must be made). Default true. */
  dismissible?: boolean
  /** Element to focus first. Default: the title. */
  initialFocus?: RefObject<HTMLElement | null>
  wide?: boolean
  role?: 'dialog' | 'alertdialog'
  className?: string
}

const EXIT_MS = 260
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), summary'
let openCount = 0

/**
 * Bottom sheet on phones, centred dialog from 40rem. Focus moves in and is trapped, Esc closes,
 * the page behind is inert and does not scroll, a swipe down on the grabber or title closes it,
 * and focus returns to the opener. Rises on the soft spring; reduced motion fades.
 */
export function Sheet({ open, onClose, title, description, children, footer, dismissible = true, initialFocus, wide, role = 'dialog', className }: SheetProps) {
  const [mounted, setMounted] = useState(open)
  const [shown, setShown] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const panel = useRef<HTMLDivElement>(null)
  const heading = useRef<HTMLHeadingElement>(null)
  const opener = useRef<HTMLElement | null>(null)
  const closeRef = useRef(onClose)
  const titleId = useId(), descId = useId()
  useLayoutEffect(() => { closeRef.current = onClose })

  // Mount, then flip data-open on the next frame so the enter transition runs; unmount after exit.
  useEffect(() => {
    if (open) {
      opener.current = document.activeElement instanceof HTMLElement ? document.activeElement : null
      setMounted(true)
      const frame = requestAnimationFrame(() => requestAnimationFrame(() => setShown(true)))
      return () => cancelAnimationFrame(frame)
    }
    setShown(false)
    const timer = window.setTimeout(() => setMounted(false), prefersReducedMotion() ? 130 : EXIT_MS)
    return () => window.clearTimeout(timer)
  }, [open])

  // While open: page behind is inert and locked; focus goes in; it comes back to the opener.
  useEffect(() => {
    if (!open || !mounted) return
    const me = root.current
    const others = Array.from(document.body.children).filter((el): el is HTMLElement => el instanceof HTMLElement && el !== me && !el.hasAttribute('inert') && !el.hasAttribute('data-st-live') && !el.contains(me))
    others.forEach(el => el.setAttribute('inert', ''))
    openCount++
    document.documentElement.style.overflow = 'hidden'
    const focusTimer = window.setTimeout(() => (initialFocus?.current ?? heading.current)?.focus({ preventScroll: true }), 40)
    const back = opener.current
    return () => {
      window.clearTimeout(focusTimer)
      others.forEach(el => el.removeAttribute('inert'))
      openCount = Math.max(0, openCount - 1)
      if (!openCount) document.documentElement.style.overflow = ''
      if (back && back.isConnected) back.focus({ preventScroll: true })
    }
  }, [open, mounted, initialFocus])

  function keys(event: React.KeyboardEvent) {
    if (event.key === 'Escape') {
      event.stopPropagation()
      if (dismissible) closeRef.current()
      return
    }
    if (event.key !== 'Tab' || !panel.current) return
    const all = Array.from(panel.current.querySelectorAll<HTMLElement>(FOCUSABLE)).filter(el => el.offsetParent !== null || el === document.activeElement)
    if (!all.length) { event.preventDefault(); return }
    const first = all[0], last = all[all.length - 1]
    if (event.shiftKey && (document.activeElement === first || document.activeElement === heading.current)) { event.preventDefault(); last.focus() }
    else if (!event.shiftKey && document.activeElement === last) { event.preventDefault(); first.focus() }
  }

  // Swipe down to close (phone layout only). Follows the finger; a flick or 96px closes.
  const drag = useRef<{ y: number; t: number; dy: number; id: number } | null>(null)
  function down(event: ReactPointerEvent) {
    if (!dismissible || event.button !== 0 || (event.target as Element).closest('button, a, input, select, textarea')) return
    if (window.matchMedia('(min-width: 40rem)').matches || drag.current) return
    drag.current = { y: event.clientY, t: performance.now(), dy: 0, id: event.pointerId }
    ;(event.currentTarget as Element).setPointerCapture(event.pointerId)
    panel.current?.setAttribute('data-dragging', '')
  }
  function move(event: ReactPointerEvent) {
    const d = drag.current
    if (!d || d.id !== event.pointerId || !panel.current) return
    const raw = event.clientY - d.y
    d.dy = raw > 0 ? raw : raw * 0.2 // friction upward instead of a wall
    panel.current.style.transform = `translateY(${d.dy.toFixed(1)}px)`
  }
  function up(event: ReactPointerEvent) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    drag.current = null
    const velocity = d.dy / Math.max(1, performance.now() - d.t)
    panel.current?.removeAttribute('data-dragging')
    if (panel.current) panel.current.style.transform = ''
    if (d.dy > 96 || (d.dy > 12 && velocity > 0.5)) closeRef.current()
  }

  if (!mounted || typeof document === 'undefined') return null
  return createPortal(<div ref={root} className="st-sheet-root" data-open={shown || undefined} onKeyDown={keys}>
    <div className="st-scrim" aria-hidden="true" onClick={() => { if (dismissible) closeRef.current() }} />
    <div ref={panel} role={role} aria-modal="true" aria-labelledby={titleId} aria-describedby={description ? descId : undefined}
      className={`st-sheet${wide ? ' st-sheet--wide' : ''}${className ? ' ' + className : ''}`}>
      <div className="st-sheet__grab" aria-hidden="true" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} />
      <div className="st-sheet__head" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
        <h2 ref={heading} id={titleId} tabIndex={-1}>{title}</h2>
        {dismissible ? <button type="button" className="icon-button" aria-label="Close" onClick={() => closeRef.current()}><X className="icon" size={20} strokeWidth={1.9} aria-hidden="true" /></button> : null}
      </div>
      <div className="st-sheet__body">
        {description ? <p className="st-sheet__lead" id={descId}>{description}</p> : null}
        {children}
      </div>
      {footer ? <div className="st-sheet__foot">{footer}</div> : null}
    </div>
  </div>, document.body)
}

/** Stacked full-width actions for a sheet: primary first, then secondary, then quiet. */
export function SheetActions({ children, row }: { children: ReactNode; row?: boolean }) {
  return <div className={`st-stack${row ? ' st-sheet__foot--row' : ''}`}>{children}</div>
}
