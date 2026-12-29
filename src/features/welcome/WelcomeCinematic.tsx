import { useEffect, useRef, useState } from 'react'
import { onDisc } from '../../components/stage/finishStage'
import { still, swarm } from '../../components/stage/swarm'
import { EVENT_LABEL, daysUntilEvent } from './eventDate'
import './welcome.css'

/*
 * First-run welcome, about six seconds on plain black, once per person before setup. Red dots drift across
 * the screen, spiral into TEDx's red circle, and the circle opens into a ring with the days left to the event
 * inside it. Then come the person's name, committee and role. On the way out the ring bursts past the edges.
 * It leaves by itself, or on Skip, Escape or Enter. The dots never cross the logo.
 * The entrances are in welcome.css; this file holds the count, the clock and the focus.
 */
const HOLD_MS = 6700, LEAVE_MS = 720, COUNT_FROM = 2650, COUNT_MS = 1000
/** Seconds at which the drifting dots spiral in, and at which the circle opens. */
const SPIRAL = .7, OPEN = 2.5, DOTS = 420, TAU = Math.PI * 2

export { daysUntilEvent } from './eventDate'

const LOGO_SRC = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`

type Props = { name?: string | null; committee?: string | null; role?: string | null; onDone: () => void }

export function WelcomeCinematic({ name, committee, role, onDone }: Props) {
  const skipRef = useRef<HTMLButtonElement>(null)
  const field = useRef<HTMLCanvasElement>(null), ringBox = useRef<HTMLDivElement>(null), logo = useRef<HTMLImageElement>(null)
  const out = useRef(false)
  const doneRef = useRef(onDone)
  useEffect(() => { doneRef.current = onDone })
  const days = daysUntilEvent()
  const [reduced] = useState(still)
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

  // The dots. Everything is measured once: the screen does not change shape in six seconds, and a turn of the phone only shifts it.
  useEffect(() => {
    const canvas = field.current, box = ringBox.current?.getBoundingClientRect(), mark = logo.current?.getBoundingClientRect()
    if (!canvas || !box) return
    const w = window.innerWidth, h = window.innerHeight, cx = box.left + box.width / 2, cy = box.top + box.height / 2
    const R = box.width * .43, disc = R * .56, gap = disc * Math.sqrt(Math.PI / DOTS)
    const homes = Array.from({ length: DOTS }, () => [Math.random() * w, Math.random() * h, (Math.random() - .5) * 26, -8 - Math.random() * 26])
    let left = 0
    const running = swarm(canvas, {
      width: w, height: h, count: DOTS,
      born: (d, i) => { [d.x, d.y] = homes[i] },
      aim: (d, i, t, dt) => {
        const a = i / DOTS * TAU, late = d.seed * .35
        if (out.current) {
          if (!left) left = t
          const angle = Math.atan2(d.y - cy, d.x - cx), far = Math.max(w, h)
          d.gx = cx + Math.cos(angle + .5) * far; d.gy = cy + Math.sin(angle + .5) * far; d.pull = 16 + d.seed * 14; d.drag = 2; d.ga = t - left > .3 ? 0 : 1; d.gs = 1 + d.seed * 2
        } else if (t < SPIRAL + late) {
          const [x, y, vx, vy] = homes[i]
          d.gx = x + vx * t; d.gy = y + vy * t; d.pull = 40; d.drag = 12; d.gs = .6 + d.seed * 1.3; d.ga = .25 + d.seed * .5
        } else if (t < OPEN + d.seed * .12) {
          const [ux, uy] = onDisc(i, DOTS), edge = Math.hypot(ux, uy), dx = d.x - cx, dy = d.y - cy, distance = Math.hypot(dx, dy)
          d.gx = cx + ux * disc; d.gy = cy + uy * disc; d.pull = 78; d.drag = 13; d.ga = 1
          d.gs = distance > disc * 1.25 ? 1.2 + d.seed : gap * (edge > .66 ? 1.05 - (edge - .66) * 2.1 : 1.05)
          if (distance < disc * 1.25) d.light = false
          // The further out, the more it circles on the way in.
          const lean = Math.min(1, distance / R) * 9 * dt
          d.vx += -dy * lean; d.vy += dx * lean
        } else {
          d.light = i % 7 === 0
          const turn = a + (t - OPEN) * .2, far = R * (i % 6 ? .95 + d.seed * .1 : 1.08 + d.seed * .16) + Math.sin(t * 1.3 + d.seed * TAU) * 2
          d.gx = cx + Math.cos(turn) * far; d.gy = cy + Math.sin(turn) * far; d.pull = 105; d.drag = 12.5; d.gs = .8 + d.seed * 1.3; d.ga = .95
        }
      },
      veil: mark ? (x, y) => {
        const off = Math.max(mark.left - 14 - x, x - mark.right - 14, mark.top - 14 - y, y - mark.bottom - 14)
        return Math.max(0, Math.min(1, off / 18))
      } : undefined,
    })
    return () => running.stop()
  }, [])
  useEffect(() => { out.current = leaving }, [leaving])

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
    <canvas ref={field} className="wc-field" aria-hidden="true" />
    <div className="wc-content" aria-hidden="true">
      <img ref={logo} className="wc-logo" src={LOGO_SRC} width={2087} height={322} alt="" draggable={false} />
      <div className="wc-ring" ref={ringBox}>
        {days >= 0 ? <p className="wc-count">{days > 0 ? <><strong>{count}</strong><span>{countLabel}</span></> : <span>It is event day</span>}</p> : null}
      </div>
      <p className="wc-title">{title}</p>
      {place ? <p className="wc-place">{place}</p> : null}
    </div>
    <button ref={skipRef} type="button" className="wc-skip" onClick={() => setLeaving(true)}>Skip</button>
    <p className="visually-hidden" aria-live="polite">{announcement}</p>
  </div>
}
