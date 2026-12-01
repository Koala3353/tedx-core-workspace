import { useSyncExternalStore } from 'react'

/*
 * A tiny spring engine (ported from the Stage prototype). A spring is {x, v, t, k, c}: position,
 * velocity, target, stiffness, damping. One requestAnimationFrame loop runs only while something
 * is moving. Under prefers-reduced-motion every spring snaps to its target in one frame.
 *
 * Use it only for interruptible, measured motion (the button morph's width, the switch knob).
 * Everything that can be a CSS transition with a linear() spring token should be one instead.
 */
export type Spring = { x: number; v: number; t: number; k: number; c: number }

export type SpringComp = {
  springs: Spring[]
  render: () => void
  /** Called every frame before render (for example to spin something). */
  tick?: (dt: number) => void
  /** Keep the loop running even when settled (a spinner). */
  keep?: boolean
  onSettle?: () => void
}

export const spring = (x: number, k = 520, c = 34): Spring => ({ x, v: 0, t: x, k, c })
export const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v))

const query = typeof window !== 'undefined' && window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : null
export const prefersReducedMotion = () => !!query?.matches

const subscribeReduce = (fn: () => void) => { query?.addEventListener('change', fn); return () => query?.removeEventListener('change', fn) }
/** True while the user asks for reduced motion; updates live. */
export function useReducedMotion(): boolean {
  return useSyncExternalStore(subscribeReduce, prefersReducedMotion, () => false)
}

function step(s: Spring, dt: number, reduce: boolean) {
  if (reduce) { s.x = s.t; s.v = 0; return }
  const a = -s.k * (s.x - s.t) - s.c * s.v
  s.v += a * dt
  s.x += s.v * dt
}
const settled = (s: Spring) => Math.abs(s.x - s.t) < 5e-4 && Math.abs(s.v) < 5e-3

const active = new Set<SpringComp>()
let running = false
let last = 0

function loop(now: number) {
  const dt = Math.min((now - last) / 1000, 1 / 30)
  last = now
  const reduce = prefersReducedMotion()
  for (const comp of [...active]) {
    for (let i = 0; i < 4; i++) for (const s of comp.springs) step(s, dt / 4, reduce)
    comp.tick?.(dt)
    comp.render()
    if (!comp.keep && comp.springs.every(settled)) {
      for (const s of comp.springs) { s.x = s.t; s.v = 0 }
      comp.render()
      active.delete(comp)
      comp.onSettle?.()
    }
  }
  if (active.size) requestAnimationFrame(loop)
  else running = false
}

/** Start (or keep) animating a component's springs toward their targets. */
export function kick(comp: SpringComp) {
  active.add(comp)
  if (!running) { running = true; last = performance.now(); requestAnimationFrame(loop) }
}

/** Stop animating a component (for example on unmount). */
export function stop(comp: SpringComp) { active.delete(comp) }

export const later = (ms: number) => new Promise<void>(resolve => window.setTimeout(resolve, ms))
