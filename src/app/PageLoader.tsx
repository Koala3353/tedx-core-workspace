import { useEffect, useRef, useState } from 'react'
import { useDelayedFlag } from '../lib/useDelayedFlag'
import './page-loader.css'

/** Pages that open faster than this never show it. */
const WAIT = 180
/** Once it shows, it stays long enough to be seen, so it never flickers. */
const STAY = 360
const DOTS = 84

/**
 * The next page is taking a moment: TEDx-red dots gather into a turning ring in the middle of the screen,
 * the same dots that finish a slide. The current page stays usable underneath, so a tap elsewhere still works.
 */
export function PageLoader({ active }: { active: boolean }) {
  const late = useDelayedFlag(active, WAIT)
  const [held, setHeld] = useState(false)
  useEffect(() => {
    if (late) { setHeld(true); return }
    const timer = window.setTimeout(() => setHeld(false), STAY)
    return () => clearTimeout(timer)
  }, [late])
  return <>
    <span className="visually-hidden" role="status">{late ? 'Opening the page' : ''}</span>
    {late || held ? <div className="page-loader" data-leaving={late ? undefined : ''} aria-hidden="true"><Ring /></div> : null}
  </>
}

function Ring() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const side = canvas.clientWidth, ratio = Math.min(window.devicePixelRatio || 1, 2), mid = side / 2, radius = side * .29
    canvas.width = canvas.height = Math.round(side * ratio)
    ctx.scale(ratio, ratio)
    const style = getComputedStyle(canvas), red = style.getPropertyValue('--accent').trim() || '#EB0028', ink = style.getPropertyValue('--ink').trim() || '#fff'
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const dots = Array.from({ length: DOTS }, (_, i) => ({
      angle: i / DOTS * Math.PI * 2, far: radius * (i % 6 ? .94 + Math.random() * .14 : 1.14 + Math.random() * .3),
      size: .9 + Math.random() * 1.2, start: .5 + Math.random() * 1.1, sway: Math.random() * 6.3, colour: i % 7 ? red : ink,
    }))
    const began = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = still ? 1 : (now - began) / 1000, gather = 1 - Math.pow(1 - Math.min(1, t / .5), 3)
      ctx.clearRect(0, 0, side, side)
      for (const d of dots) {
        // A bright arc runs round the ring, so it reads as moving even at a glance.
        const turn = still ? 0 : t * 1.5, lead = still ? 1 : (((d.angle - t * 2.6) / (Math.PI * 2)) % 1 + 1) % 1
        const r = d.far * (1 + (d.start) * (1 - gather)) + (still ? 0 : Math.sin(t * 3 + d.sway) * 1.6)
        ctx.globalAlpha = gather * (.28 + .72 * lead * lead)
        ctx.fillStyle = d.colour
        ctx.beginPath()
        ctx.arc(mid + Math.cos(d.angle + turn) * r, mid + Math.sin(d.angle + turn) * r, d.size * (.75 + .6 * lead), 0, Math.PI * 2)
        ctx.fill()
      }
      if (!still) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <canvas ref={ref} />
}
