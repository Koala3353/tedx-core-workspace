import { useEffect, useRef } from 'react'
import type { LucideIcon } from 'lucide-react'
import { onDisc } from './finishStage'
import { strokePoints, swarm, type Swarm } from './swarm'

/** 'ring' turns like the page loader, 'done' is TEDx's red circle with a white check, and any icon becomes dots. */
export type DotPicture = 'ring' | 'done' | LucideIcon
/** How the finished picture lives: it swings from its top like a bell, floats, breathes, or holds still. */
export type DotMotion = 'swing' | 'float' | 'breathe' | 'none'
type Plan = { points: [number, number][]; kind: 'ring' | 'done' | 'icon'; since: number; motion: DotMotion }

const TAU = Math.PI * 2
/** The canvas is larger than the picture, so dots can fly past its edges. */
const ROOM = 1.7
/** Dots that circle a picture instead of being part of it. */
const LOOSE = 22

/**
 * Red dots that form a picture. Change `picture` and the same dots swirl into the next one. Change `nudge`
 * to send a ripple through it when something went well. Its size comes from CSS (width of .dot-shape).
 */
export function DotShape({ picture, motion = 'breathe', nudge = 0, dots: count = 340, enter = 'gather', rest, className }: {
  picture: DotPicture; motion?: DotMotion; nudge?: number; dots?: number
  /** 'gather' comes in from all around, 'rise' comes up from below. */
  enter?: 'gather' | 'rise'
  /** Seconds after which it stops moving, for pictures that just sit on a page. */
  rest?: number
  className?: string
}) {
  const box = useRef<HTMLSpanElement>(null), canvas = useRef<HTMLCanvasElement>(null), icon = useRef<SVGSVGElement>(null)
  const plan = useRef<Plan>({ points: [], kind: 'ring', since: 0, motion })
  const wave = useRef(-9), engine = useRef<Swarm | null>(null), clock = useRef(0)

  // The picture first, so the dots already know where to go when they appear.
  useEffect(() => {
    const side = box.current?.clientWidth || 112, kind = picture === 'ring' || picture === 'done' ? picture : 'icon'
    plan.current = { kind, motion, since: clock.current, points: kind === 'icon' && icon.current ? strokePoints(icon.current, 24 * Math.max(2.9, side / 38) / side) : [] }
    engine.current?.wake()
  }, [picture, motion])

  useEffect(() => { if (nudge) { wave.current = clock.current; engine.current?.wake() } }, [nudge])

  useEffect(() => {
    if (!box.current || !canvas.current) return
    const side = box.current.clientWidth || 112, size = side * ROOM, mid = size / 2, R = side * .4, gap = R * Math.sqrt(Math.PI / count)
    const scale = Math.max(.75, Math.min(1.5, side / 120))
    const running = swarm(canvas.current, {
      width: size, height: size, count, rest,
      born: (d, i) => {
        const a = i / count * TAU + d.seed, far = mid * (.7 + d.seed * .3)
        d.x = enter === 'rise' ? mid + (d.seed - .5) * side * 1.3 : mid + Math.cos(a) * far
        d.y = enter === 'rise' ? size + d.seed * side * .4 : mid + Math.sin(a) * far
      },
      aim: (d, i, t) => {
        clock.current = t
        const { kind, points, since, motion: move } = plan.current, age = t - since
        // Dots set off one after another round the picture, and lean into a turn on the way.
        const wait = i / count * .22 + d.seed * .08
        if (age < wait && since) return
        const leaning = since && age < wait + .3 ? 1 : 0
        let x = 0, y = 0, tone = 1, r = 1
        if (kind === 'ring') {
          const a = i / count * TAU, turn = a + t * 1.5, far = R * (i % 6 ? .94 + d.seed * .13 : 1.1 + d.seed * .24), lead = (((a - t * 2.6) / TAU) % 1 + 1) % 1
          x = Math.cos(turn) * far; y = Math.sin(turn) * far; tone = .28 + .72 * lead * lead; r = (.9 + d.seed * 1.1) * scale * (.75 + .6 * lead)
        } else if (kind === 'done') {
          const [ux, uy] = onDisc(i, count), far = Math.hypot(ux, uy)
          x = ux * R; y = uy * R; r = gap * (far > .66 ? 1.05 - (far - .66) * 2.1 : 1.05)
        } else if (points.length) {
          // More dots than places: the rest circle the picture, faint and slow.
          const loose = i >= count - LOOSE
          const [px, py] = points[Math.floor(i / (count - LOOSE) * points.length) % points.length]
          x = (px - 12) / 24 * side * .84; y = (py - 12) / 24 * side * .84; r = (.95 + d.seed * .5) * scale
          if (loose) { const a = i * 2.4 + t * (.25 + d.seed * .3); x = Math.cos(a) * side * (.55 + d.seed * .12); y = Math.sin(a) * side * (.55 + d.seed * .12); tone = .5; r = .9 * scale }
          else if (move === 'swing') {
            const top = -side * .36, a = Math.sin(t * 5.2) * .17 * Math.max(0, Math.sin(t * .9)) , c = Math.cos(a), s = Math.sin(a), yy = y - top
            const xx = x; x = xx * c - yy * s; y = top + xx * s + yy * c
          } else if (move === 'float') y += Math.sin(t * 1.5) * side * .03
          else if (move === 'breathe') { const k = 1 + Math.sin(t * 1.7) * .025; x *= k; y *= k }
        }
        // A ripple from the middle outwards.
        const ripple = (t - wave.current) * side * 1.5, distance = Math.hypot(x, y)
        if (t - wave.current < 1.1) { const push = Math.exp(-(((distance - ripple) / (side * .1)) ** 2)) * .22; x *= 1 + push; y *= 1 + push; r *= 1 + push * 3 }
        d.gx = mid + x; d.gy = mid + y; d.gs = r; d.ga = tone
        // The circle is all red. Every seventh dot is white in the other pictures.
        d.light = kind !== 'done' && i % 7 === 0
        d.pull = kind === 'ring' ? 130 : 150; d.drag = kind === 'done' ? 22 : 17
        if (leaning) { const dx = d.x - mid, dy = d.y - mid; d.vx += -dy * .55; d.vy += dx * .55 }
      },
    })
    engine.current = running
    return () => { running.stop(); engine.current = null }
  }, [count, enter, rest])

  const Icon = typeof picture === 'string' ? null : picture
  return <span ref={box} className={'dot-shape' + (className ? ' ' + className : '')} data-done={picture === 'done' || undefined} aria-hidden="true">
    <canvas ref={canvas} />
    {Icon ? <Icon ref={icon} className="dot-shape__plan" size={24} /> : null}
    <svg className="dot-shape__check" viewBox="0 0 24 24"><path d="M6.5 12.5 10.3 16.2 17.5 8.6" /></svg>
  </span>
}
