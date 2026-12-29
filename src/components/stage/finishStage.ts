/*
 * The finish that plays after a slide (see SlideConfirm).
 *
 * A black stage opens from the slider until it covers the pop-up, the card or the page. The red bar
 * breaks into particles that circle while the server answers, and they settle into TEDx's red circle.
 * A white check is then drawn on it. If the save failed, everything runs back into the slider.
 */
type Rgb = [number, number, number]
type Dot = { x: number; y: number; vx: number; vy: number; angle: number; turn: number; orbit: number; wobble: number; tx: number; ty: number; far: number; size: number; end: number; wait: number; from: Rgb }
type Mode = 'circle' | 'gather' | 'back'

const DOTS = 620
/** Turning each dot by this much spreads them evenly over a disc, like the seeds of a sunflower. */
const GOLDEN = Math.PI * (3 - Math.sqrt(5))
const LANDED = .78
const EASE = 'cubic-bezier(0.32, 0.72, 0, 1)'

/** Where dot `i` of `count` sits on a disc of radius 1. Dots run from the middle outwards. */
export function onDisc(i: number, count: number): [number, number] {
  const r = Math.sqrt((i + .5) / count), a = i * GOLDEN
  return [Math.cos(a) * r, Math.sin(a) * r]
}

const rand = (min: number, max: number) => min + Math.random() * (max - min)
const ramp = (from: number, to: number, x: number) => { const t = Math.max(0, Math.min(1, (x - from) / (to - from))); return t * t * (3 - 2 * t) }

function colour(host: HTMLElement, name: string, fallback: Rgb): Rgb {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(getComputedStyle(host).getPropertyValue(name).trim())?.[1]
  if (!hex) return fallback
  const full = hex.length === 3 ? [...hex].map(c => c + c).join('') : hex
  return [0, 2, 4].map(i => parseInt(full.slice(i, i + 2), 16)) as Rgb
}

type Box = { left: number; top: number; width: number; height: number; radius: string }

/** What the stage covers: the pop-up the slider is in, else its card, else the page (the whole screen on a phone). */
function surfaceOf(host: HTMLElement): () => Box {
  const near = host.closest<HTMLElement>('.st-sheet, [data-finish-stage]')
  if (near) return () => { const r = near.getBoundingClientRect(); return { left: r.left, top: r.top, width: r.width, height: r.height, radius: getComputedStyle(near).borderRadius } }
  const main = window.innerWidth >= 960 ? document.getElementById('main-content') : null
  return () => {
    const r = main?.getBoundingClientRect(), left = Math.max(0, r?.left ?? 0), top = Math.max(0, r?.top ?? 0)
    return { left, top, width: window.innerWidth - left, height: window.innerHeight - top, radius: '0px' }
  }
}

