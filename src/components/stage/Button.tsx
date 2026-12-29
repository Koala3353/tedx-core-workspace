import { useEffect, useLayoutEffect, useRef, useState, type ButtonHTMLAttributes, type MouseEvent, type ReactNode, type Ref } from 'react'
import { announce } from './announce'
import { clamp, kick, later, prefersReducedMotion, spring, stop, type SpringComp } from './springs'
import { joinGroup, trackPress } from './oneSpinner'
import './stage.css'

export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger' | 'inverse'
type Phase = 'idle' | 'pending' | 'success'

export type ButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'onClick'> & {
  /** primary = the one red spotlight per view. danger = red text, no fill. Default: primary. */
  variant?: ButtonVariant
  size?: 'md' | 'sm'
  /** Full width. The morph keeps the width and only swaps the content. */
  block?: boolean
  /** Leading icon (20px lucide icon). Stays centred with the label as one group. */
  icon?: ReactNode
  /** Async work. Pending shows until the promise settles. Resolve `false` to skip the success state. */
  onClick?: (event: MouseEvent<HTMLButtonElement>) => unknown
  /** Externally controlled pending (a form submit, a hook's `busy`). */
  pending?: boolean
  /** Spoken while pending, and shown instead of the spinner under reduced motion. Default "Saving…". */
  pendingLabel?: ReactNode
  /** When set, a resolved click lands on a neutral surface with a green check and this label. */
  successLabel?: string
  /** How long the success state holds, in ms. Default 1100. */
  successHold?: number
  children: ReactNode
  ref?: Ref<HTMLButtonElement>
}

const variantClass: Record<ButtonVariant, string> = {
  primary: 'button--primary', secondary: 'button--secondary', quiet: 'button--quiet', danger: 'button--danger-quiet', inverse: 'button--inverse',
}

/**
 * The Stage button. Every async button uses it (PendingButton wraps it).
 * Pending: the label fades out and the button closes into a spinner (block buttons keep their width).
 * Success: both widths are measured first, the width springs between them, the check and words stay
 * centred with even padding, and the fill settles on a calm neutral. Announced politely.
 * Reduced motion: no width change; the label reads the pending text, then the check and success label.
 */
