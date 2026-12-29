import { useEffect, useRef, useState } from 'react'

/*
 * Loading, one family of red and white dots:
 *  1. A page: PageLoader, the large ring in the middle of the free space.
 *  2. A list or section: <Skeleton>, rows in the shape of the real ones. It only appears after 300ms,
 *     so fast loads never flash a placeholder. useLoadingPhase() also keeps it up for at least 500ms.
 *  3. A button, a field or a line of text: the small `dot-ring` (motion.css).
 *  4. Background refresh: <RefreshChip> in a corner while newer data loads. Nothing blocks.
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

const WIDTHS = [62, 78, 55, 70, 66, 50]

/** Placeholder rows in the shape of the list that is coming, with light passing down them. Draws nothing for the first 300ms. */
export function Skeleton({ rows = 3, variant = 'rows', label = 'Loading', delay = SKELETON_DELAY, className }: SkeletonProps) {
  const [visible, setVisible] = useState(delay <= 0)
  useEffect(() => {
    if (visible) return
    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(timer)
  }, [visible, delay])
  return <div className={`st-skel${rows > 1 ? ' st-skel--list' : ''}${className ? ' ' + className : ''}`} data-visible={visible || undefined} role="status" aria-live="polite" aria-busy="true">
    <span className="visually-hidden">{label}</span>
    {visible ? Array.from({ length: rows }, (_, i) => <div key={i} className="st-skel__row" style={{ ['--i' as string]: i }} aria-hidden="true">
      {variant === 'rows' ? <i className="st-skel__face" /> : null}
      <span><i style={{ width: `${WIDTHS[i % WIDTHS.length]}%` }} /><i style={{ width: `${WIDTHS[i % WIDTHS.length] * .6}%` }} /></span>
    </div>) : null}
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
    {state === 'updating' ? <><span className="dot-ring" aria-hidden="true" /><span>Updating</span></>
      : state === 'done' ? <><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M20 6 9 17l-5-5" /></svg><span>Up to date</span></>
      : null}
  </span>
}
