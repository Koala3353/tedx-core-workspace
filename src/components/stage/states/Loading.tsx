import { Fragment, useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

/*
 * Loading, three ways (prototype section "Loading, three ways").
 *  1. Page loading: <Skeleton> shaped like the real rows, a soft spotlight passing over it. It
 *     only appears when loading takes longer than 300ms, so fast loads never flash a placeholder.
 *     useLoadingPhase() also keeps it up for at least 500ms once shown, so it never flickers.
 *  2. Long actions: <ProcessingMotif> with the red X drawing itself, then turning into a check.
 *  3. Background refresh: <RefreshChip> in a corner while newer data loads. Nothing blocks.
 */

export const SKELETON_DELAY = 300
export const SKELETON_MIN = 500

export type LoadingPhase = 'wait' | 'skeleton' | 'ready'

/**
 * For a page that swaps a skeleton for content: 'wait' (first 300ms, render nothing new),
 * 'skeleton' (show <Skeleton delay={0}>), then 'ready'. Once shown, the skeleton stays 500ms.
 */
export function useLoadingPhase(loading: boolean, { delay = SKELETON_DELAY, min = SKELETON_MIN } = {}): LoadingPhase {
  const [shownAt, setShownAt] = useState<number | null>(null)
  const [holding, setHolding] = useState(false)
  useEffect(() => {
    if (!loading) return
    const timer = window.setTimeout(() => setShownAt(performance.now()), delay)
    return () => clearTimeout(timer)
  }, [loading, delay])
  useEffect(() => {
    if (loading || shownAt === null) return
    const left = min - (performance.now() - shownAt)
    if (left <= 0) { setShownAt(null); return }
    setHolding(true)
    const timer = window.setTimeout(() => { setHolding(false); setShownAt(null) }, left)
    return () => clearTimeout(timer)
  }, [loading, shownAt, min])
  if (loading) return shownAt === null ? 'wait' : 'skeleton'
  return holding ? 'skeleton' : 'ready'
}

export type SkeletonProps = {
  /** How many placeholder rows. */
  rows?: number
  /** 'rows': avatar + two lines (Today, lists of people or work). 'lines': two lines, no avatar. */
  variant?: 'rows' | 'lines'
  /** Spoken to screen readers, e.g. "Loading Today". */
  label?: string
  /** Wait this long before drawing anything. 0 when the caller already waited (useLoadingPhase). */
  delay?: number
  className?: string
}

const WIDTHS = [.62, .78, .55, .7, .66, .5]
const ROW_H = 64

/** Placeholder rows with a spotlight sweep. Draws nothing for the first 300ms. */
export function Skeleton({ rows = 3, variant = 'rows', label = 'Loading', delay = SKELETON_DELAY, className }: SkeletonProps) {
  const [visible, setVisible] = useState(delay <= 0)
  const [width, setWidth] = useState(0)
  const host = useRef<HTMLDivElement>(null)
  const clip = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  useEffect(() => {
    if (visible) return
    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(timer)
  }, [visible, delay])
  useLayoutEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () => setWidth(Math.max(200, Math.round(node.clientWidth)))
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const W = width || 320, H = rows * ROW_H
  const textX = variant === 'rows' ? 50 : 4
  const shapes = Array.from({ length: rows }, (_, i) => {
    const y = i * ROW_H, w = Math.round((W - textX - 24) * WIDTHS[i % WIDTHS.length])
    // clipPath only accepts shapes (no <g>), so each row is a flat list.
    return <Fragment key={i}>
      {variant === 'rows' ? <circle cx="18" cy={y + 32} r="16" /> : null}
      <rect x={textX} y={y + 20} width={w} height="11" rx="5.5" />
      <rect x={textX} y={y + 38} width={Math.round(w * .6)} height="8" rx="4" />
    </Fragment>
  })
  return <div ref={host} className={`st-skel${className ? ' ' + className : ''}`} role="status" aria-live="polite" aria-busy="true">
    <span className="visually-hidden">{label}</span>
    {visible ? <svg viewBox={`0 0 ${W} ${H}`} style={{ ['--bw' as string]: `${W + 160}px` }} aria-hidden="true" focusable="false">
      <defs>
        <clipPath id={`${clip}k`}>{shapes}</clipPath>
        <radialGradient id={`${clip}b`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#fff" stopOpacity=".16" /><stop offset="1" stopColor="#fff" stopOpacity="0" /></radialGradient>
      </defs>
      <g clipPath={`url(#${clip}k)`}>
        <rect className="st-skel__base" width={W} height={H} />
        <ellipse className="st-skel__beam" cx="0" cy={H / 2} rx="90" ry={H} fill={`url(#${clip}b)`} />
      </g>
    </svg> : <span className="st-skel__wait" style={{ height: 1 }} />}
  </div>
}

export type ProcessingProps = {
  /** What the job is: "Importing 42 people". */
  title: string
  /** What is happening right now: "Checking 42 school emails…". Changes animate in. */
  step: string
  /** 0 to 1. Fills the bar. */
  progress?: number
  /** 'running' draws the X; 'done' turns it into a check and the bar green. */
  state?: 'running' | 'done'
  /** Line under the bar. Defaults to the leave-this-page note while running. */
  note?: string
  className?: string
}

/** A long job: the red X draws itself while it runs, then becomes a check. Step text says what is happening. */
export function ProcessingMotif({ title, step, progress = 0, state = 'running', note, className }: ProcessingProps) {
  const done = state === 'done'
  return <div className={`st-proc${className ? ' ' + className : ''}`} data-state={state} role="group" aria-label={title}>
    <div className="st-proc__motif" aria-hidden="true">
      {done
        ? <svg className="st-proc__check" viewBox="0 0 24 24"><path pathLength={1} d="M5 12.5 L9.5 17 L19 7.5" /></svg>
        : <svg className="st-proc__x" viewBox="0 0 24 24"><path pathLength={1} d="M6 6 L18 18" /><path pathLength={1} d="M18 6 L6 18" /></svg>}
    </div>
    <div className="st-proc__text">
      <p className="st-proc__title">{title}</p>
      <p className="st-proc__step" aria-live="polite"><span key={step}>{step}</span></p>
    </div>
    <div className="st-proc__bar" role="progressbar" aria-label={title} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round((done ? 1 : progress) * 100)}>
      <i style={{ transform: `scaleX(${done ? 1 : Math.max(0, Math.min(1, progress))})` }} />
    </div>
    <p className="st-proc__note">{note ?? (done ? 'Done.' : "You can leave this page. We'll tell you when it's done.")}</p>
  </div>
}

export type RefreshState = 'idle' | 'updating' | 'done'

/**
 * Background refresh: "Updating" with a small arc, then "Up to date" with a check that fades out
 * after a moment. Pass `updating` from your refresh flag; the done beat is handled here.
 */
export function RefreshChip({ updating, className }: { updating: boolean; className?: string }) {
  const [state, setState] = useState<RefreshState>(updating ? 'updating' : 'idle')
  const was = useRef(updating)
  useEffect(() => {
    if (updating) { was.current = true; setState('updating'); return }
    if (!was.current) return
    was.current = false
    setState('done')
    const timer = window.setTimeout(() => setState('idle'), 1600)
    return () => clearTimeout(timer)
  }, [updating])
  return <span className={`st-refresh${className ? ' ' + className : ''}`} data-state={state} role="status" aria-live="polite">
    {state === 'updating' ? <><span className="st-refresh__arc" aria-hidden="true" /><span>Updating</span></>
      : state === 'done' ? <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg><span>Up to date</span></>
      : null}
  </span>
}