export function Button({ variant, size = 'md', block, icon, onClick, pending: controlled, pendingLabel, successLabel, successHold = 1100,
  className, children, type = 'button', disabled, ref: outerRef, ...rest }: ButtonProps) {
  const ref = useRef<HTMLButtonElement>(null)
  const setRef = (el: HTMLButtonElement | null) => {
    ref.current = el
    if (typeof outerRef === 'function') outerRef(el)
    else if (outerRef) outerRef.current = el
  }
  const txt = useRef<HTMLSpanElement>(null)
  const spin = useRef<HTMLSpanElement>(null)
  const done = useRef<HTMLSpanElement>(null)
  const doneInner = useRef<HTMLSpanElement>(null)
  const tick = useRef<SVGPathElement>(null)
  const nudge = useRef<HTMLSpanElement>(null)
  const [own, setOwn] = useState<Phase>('idle')
  const busy = useRef(false)
  const live = useRef(true)
  // `pending` can be shared with the buttons next to this one: only the pressed one shows it (oneSpinner.ts).
  const pressedAt = useRef(0)
  const [chosen, setChosen] = useState(false)
  const held = controlled === true
  useLayoutEffect(() => {
    if (!held) return
    const leave = joinGroup({ pressedAt: () => pressedAt.current, show: () => setChosen(true) })
    return () => { leave(); setChosen(false) }
  }, [held])
  const waiting = held && !chosen && own === 'idle'
  const phase: Phase = own === 'success' ? 'success' : (controlled === undefined ? own === 'pending' : controlled && !waiting) ? 'pending' : 'idle'
  const reduced = prefersReducedMotion()

  // Springs: W width, T label, P spinner, D done group, G done fill, K tick draw.
  const engine = useRef<{ comp: SpringComp; sizing: boolean; rot: number; prev: Phase } | null>(null)
  if (!engine.current) {
    const W = spring(0, 300, 26), T = spring(1, 400, 30), P = spring(0, 300, 28), D = spring(0, 260, 24), G = spring(0, 220, 30), K = spring(0, 140, 20)
    const state = { sizing: false, rot: 0, prev: 'idle' as Phase, comp: null as unknown as SpringComp }
    state.comp = {
      springs: [W, T, P, D, G, K],
      tick(dt) { state.rot += dt * 540 },
      render() {
        const b = ref.current, t = txt.current, s = spin.current, d = done.current, k = tick.current
        if (!b || !t || !s || !d || !k) return
        if (state.sizing) b.style.width = Math.max(48, W.x).toFixed(2) + 'px'
        const g = clamp(G.x, 0, 1)
        b.style.backgroundColor = g > .002 ? `color-mix(in srgb, var(--done-bg) ${(g * 100).toFixed(1)}%, var(--morph-from, transparent))` : ''
        b.style.boxShadow = g > .5 ? 'var(--e2)' : ''
        t.style.opacity = clamp(T.x, 0, 1).toFixed(3)
        t.style.transform = T.x > .999 ? '' : `translateY(${((1 - T.x) * 10).toFixed(2)}px)`
        t.style.filter = T.x < .98 ? `blur(${((1 - clamp(T.x, 0, 1)) * 2).toFixed(2)}px)` : ''
        s.style.opacity = clamp(P.x, 0, 1).toFixed(3)
        s.style.transform = `rotate(${(state.rot % 360).toFixed(1)}deg) scale(${(.6 + .4 * clamp(P.x, 0, 1.2)).toFixed(3)})`
        d.style.opacity = clamp(D.x, 0, 1).toFixed(3)
        d.style.transform = D.x > .999 ? '' : `translateY(${((1 - D.x) * 8).toFixed(2)}px)`
        d.style.filter = D.x < .98 ? `blur(${((1 - clamp(D.x, 0, 1)) * 2).toFixed(2)}px)` : ''
        k.style.strokeDashoffset = (22 * (1 - clamp(K.x, 0, 1))).toFixed(2)
      },
      onSettle() {
        if (state.prev === 'idle' && ref.current) { state.sizing = false; ref.current.style.width = ''; ref.current.style.backgroundColor = ''; ref.current.style.boxShadow = '' }
      },
    }
    engine.current = state
  }

  useEffect(() => {
    live.current = true
    const comp = engine.current?.comp
    return () => { live.current = false; if (comp) stop(comp) }
  }, [])

  // Drive the springs from the phase. Layout effect: measure before paint.
  useLayoutEffect(() => {
    const e = engine.current, b = ref.current
    if (!e || !b || e.prev === phase) return
    const [W, T, P, D, G, K] = e.comp.springs
    const reduce = prefersReducedMotion()
    const parentW = () => b.parentElement?.clientWidth ?? Infinity
    const padX = () => parseFloat(getComputedStyle(b).paddingLeft) || 22
    const natural = () => { const was = b.style.width; b.style.width = ''; const w = b.offsetWidth; b.style.width = was; return w }
    const from = e.prev
    e.prev = phase
    if (phase === 'pending') {
      b.style.setProperty('--morph-from', getComputedStyle(b).backgroundColor)
      W.x = W.t = b.offsetWidth; e.sizing = true
      if (!reduce) {
        if (!block) W.t = b.offsetHeight
        T.t = 0; P.t = 1; e.comp.keep = true
      }
      kick(e.comp)
    } else if (phase === 'success') {
      e.comp.keep = false
      if (from === 'idle') { b.style.setProperty('--morph-from', getComputedStyle(b).backgroundColor); W.x = W.t = b.offsetWidth; e.sizing = true }
      const doneW = block ? b.offsetWidth : Math.min(parentW(), Math.ceil((doneInner.current?.offsetWidth ?? 0) + 2 * padX()))
      P.t = 0; W.t = Math.max(doneW, 48); G.t = 1; T.t = 0
      if (reduce) { D.t = 1; K.t = 1 }
      else {
        window.setTimeout(() => { D.t = 1; kick(e.comp) }, 90)
        window.setTimeout(() => { K.t = 1; kick(e.comp) }, 200)
      }
      kick(e.comp)
      if (successLabel) announce(successLabel)
    } else {
      e.comp.keep = false
      const target = block ? b.offsetWidth : Math.min(parentW(), natural())
      P.t = 0; D.t = 0; G.t = 0; K.t = 0; W.t = target
      if (reduce) T.t = 1
      else window.setTimeout(() => { T.t = 1; kick(e.comp) }, 120)
      kick(e.comp)
    }
  }, [phase, block, successLabel])

  async function click(event: MouseEvent<HTMLButtonElement>) {
    if (phase !== 'idle' || waiting || busy.current) { event.preventDefault(); return }
    if (callerAriaDisabled === true || callerAriaDisabled === 'true') { event.preventDefault(); return }
    pressedAt.current = performance.now()
    if (!onClick) return
    const result = onClick(event)
    if (!(result instanceof Promise)) return
    busy.current = true
    const settled = trackPress(pressedAt.current)
    setOwn('pending')
    try {
      const value = await result
      if (!live.current) return
      if (successLabel && value !== false) {
        setOwn('success')
        await later(successHold)
      }
    } catch (error) {
      if (live.current && !prefersReducedMotion()) {
        nudge.current?.animate([{ transform: 'none' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 240, easing: 'cubic-bezier(0.23, 1, 0.32, 1)' })
      }
      throw error
    } finally {
      settled()
      busy.current = false
      if (live.current) setOwn('idle')
    }
  }

  const busyNow = phase !== 'idle' || waiting
  const showPendingText = phase === 'pending' && reduced
  // A className alone (old PendingButton API) is the full class list. With a variant, className adds to the base class.
  const resolved = variant ?? (className ? undefined : 'primary')
  const classTokens = className?.split(/\s+/) ?? []
  const base = !className ? ['button'] : variant && !classTokens.includes('button') ? ['button', ...classTokens] : classTokens
  const classes = [...base, resolved ? variantClass[resolved] : '', size === 'sm' ? 'button--sm' : '', block ? 'button--block' : '', 'st-morph'].filter(Boolean).join(' ')
  const callerAriaDisabled = rest['aria-disabled']

  return <button {...rest} ref={setRef} type={type} className={classes} disabled={disabled}
    aria-busy={phase === 'pending' || undefined} aria-disabled={busyNow || callerAriaDisabled || undefined} data-pending={phase === 'pending' || undefined} data-phase={phase}
    onClick={event => { void click(event) }}>
    <span className="st-morph__nudge" ref={nudge}>
      <span className="st-morph__txt" ref={txt}>
        {icon && !showPendingText ? <span className="st-morph__icon" aria-hidden="true">{icon}</span> : null}
        <span className="pending-label">{showPendingText ? (pendingLabel ?? 'Saving…') : children}</span>
      </span>
    </span>
    <span className="st-morph__spin" ref={spin} aria-hidden="true" />
    <span className="st-morph__done" ref={done} aria-hidden={phase !== 'success'}>
      <span className="st-morph__done-in" ref={doneInner}>
        <svg viewBox="0 0 24 24" aria-hidden="true"><path ref={tick} d="M5 12.5l4.5 4.5L19 7.5" pathLength={22} strokeDasharray="22" strokeDashoffset="22" /></svg>
        <b>{successLabel}</b>
      </span>
    </span>
    {phase === 'pending' && pendingLabel && !reduced ? <span className="visually-hidden">{pendingLabel}</span> : null}
  </button>
}
