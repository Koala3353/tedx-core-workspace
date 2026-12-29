import { useEffect, useRef, useState } from 'react'
import { DotRing } from '../../components/stage/DotRing'
import { EVENT_LABEL, daysUntilEvent } from './eventDate'
import './welcome.css'

/*
 * First-run welcome, about five seconds on plain black, once per person before setup. The whole logo
 * fades in, the portal's red dots gather into a ring, and the days left to the event count up inside it.
 * Then come the person's name, committee and role. It leaves by itself, or on Skip, Escape or Enter.
 * The entrances are in welcome.css; this file holds the count, the clock and the focus.
 */
const HOLD_MS = 5200, LEAVE_MS = 360, COUNT_FROM = 700, COUNT_MS = 1100

export { daysUntilEvent } from './eventDate'

const LOGO_SRC = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`

type Props = { name?: string | null; committee?: string | null; role?: string | null; onDone: () => void }

export function WelcomeCinematic({ name, committee, role, onDone }: Props) {
  const skipRef = useRef<HTMLButtonElement>(null)
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone })
  const days = daysUntilEvent()
  const [reduced] = useState(() => window.matchMedia('(prefers-reduced-motion: reduce)').matches)
  const [count, setCount] = useState(reduced ? days : 0)
  const [leaving, setLeaving] = useState(false)
  const [announcement, setAnnouncement] = useState('')

  const firstName = (name ?? '').trim().split(/\s+/)[0] ?? ''
  const place = [committee?.trim(), role?.trim()].filter(Boolean).join(', ')
  const title = firstName ? `Welcome to the team, ${firstName}.` : 'Welcome to the team.'
  const countLabel = `${days === 1 ? 'day' : 'days'} to ${EVENT_LABEL}`
  const spoken = [title, place ? place + '.' : '', days > 0 ? `${days} ${countLabel}.` : days === 0 ? 'It is event day.' : ''].filter(Boolean).join(' ')

  // Focus the only control, lock the page behind, and give focus back afterwards.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    skipRef.current?.focus({ preventScroll: true })
    const html = document.documentElement, overflow = html.style.overflow
    html.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); setLeaving(true) }
      else if (event.key === 'Tab') { event.preventDefault(); skipRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    const say = window.setTimeout(() => setAnnouncement(spoken), 450)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(say)
      html.style.overflow = overflow
      previous?.focus?.({ preventScroll: true })
    }
    // The announcement is fixed for one showing.
  }, [])

  useEffect(() => {
    if (reduced || days <= 0) return
    const began = performance.now()
    let frame = requestAnimationFrame(function tick(now) {
      const p = Math.min(1, Math.max(0, (now - began - COUNT_FROM) / COUNT_MS))
      setCount(Math.round((1 - Math.pow(1 - p, 3)) * days))
      if (p < 1) frame = requestAnimationFrame(tick)
    })
    return () => cancelAnimationFrame(frame)
  }, [days, reduced])

  // Someone who switches away in the middle still gets to read it when they come back.
  useEffect(() => {
    if (leaving) { const timer = window.setTimeout(() => doneRef.current(), LEAVE_MS); return () => window.clearTimeout(timer) }
    let timer = 0
    const wait = () => {
      window.clearTimeout(timer)
      if (document.visibilityState === 'visible') timer = window.setTimeout(() => setLeaving(true), HOLD_MS)
    }
    wait()
    document.addEventListener('visibilitychange', wait)
    return () => { window.clearTimeout(timer); document.removeEventListener('visibilitychange', wait) }
  }, [leaving])

  return <div className="wc" data-leaving={leaving || undefined} role="dialog" aria-modal="true" aria-label="Welcome to TEDxAteneodeManilaU">
    <div className="wc-content" aria-hidden="true">
      <img className="wc-logo" src={LOGO_SRC} width={2087} height={322} alt="" draggable={false} />
      <div className="wc-ring">
        <DotRing mood="calm" dots={150} wide />
        {days >= 0 ? <p className="wc-count">{days > 0 ? <><strong>{count}</strong><span>{countLabel}</span></> : <span>It is event day</span>}</p> : null}
      </div>
      <p className="wc-title">{title}</p>
      {place ? <p className="wc-place">{place}</p> : null}
    </div>
    <button ref={skipRef} type="button" className="wc-skip" onClick={() => setLeaving(true)}>Skip</button>
    <p className="visually-hidden" aria-live="polite">{announcement}</p>
  </div>
}
