/*
 * The particle engine behind DotShape and the welcome. Every dot is pulled towards a goal by a spring, so
 * changing the goals is enough to make the same dots fly from one picture to the next.
 */
export type SwarmDot = {
  x: number; y: number; vx: number; vy: number; size: number; alpha: number
  /** Where it is going, how large and how visible it should be there, and how hard it is pulled. */
  gx: number; gy: number; gs: number; ga: number; pull: number; drag: number
  /** Fixed per dot, from 0 to 1, for small differences between them. */
  seed: number; light: boolean
}
type Options = {
  width: number; height: number; count: number
  born: (dot: SwarmDot, index: number) => void
  /** Sets the goal of one dot. `t` is seconds since the start, or a large number when animations are off. */
  aim: (dot: SwarmDot, index: number, t: number, dt: number) => void
  /** Stop drawing after this many seconds without a wake(). Leave out to keep going. */
  rest?: number
  /** How visible a dot may be at a place, for example nowhere near the logo. */
  veil?: (x: number, y: number) => number
}
export type Swarm = { wake: () => void; stop: () => void; dots: SwarmDot[] }

const TAU = Math.PI * 2
export const still = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

export function swarm(canvas: HTMLCanvasElement, { width, height, count, born, aim, rest, veil }: Options): Swarm {
  const ctx = canvas.getContext('2d')
  const ratio = Math.min(window.devicePixelRatio || 1, width * height > 250_000 ? 1.5 : 2)
  canvas.width = Math.round(width * ratio); canvas.height = Math.round(height * ratio)
  const style = getComputedStyle(canvas), red = style.getPropertyValue('--accent').trim() || '#EB0028', ink = style.getPropertyValue('--ink').trim() || '#fff'
  const calm = still(), began = performance.now()
  const dots = Array.from({ length: count }, (_, i): SwarmDot => {
    const dot = { x: width / 2, y: height / 2, vx: 0, vy: 0, size: 1, alpha: 0, gx: 0, gy: 0, gs: 1, ga: 1, pull: 90, drag: 14, seed: Math.random(), light: i % 7 === 0 }
    born(dot, i)
    return dot
  })
  let frame = 0, last = began, awake = began

  const draw = (now: number) => {
    if (!ctx) return
    const dt = Math.min((now - last) / 1000, 1 / 30), t = calm ? 99 : (now - began) / 1000
    last = now
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    dots.forEach((d, i) => {
      aim(d, i, t, dt)
      if (calm) { d.x = d.gx; d.y = d.gy; d.size = d.gs; d.alpha = d.ga }
      else {
        d.vx += (-d.pull * (d.x - d.gx) - d.drag * d.vx) * dt; d.vy += (-d.pull * (d.y - d.gy) - d.drag * d.vy) * dt
        d.x += d.vx * dt; d.y += d.vy * dt
        const ease = Math.min(1, dt * 9)
        d.size += (d.gs - d.size) * ease; d.alpha += (d.ga - d.alpha) * ease
      }
      const alpha = d.alpha * (veil ? veil(d.x, d.y) : 1)
      if (alpha < .01) return
      ctx.globalAlpha = Math.min(1, alpha); ctx.fillStyle = d.light ? ink : red
      ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(.1, d.size), 0, TAU); ctx.fill()
    })
    frame = calm || (rest && now - awake > rest * 1000) ? 0 : requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)
  return {
    dots,
    wake: () => { awake = performance.now(); if (!frame) { last = awake; frame = requestAnimationFrame(draw) } },
    stop: () => cancelAnimationFrame(frame),
  }
}

/** Points along the strokes of an icon, two dots wide, in its own 24 by 24 units. */
export function strokePoints(svg: SVGSVGElement, gap: number): [number, number][] {
  const points: [number, number][] = []
  for (const line of svg.querySelectorAll<SVGGeometryElement>('path, circle, rect, line, polyline, polygon, ellipse')) {
    const length = line.getTotalLength(), steps = Math.max(1, Math.round(length / gap))
    for (let i = 0; i <= steps; i++) {
      const at = i / steps * length, p = line.getPointAtLength(at), a = line.getPointAtLength(Math.max(0, at - .1)), b = line.getPointAtLength(Math.min(length, at + .1))
      const dx = b.x - a.x, dy = b.y - a.y, long = Math.hypot(dx, dy) || 1, side = gap * .42
      points.push([p.x - dy / long * side, p.y + dx / long * side], [p.x + dy / long * side, p.y - dx / long * side])
    }
  }
  return points
}
