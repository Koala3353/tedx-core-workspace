import { useEffect, useRef, useState, type ButtonHTMLAttributes, type PointerEvent } from 'react'
import { ArrowRight } from 'lucide-react'
import { announce } from './announce'
import { CHECK_PATH, checkParticles } from './checkParticles'
import { clamp, kick, later, prefersReducedMotion, spring, stop, type SpringComp } from './springs'
import './slide-confirm.css'

type Phase = 'idle' | 'armed' | 'pending' | 'success'

export type SlideConfirmProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick' | 'children' | 'type'> & {
  /** What sliding does, as the end of "Slide to ...": "mark done", "approve". */
  action: string
  /** Runs once the knob reaches the end. Resolve `false` (or throw) when it didn't save: the knob slides back. */
  onConfirm: () => Promise<boolean> | boolean
  /** Runs after the check has formed and been seen. Move on, close the sheet or reload here, not in onConfirm. */
  onDone?: () => void
  /** Shown beside the check. */
  doneLabel?: string
}

/** Slid at least this far on release counts as meant. */
const ENOUGH = .82
/** The knob's width and the gap around it, as in slide-confirm.css. */
const KNOB = 56, INSET = 4
const ARMED_MS = 4000
/** The dots need a moment to be seen, even when the server answers at once. */
const LEAST_DRIFT_MS = 380
const HOLD_MS = 620

/**
 * Slide to confirm, for the few moments that are final: finishing a task, approving, accepting.
 * Everything else stays a Button. The slide is the confirmation, so don't put a "sure?" sheet before it.
 *
 * Dragging is never the only way. A tap, Enter or a screen reader's click asks for a second one
 * ("Tap again to mark done"), and that confirms too.
 */
export function SlideConfirm({ action, onConfirm, onDone, doneLabel = 'Done', className, disabled, ...rest }: SlideConfirmProps) {
  const [phase, setPhase] = useState<Phase>('idle')
  const root = useRef<HTMLButtonElement>(null), check = useRef<SVGSVGElement>(null)
  const live = useRef<Phase>('idle')
  const drag = useRef<{ id: number; startX: number; from: number; moved: boolean } | null>(null)
  const swallowClick = useRef(false)
  const armTimer = useRef(0)
  const motion = useRef<{ s: ReturnType<typeof spring>; comp: SpringComp } | null>(null)
  if (!motion.current) {
    const s = spring(0, 420, 34)
    motion.current = { s, comp: { springs: [s], render: () => root.current?.style.setProperty('--slide', String(clamp(s.x, 0, 1))) } }
  }
  const { s, comp } = motion.current

  const go = (next: Phase) => { live.current = next; setPhase(next) }
  const slideTo = (value: number) => { s.t = value; kick(comp) }
  const travel = () => Math.max(1, (root.current?.clientWidth ?? 0) - KNOB - INSET * 2)

  useEffect(() => () => { stop(comp); window.clearTimeout(armTimer.current) }, [comp])

  async function confirm() {
    if (live.current === 'pending' || live.current === 'success') return
    window.clearTimeout(armTimer.current)
    drag.current = null
    const reduced = prefersReducedMotion()
    slideTo(1)
    go('pending')
    if (!reduced) { try { navigator.vibrate?.(12) } catch { /* Not every phone has it. */ } }
    const dots = !reduced && root.current && check.current ? checkParticles(root.current, check.current) : null
    const seen = dots ? later(LEAST_DRIFT_MS) : null
    const back = () => { dots?.scatter(); go('idle'); slideTo(0) }
    try { if (await onConfirm() === false) { back(); return } } catch (error) { back(); throw error }
    await seen
    await dots?.gather()
    go('success')
    announce(doneLabel)
    await later(HOLD_MS)
    onDone?.()
  }

  function press() {
    if (swallowClick.current) { swallowClick.current = false; return }
    if (disabled || live.current === 'pending' || live.current === 'success') return
    if (live.current === 'armed') { void confirm(); return }
    go('armed')
    announce(`Press again to ${action}.`)
    s.v = 3.2; slideTo(0)
    window.clearTimeout(armTimer.current)
    armTimer.current = window.setTimeout(() => { if (live.current === 'armed') go('idle') }, ARMED_MS)
  }

  function down(event: PointerEvent<HTMLButtonElement>) {
    swallowClick.current = false
    if (disabled || event.button !== 0 || live.current === 'pending' || live.current === 'success') return
    drag.current = { id: event.pointerId, startX: event.clientX, from: s.x, moved: false }
  }
  function moveKnob(event: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    const dx = event.clientX - d.startX
    if (!d.moved) {
      if (Math.abs(dx) < 6) return
      d.moved = true
      event.currentTarget.setPointerCapture(event.pointerId)
      if (live.current === 'armed') go('idle')
    }
    s.x = s.t = clamp(d.from + dx / travel(), 0, 1); s.v = 0
    kick(comp)
  }
  function up(event: PointerEvent<HTMLButtonElement>) {
    const d = drag.current
    if (!d || d.id !== event.pointerId) return
    drag.current = null
    if (!d.moved) return
    // The browser sends a click after a drag, and that one is not a tap.
    swallowClick.current = true
    window.setTimeout(() => { swallowClick.current = false }, 60)
    if (s.x >= ENOUGH) void confirm(); else slideTo(0)
  }
  function cancel() { if (!drag.current) return; drag.current = null; slideTo(0) }

  const busy = phase === 'pending' || phase === 'success'
  const Label = action.charAt(0).toUpperCase() + action.slice(1)
  return <button {...rest} ref={root} type="button" className={'st-slide' + (className ? ' ' + className : '')} data-phase={phase} disabled={disabled}
    aria-label={rest['aria-label'] ?? (phase === 'armed' ? `Press again to ${action}` : phase === 'pending' ? 'Saving' : phase === 'success' ? doneLabel : Label)} aria-disabled={busy || undefined} aria-busy={phase === 'pending' || undefined}
    onClick={press} onPointerDown={down} onPointerMove={moveKnob} onPointerUp={up} onPointerCancel={cancel}>
    <span className="st-slide__fill" aria-hidden="true" />
    <span className="st-slide__label" aria-hidden="true">{phase === 'armed' ? `Tap again to ${action}` : `Slide to ${action}`}</span>
    <span className="st-slide__knob" aria-hidden="true"><ArrowRight size={20} strokeWidth={2} /></span>
    <span className="st-slide__saving" aria-hidden="true">Saving…</span>
    <span className="st-slide__done" aria-hidden="true">
      <svg ref={check} viewBox="0 0 24 24"><path d={CHECK_PATH} /></svg>
      <span>{doneLabel}</span>
    </span>
  </button>
}
