import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { useInRouterContext, useLocation } from 'react-router'
import { CircleAlert, CircleCheck, Info, Undo2, X } from 'lucide-react'
import './toast.css'
import './stage/viewport'

export type ToastTone = 'success' | 'error' | 'info'
export type ToastAction = { label: string; run: () => unknown }
export type ToastOptions = {
  tone?: ToastTone
  /** A button in the toast, for example { label: 'Undo', run: restore }. Toasts with an action stay until dismissed or the next page. */
  action?: ToastAction
  /** Stay until dismissed (or the next page). */
  persist?: boolean
  /** Auto-dismiss after this many ms. Never under 6000. */
  duration?: number
}
type Entry = { id: number; message: string; tone: ToastTone; action?: ToastAction; persist: boolean; duration: number; leaving: boolean }

/*
 * A tiny module-level toast store: call `toast('Saved')` from anywhere, render <Toaster /> once.
 * Toasts sit just above the phone bottom bar (and above a SaveBar or dock while one shows), where
 * the thumb is. Plain toasts stay at least 6s (WCAG 2.2.1 gives time to read); toasts with an action
 * stay until dismissed or the next navigation. Field errors still belong under the field.
 */
let entries: Entry[] = []
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => { for (const listener of listeners) listener() }
const MAX = 3
const MIN_MS = 6000

export function toast(message: string, { tone = 'success', action, persist = false, duration }: ToastOptions = {}): number {
  const id = nextId++
  const ms = Math.max(MIN_MS, duration ?? (tone === 'error' ? 8000 : MIN_MS))
  // Repeat of a showing message: replace it instead of stacking duplicates.
  entries = [...entries.filter(entry => !(entry.message === message && !entry.leaving)), { id, message, tone, action, persist: persist || !!action, duration: ms, leaving: false }].slice(-MAX)
  emit()
  return id
}

export function dismissToast(id: number) {
  if (!entries.some(entry => entry.id === id && !entry.leaving)) return
  entries = entries.map(entry => entry.id === id ? { ...entry, leaving: true } : entry)
  emit()
  // Exit is faster than enter; remove after it finishes.
  window.setTimeout(() => { entries = entries.filter(entry => entry.id !== id); emit() }, 180)
}

/** Clear every toast that waits for the person (action or persist). Called on navigation. */
export function clearStickyToasts() { for (const entry of entries) if (entry.persist) dismissToast(entry.id) }

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
const snapshot = () => entries

const icons = { success: CircleCheck, error: CircleAlert, info: Info }

function ToastItem({ entry }: { entry: Entry }) {
  const [hovered, setHovered] = useState(false)
  const remaining = useRef(entry.duration)
  useEffect(() => {
    if (entry.persist || hovered || entry.leaving) return
    // Pause while hovered, focused or the tab is hidden, so a toast is never missed.
    let started = Date.now(), timer = 0
    const arm = () => { started = Date.now(); timer = window.setTimeout(() => dismissToast(entry.id), remaining.current) }
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') { clearTimeout(timer); remaining.current -= Date.now() - started }
      else arm()
    }
    if (document.visibilityState !== 'hidden') arm()
    document.addEventListener('visibilitychange', onVisibility)
    return () => { clearTimeout(timer); remaining.current -= Date.now() - started; document.removeEventListener('visibilitychange', onVisibility) }
  }, [hovered, entry.leaving, entry.id, entry.persist])
  const Icon = icons[entry.tone]
  const isUndo = entry.action && /^undo$/i.test(entry.action.label)
  return <li className={`toast toast--${entry.tone}`} data-leaving={entry.leaving || undefined}
    onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)} onFocus={() => setHovered(true)} onBlur={() => setHovered(false)}>
    <Icon className="icon toast__icon" size={20} strokeWidth={1.9} aria-hidden="true" />
    <span className="toast__message">{entry.message}</span>
    {entry.action ? <button type="button" className="toast__action" onClick={() => { const action = entry.action; dismissToast(entry.id); void action?.run() }}>
      {isUndo ? <Undo2 className="icon" size={16} strokeWidth={2} aria-hidden="true" /> : null}{entry.action.label}
    </button> : null}
    <button type="button" className="toast__close" aria-label="Dismiss" onClick={() => dismissToast(entry.id)}>
      <X className="icon" size={18} strokeWidth={1.9} aria-hidden="true" />
    </button>
  </li>
}

function NavigationWatcher() {
  const { pathname } = useLocation()
  const first = useRef(true)
  useEffect(() => { if (first.current) { first.current = false; return } clearStickyToasts() }, [pathname])
  return null
}

/** Render once near the root. Polite live region: confirmations never interrupt screen readers. */
export function Toaster() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot)
  const routed = useInRouterContext()
  return <>
    {routed ? <NavigationWatcher /> : null}
    <ol className="toaster" aria-live="polite" aria-relevant="additions text" aria-label="Notifications">
      {list.map(entry => <ToastItem key={entry.id} entry={entry} />)}
    </ol>
  </>
}
