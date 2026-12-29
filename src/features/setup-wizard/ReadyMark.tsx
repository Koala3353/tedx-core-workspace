import { useEffect, useRef } from 'react'
import { onDisc } from '../../components/stage/finishStage'

const DOTS = 460

/** The end of setup: the ring's dots settle into TEDx's red circle, and a white check is drawn on it. */
export function ReadyMark() {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const canvas = ref.current, ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    const side = canvas.clientWidth || 112, ratio = Math.min(window.devicePixelRatio || 1, 2), mid = side / 2, R = side * .36
    canvas.width = canvas.height = Math.round(side * ratio)
    ctx.scale(ratio, ratio)
    ctx.fillStyle = getComputedStyle(canvas).getPropertyValue('--accent').trim() || '#EB0028'
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches, gap = R * Math.sqrt(Math.PI / DOTS)
    const dots = Array.from({ length: DOTS }, (_, i) => {
      const [x, y] = onDisc(i, DOTS), far = Math.hypot(x, y)
      return { x: x * R, y: y * R, angle: Math.random() * Math.PI * 2, orbit: R * (1.05 + Math.random() * .22), wait: far * .22, end: gap * (far > .62 ? 1.04 - (far - .62) * 2 : 1.04) }
    })
    const began = performance.now()
    let frame = 0
    const draw = (now: number) => {
      const t = still ? 9 : (now - began) / 1000
      ctx.clearRect(0, 0, side, side)
      for (const d of dots) {
        const p = Math.min(1, Math.max(0, (t - .35 - d.wait) / .55)), k = 1 - Math.pow(1 - p, 3)
        const a = d.angle + Math.min(t, 1.2) * 2.4, ox = Math.cos(a) * d.orbit, oy = Math.sin(a) * d.orbit
        ctx.globalAlpha = Math.min(1, t / .25)
        ctx.beginPath()
        ctx.arc(mid + ox + (d.x - ox) * k, mid + oy + (d.y - oy) * k, 1.1 + (Math.max(.6, d.end) - 1.1) * k, 0, Math.PI * 2)
        ctx.fill()
      }
      if (t < 1.4) frame = requestAnimationFrame(draw)
    }
    frame = requestAnimationFrame(draw)
    return () => cancelAnimationFrame(frame)
  }, [])
  return <span className="setup-ready" aria-hidden="true"><canvas ref={ref} /><svg viewBox="0 0 24 24"><path d="M6.5 12.5 10.3 16.2 17.5 8.6" /></svg></span>
}