export function finishStage(host: HTMLElement, words: string) {
  const surface = surfaceOf(host)
  const stage = document.createElement('div')
  stage.className = 'st-finish'
  stage.setAttribute('aria-hidden', 'true')
  const canvas = document.createElement('canvas')
  const mark = document.createElement('div')
  mark.className = 'st-finish__mark'
  mark.innerHTML = '<svg viewBox="0 0 24 24"><path d="M5.5 12.6l4.3 4.3L18.5 8"/></svg>'
  const label = document.createElement('p')
  label.className = 'st-finish__words'
  label.textContent = words
  stage.append(canvas, mark, label)
  document.body.append(stage)
  if (typeof stage.showPopover === 'function') { stage.popover = 'manual'; try { stage.showPopover() } catch { /* The z-index in the stylesheet covers it. */ } }

  let box = surface()
  const bar = host.getBoundingClientRect()
  const place = () => {
    if (host.isConnected) box = surface()
    stage.style.transform = `translate(${box.left}px, ${box.top}px)`
  }
  Object.assign(stage.style, { width: box.width + 'px', height: box.height + 'px', borderRadius: box.radius })
  place()

  const w = box.width, h = box.height, ratio = Math.min(window.devicePixelRatio || 1, w * h > 700_000 ? 1.5 : 2)
  canvas.width = Math.round(w * ratio); canvas.height = Math.round(h * ratio)
  const ctx = canvas.getContext('2d')
  const R = Math.max(34, Math.min(92, Math.min(w, h) * .2)), gap = R * Math.sqrt(Math.PI / DOTS)
  const cx = w / 2, cy = h / 2 - Math.min(30, h * .08)
  mark.style.left = label.style.left = cx + 'px'; mark.style.top = cy + 'px'; mark.style.width = mark.style.height = R * 1.16 + 'px'
  label.style.top = cy + R + Math.min(26, h * .07) + 'px'

  // The stage opens out of the slider itself.
  const from = { l: bar.left - box.left, t: bar.top - box.top }
  const closed = `inset(${from.t}px ${w - from.l - bar.width}px ${h - from.t - bar.height}px ${from.l}px round 16px)`
  const open = `inset(0px 0px 0px 0px round ${box.radius.split(' ')[0]})`
  stage.animate([{ clipPath: closed }, { clipPath: open }], { duration: 460, easing: EASE })

  const accent = colour(host, '--accent', [235, 0, 40]), ink = colour(host, '--ink', [245, 245, 242])
  const dots: Dot[] = Array.from({ length: DOTS }, (_, i) => {
    const [ux, uy] = onDisc(i, DOTS), far = Math.hypot(ux, uy)
    const x = from.l + rand(4, bar.width - 4), y = from.t + rand(4, bar.height - 4)
    const light = Math.random() < .16
    return {
      x, y, vx: rand(-40, 40), vy: rand(-60, 20), turn: rand(2.4, 2.9),
      // The bar curls up into the ring: its middle stays at the bottom and its two ends meet at the top.
      angle: Math.PI / 2 - ((x - from.l) / bar.width - .5) * Math.PI * 2 + rand(-.08, .08),
      // Most of them keep to one thin ring, and a few wander wider.
      orbit: R * (Math.random() < .8 ? rand(1.02, 1.2) : rand(1.2, 1.75)), wobble: rand(0, Math.PI * 2),
      tx: ux * R, ty: uy * R, far, size: rand(.7, light ? 1.7 : 2), end: gap * (1.02 - .72 * ramp(.66, 1, far)),
      wait: far * .2 + rand(0, .05), from: light ? ink : accent,
    }
  })

  let mode: Mode = 'circle', since = 0, all = 0, last = performance.now(), frame = 0, over = false, landed: (() => void) | null = null
  const land = () => { landed?.(); landed = null }

  function remove() {
    if (over) return
    over = true
    cancelAnimationFrame(frame)
    try { if (stage.matches(':popover-open')) stage.hidePopover() } catch { /* Already hidden. */ }
    stage.remove()
    land()
  }

  function draw(now: number) {
    if (over) return
    const dt = Math.min((now - last) / 1000, 1 / 30)
    last = now; since += dt; all += dt
    // Leaving the page while it is still saving takes the stage away too.
    if (mode === 'circle' && !host.isConnected) { remove(); return }
    place()
    if (ctx) {
      ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
      ctx.clearRect(0, 0, w, h)
      // One soft ripple runs through the disc as the check lands.
      const wave = mode === 'gather' ? (since - LANDED + .12) / .5 : -1
      for (const d of dots) {
        let gx: number, gy: number, k: number, c: number, size = d.size, mix = 0
        if (mode === 'gather' && since > d.wait) {
          const push = wave > 0 && wave < 1.4 ? 1 + .13 * Math.exp(-(((d.far - wave * 1.3) / .22) ** 2)) : 1
          gx = cx + d.tx * push; gy = cy + d.ty * push; k = 190; c = 24
          mix = ramp(0, .36, since - d.wait)
          size += (d.end - size) * mix
        } else if (mode === 'back') {
          gx = from.l + bar.width / 2 + (d.tx / R) * bar.width * .46; gy = from.t + bar.height / 2 + (d.ty / R) * bar.height * .4; k = 170; c = 22
        } else {
          d.angle += d.turn * ramp(.1, .6, all) * dt
          const r = d.orbit + Math.sin(all * 3 + d.wobble) * R * .05
          gx = cx + Math.cos(d.angle) * r; gy = cy + Math.sin(d.angle) * r
          k = 40 + 90 * ramp(0, .4, all); c = 10 + 9 * ramp(0, .4, all)
        }
        d.vx += (-k * (d.x - gx) - c * d.vx) * dt; d.vy += (-k * (d.y - gy) - c * d.vy) * dt
        d.x += d.vx * dt; d.y += d.vy * dt
        const [r, g, b] = d.from
        ctx.fillStyle = mix && d.from !== accent ? `rgb(${Math.round(r + (accent[0] - r) * mix)} ${Math.round(g + (accent[1] - g) * mix)} ${Math.round(b + (accent[2] - b) * mix)})` : `rgb(${r} ${g} ${b})`
        ctx.beginPath(); ctx.arc(d.x, d.y, Math.max(.1, size), 0, Math.PI * 2); ctx.fill()
      }
    }
    if (mode === 'gather' && since > LANDED - .22) stage.dataset.check = ''
    if (mode === 'gather' && since > LANDED) land()
    // Once the ripple is through, nothing moves, so only keep up with the pop-up behind it.
    frame = requestAnimationFrame(mode === 'gather' && since > LANDED + 1 ? follow : draw)
  }
  function follow() { if (over) return; place(); frame = requestAnimationFrame(follow) }
  frame = requestAnimationFrame(draw)

  const leave = (frames: Keyframe[], duration: number) => {
    stage.animate(frames, { duration, easing: EASE, fill: 'forwards' })
    window.setTimeout(remove, duration)
  }
  return {
    /** Settle into the circle. Resolves when the check has landed. */
    gather: () => new Promise<void>(resolve => {
      if (over) { resolve(); return }
      mode = 'gather'; since = 0; landed = resolve
      // A tab in the background gets no frames, so never wait on them alone.
      window.setTimeout(() => { stage.dataset.check = ''; land() }, 1500)
    }),
    /** It didn't save: run back into the slider. */
    back: () => { mode = 'back'; since = 0; leave([{ clipPath: open, opacity: 1 }, { clipPath: closed, opacity: 1, offset: .8 }, { clipPath: closed, opacity: 0 }], 420) },
    /** Fade out over whatever comes next. */
    leave: () => leave([{ opacity: 1 }, { opacity: 0 }], 260),
  }
}
