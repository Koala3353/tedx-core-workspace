import { useEffect, useRef, useState } from 'react'
import { DotRing } from '../DotRing'

/*
 * Loading, one family of red and white dots:
 *  1. A page: PageLoader, the large ring in the middle of the free space.
 *  2. A list or section: <SectionLoader>, the same ring in the space the rows will fill,
 *     or a short wave of dots when only a row or two are coming. It only appears
 *     after 300ms, so fast loads never flash it.
 *  3. A button, a field or a line of text: the small `dot-ring` (motion.css).
 *  4. Background refresh: <RefreshChip> in a corner while newer data loads. Nothing blocks.
 */

/** Faster than this, and nothing is drawn, so quick loads never flash a loader. */
const WAIT = 300

export type SectionLoaderProps = {
  /** Roughly how many rows are coming. Three or more get the large ring and hold their space open. */
  rows?: number
  /** What is loading, shown under the ring and read aloud: "Loading your requests". */
  label?: string
  /** Wait this long before drawing anything. */
  delay?: number
  className?: string
}

/** A list or a section that is still loading: the page loader's ring, in the middle of the space the rows will fill. */
export function SectionLoader({ rows = 3, label = 'Loading', delay = WAIT, className }: SectionLoaderProps) {
  const [visible, setVisible] = useState(delay <= 0)
  useEffect(() => {
    if (visible) return
    const timer = window.setTimeout(() => setVisible(true), delay)
    return () => clearTimeout(timer)
  }, [visible, delay])
  const large = rows > 2
  return <div className={`st-load${large ? ' st-load--large' : ''}${className ? ' ' + className : ''}`} style={{ minHeight: Math.min(320, rows * 64) }} role="status" aria-live="polite" aria-busy="true">
    {visible ? <>{large ? <DotRing dots={72} /> : <span className="dot-wave" aria-hidden="true"><i /><i /><i /><i /><i /></span>}<p>{label}</p></> : <span className="visually-hidden">{label}</span>}
  </div>
}

export type RefreshState = 'idle' | 'updating' | 'done'

/**
 * Background refresh: "Updating" with the small ring, then "Up to date" with a check that fades out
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
