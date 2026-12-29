import { useEffect, useRef } from 'react'

/** 'turning' while something opens. 'calm' turns slowly around an icon or the logo. 'broken' and 'lost' are the same ring on the error pages: it came apart, or it is missing a piece. */
export type DotRingMood = 'turning' | 'calm' | 'broken' | 'lost'

const TAU = Math.PI * 2

/**
 * The portal's loader: TEDx-red dots gather into a turning ring, the same dots that finish a slide.
 * Its size comes from CSS. For a loader next to text or inside a button, use the small `dot-ring` class (motion.css).
 */
export function DotRing({ mood = 'turning', dots: count = 84, wide = false, className }: {
  mood?: DotRingMood; dots?: number
  /** Fills its box, for a ring with something inside it. */
  wide?: boolean
  className?: string
}) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const side = canvas.clientWidth || 132, ratio = Math.min(window.devicePixelRatio || 1, 2), mid = side / 2, radius = side * (wide ? .41 : .32)
    canvas.width = canvas.height = Math.round(side * ratio)
    ctx.scale(ratio, ratio)
    const style = getComputedStyle(canvas), red = style.getPropertyValue('--accent').trim() || '#EB0028', ink = style.getPropertyValue('--ink').trim() || '#fff'
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const scale = Math.min(1.5, Math.max(.8, side / 132))
    const dots = Array.from({ length: count }, (_, i) => {
      const angle = i / count * TAU
      // Error pages: the dots at the upper right have drifted off, or are not there at all.
      const gap = (mood === 'broken' || mood === 'lost') && angle > TAU * .8 && angle < TAU * .97
      return {
        angle, gap, far: radius * (gap && mood === 'broken' ? 1.2 + Math.random() * .3 : i % 6 ? .95 + Math.random() * .12 : wide ? 1.08 + Math.random() * .08 : 1.12 + Math.random() * .24),
        size: (.9 + Math.random() * 1.2) * scale, start: .5 + Math.random(), sway: Math.random() * TAU, colour: i % 7 ? red : ink,
      }
    }).filter(dot => !(dot.gap && mood === 'lost'))
    const began = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = still ? 1 : (now - began) / 1000, gather = 1 - Math.pow(1 - Math.min(1, t / .55), 3)
      const turn = still || mood === 'broken' ? 0 : t * (mood === 'turning' ? 1.5 : mood === 'lost' ? .5 : .18)
      ctx.clearRect(0, 0, side, side)
      for (const d of dots) {
        // A bright arc runs round the ring, so it reads as moving even at a glance.
        const lead = still || mood !== 'turning' ? .6 : (((d.angle - t * 2.6) / TAU) % 1 + 1) % 1
        const r = d.far * (1 + d.start * (1 - gather)) + (still ? 0 : Math.sin(t * (mood === 'turning' ? 3 : 1.2) + d.sway) * 1.6 * scale)
        ctx.globalAlpha = gather * (mood === 'turning' ? .28 + .72 * lead * lead : d.gap ? .5 : .9)
        ctx.fillStyle = d.colour
        ctx.beginPath()
        ctx.arc(mid + Math.cos(d.angle + turn) * r, mid + Math.sin(d.angle + turn) * r, d.size * (.75 + .6 * lead), 0, TAU)
        ctx.fill()
      }
      if (!still) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [mood, count, wide])
  return <canvas ref={ref} className={className} aria-hidden="true" />
}
