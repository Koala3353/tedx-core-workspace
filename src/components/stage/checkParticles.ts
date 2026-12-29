/*
 * Particles that gather into a check, for SlideConfirm.
 *
 * start() breaks the filled track into small dots that drift in a loose ring while the server answers.
 * gather() sends every dot to its own place along the check and resolves when the shape is there.
 * scatter() lets them fade when the save failed. The canvas sits in the top layer, so a sheet or a
 * card never clips it, and it follows the control if the page moves.
 */
type Dot = { x: number; y: number; vx: number; vy: number; size: number; angle: number; turn: number; rx: number; ry: number; tx: number; ty: number; wait: number; from: Rgb }
type Rgb = [number, number, number]
type Mode = 'drift' | 'gather' | 'scatter'

const COUNT = 120
/** Room around the control for dots that swing outside it. */
const PAD = 56
/** The check, in the same 24-unit box as the drawn one, so the two line up. */
export const CHECK_POINTS = [[5, 12.75], [9.5, 17.25], [19, 7.5]] as const
export const CHECK_PATH = 'M5 12.75l4.5 4.5L19 7.5'

/** A point `t` (0 to 1) of the way along the check, measured by length so the dots are evenly spread. */
export function alongCheck(t: number): [number, number] {
  const [a, b, c] = CHECK_POINTS
  const first = Math.hypot(b[0] - a[0], b[1] - a[1]), second = Math.hypot(c[0] - b[0], c[1] - b[1])
  const at = Math.max(0, Math.min(1, t)) * (first + second)
  const [from, to, part] = at <= first ? [a, b, at / first] : [b, c, (at - first) / second]
  return [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]
}

function colour(host: HTMLElement, name: string, fallback: Rgb): Rgb {
  const value = getComputedStyle(host).getPropertyValue(name).trim()
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1]
  if (!hex) return fallback
  const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)) as Rgb
}

const rand = (min: number, max: number) => min + Math.random() * (max - min)

/** `check` is the element the finished check is drawn in; the dots land exactly on it. */
export function checkParticles(host: HTMLElement, check: Element) {
  const canvas = document.createElement('canvas')
  canvas.setAttribute('aria-hidden', 'true')
  canvas.className = 'st-slide-dots'
  document.body.append(canvas)
  if (typeof canvas.showPopover === 'function') { canvas.popover = 'manual'; try { canvas.showPopover() } catch { /* The z-index in the stylesheet covers it. */ } }

  const box = host.getBoundingClientRect(), mark = check.getBoundingClientRect()
  const w = box.width + PAD * 2, h = box.height + PAD * 2, ratio = Math.min(window.devicePixelRatio || 1, 2)
  canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio)
  canvas.style.width = w + 'px'; canvas.style.height = h + 'px'
  const ctx = canvas.getContext('2d')
  const accent = colour(host, '--accent', [235, 0, 40]), ink = colour(host, '--ink', [245, 245, 242]), ok = colour(host, '--ok', [61, 220, 132])
  const cx = w / 2, cy = h / 2, scale = mark.width / 24
  const left = mark.left - box.left + PAD, top = mark.top - box.top + PAD

  const dots: Dot[] = Array.from({ length: COUNT }, (_, i) => {
    const [px, py] = alongCheck((i + .5) / COUNT)
    const x = PAD + rand(4, box.width - 4), y = PAD + rand(4, box.height - 4)
    return {
      x, y, vx: rand(20, 160), vy: rand(-150, 150), size: rand(1.1, 2.5),
      angle: Math.atan2(y - cy, x - cx), turn: rand(1.8, 3.6), rx: Math.min(box.width * .42, rand(34, 110)), ry: rand(10, 40),
      tx: left + px * scale + rand(-.7, .7), ty: top + py * scale + rand(-.7, .7),
      wait: (i / COUNT) * .22 + rand(0, .06), from: Math.random() < .72 ? accent : ink,
    }
  })

  let mode: Mode = 'drift', since = 0, last = performance.now(), frame = 0, landed: (() => void) | null = null, over = false

  function end() {
    if (over) return
    over = true
    cancelAnimationFrame(frame)
    try { if (canvas.matches(':popover-open')) canvas.hidePopover() } catch { /* Already hidden. */ }
    canvas.remove()
    landed?.(); landed = null
  }

  function draw(now: number) {
    if (over) return
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now; since += dt
    if (!host.isConnected) { end(); return }
    const at = host.getBoundingClientRect()
    canvas.style.transform = `translate(${at.left - PAD}px, ${at.top - PAD}px)`
    ctx?.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx?.clearRect(0, 0, w, h)
    // The dots hand over to the drawn check in the last moments, so it ends crisp.
    const alpha = mode === 'scatter' ? Math.max(0, 1 - since / .3) : mode === 'gather' ? Math.max(0, Math.min(1, (1 - since) / .22)) : 1
    for (const d of dots) {
      let goalX: number, goalY: number, k: number, c: number, mix = 0
      if (mode === 'gather' && since > d.wait) {
        goalX = d.tx; goalY = d.ty; k = 210; c = 23
        mix = Math.min(1, (since - d.wait) / .32)
      } else {
        d.angle += d.turn * dt
        goalX = cx + Math.cos(d.angle) * d.rx; goalY = cy + Math.sin(d.angle) * d.ry; k = 46; c = 9
      }
      d.vx += (-k * (d.x - goalX) - c * d.vx) * dt; d.vy += (-k * (d.y - goalY) - c * d.vy) * dt
      d.x += d.vx * dt; d.y += d.vy * dt
      if (!ctx) continue
      ctx.globalAlpha = alpha
      ctx.fillStyle = `rgb(${d.from.map((v, i) => Math.round(v + (ok[i] - v) * mix)).join(' ')})`
      ctx.beginPath(); ctx.arc(d.x, d.y, d.size, 0, Math.PI * 2); ctx.fill()
    }
    if (mode === 'gather' && since > .72) { landed?.(); landed = null }
    if ((mode === 'gather' && since > 1) || (mode === 'scatter' && since > .3)) { end(); return }
    frame = requestAnimationFrame(draw)
  }
  frame = requestAnimationFrame(draw)

  return {
    gather: () => new Promise<void>(resolve => {
      if (over) { resolve(); return }
      mode = 'gather'; since = 0; landed = resolve
      // A tab in the background gets no frames, so never wait on them alone.
      window.setTimeout(() => { landed?.(); landed = null }, 1200)
    }),
    scatter: () => { mode = 'scatter'; since = 0 },
    end,
  }
}
