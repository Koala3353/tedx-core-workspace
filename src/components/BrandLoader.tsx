import { useEffect, useLayoutEffect, useRef, useState } from 'react'

/*
 * The workspace loader: the official TEDxAteneodeManilaU artwork pulls into focus on plain black, then a
 * row of dots fills up over one line of status text. Styles live in public/boot.css, and the text and
 * its timing in public/boot.js.
 *
 * Hand-off. index.html paints the same markup as a static screen in #boot, outside the React root,
 * so React never replaces it mid-sequence (it used to: the static screen inside #root was swapped
 * for a React copy whose animations were shifted by the time since navigation start, which on a
 * slow first load skipped straight to the end frame). public/boot.js starts the sequence only once
 * the artwork has decoded and the tab is visible. React holds the static screen while the route
 * data loads (BootScreen), then crossfades it out:
 *   - the artwork has not started to appear yet (fast load): faded out at once, nothing flashes;
 *   - the artwork is revealing: held until the reveal has finished, never longer, then crossfaded;
 *   - repeat visits never hold a ready app: whatever the short version is showing fades out at once.
 */

const LOGO_SRC = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`
const SEEN_KEY = 'tedx-boot-intro-seen'
/** Time from the start gate until the logo is fully revealed on a first visit (see public/boot.css). */
const REVEAL_END = { full: 1650 } as const
/** When the artwork starts to appear, per version. Before this only the empty stage has shown. */
const LOGO_START = { full: 300, short: 250, reduced: 250 } as const
/** Never hold a ready app back by more than this, whatever the sequence is doing. */
const MAX_HOLD = 1500

type StaticBoot = { mode: 'full' | 'short'; start: number; released: boolean
  progress?: (screen: HTMLElement | null) => (done?: boolean) => void; reach?: (step: 1 | 2) => void; finish?: (done?: boolean) => void }
declare global { interface Window { __tedxBoot?: StaticBoot } }

let holds = 0
let releaseTimer = 0

function staticBootElement(): HTMLElement | null {
  return document.getElementById('boot')
}

/** Ask for the static screen to go once nothing holds it (checked after this task, so a StrictMode re-mount keeps it). */
function requestRelease() {
  window.clearTimeout(releaseTimer)
  releaseTimer = window.setTimeout(() => { if (holds === 0) releaseStaticBoot() }, 0)
}

function releaseStaticBoot() {
  const element = staticBootElement()
  const state = window.__tedxBoot ?? { mode: 'full' as const, start: -1, released: false }
  if (!element || state.released) return
  state.released = true
  state.finish?.(true)
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const now = performance.now()
  const version = reduced ? 'reduced' : state.mode
  // Only a sequence whose artwork has begun to appear is worth finishing; otherwise get out of the way.
  const started = state.start >= 0 && now >= state.start + LOGO_START[version]
  if (!started) { fadeOut(element, 100, reduced); return }
  if (version !== 'full') { fadeOut(element, 120, reduced); return }
  const revealEnd = state.start + REVEAL_END[version]
  const wait = Math.min(MAX_HOLD, Math.max(0, revealEnd - now))
  if (!reduced) {
    try { window.localStorage.setItem(SEEN_KEY, '1') } catch { /* Storage optional. */ }
  }
  window.setTimeout(() => fadeOut(element, 420, reduced), wait)
}

/** Crossfade the stage into the app: the screen fades while the lockup eases toward the viewer. */
function fadeOut(element: HTMLElement, duration: number, reduced: boolean) {
  element.style.pointerEvents = 'none'
  element.setAttribute('aria-hidden', 'true')
  element.querySelector('[role="status"]')?.removeAttribute('role')
  const done = () => element.remove()
  // A hidden tab runs no animation frames: just remove it, the app is already underneath.
  if (typeof element.animate !== 'function' || document.visibilityState === 'hidden') { done(); return }
  const fade = element.animate([{ opacity: 1 }, { opacity: 0 }], { duration, easing: 'cubic-bezier(0.4, 0, 0.2, 1)', fill: 'forwards' })
  const mark = element.querySelector<HTMLElement>('.boot-loader__logo')
  if (mark && !reduced && duration > 200) {
    mark.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.06)' }], { duration, easing: 'cubic-bezier(0.16, 1, 0.3, 1)', fill: 'forwards' })
  }
  fade.finished.then(done, done)
  window.setTimeout(done, duration + 250)
}

/**
 * Rendered once next to the router (src/main.tsx). When the first screen needs no data, nothing
 * holds the static boot screen, so this lets it go after the first commit.
 */
export function BootHandoff() {
  useEffect(() => { requestRelease() }, [])
  return null
}

/** Holds the static boot screen while mounted; released (crossfaded) when the last holder unmounts. */
function useHoldStaticBoot(active: boolean) {
  useLayoutEffect(() => {
    if (!active) return
    holds += 1
    window.clearTimeout(releaseTimer)
    return () => { holds -= 1; requestRelease() }
  }, [active])
}

/** Hold the sequence at its first frame until the artwork has decoded, so it never starts on an empty frame. */
function useArtworkReady(): boolean {
  const [ready, setReady] = useState(false)
  useEffect(() => {
    let live = true
    const img = new Image()
    img.src = LOGO_SRC
    const go = () => { if (live) setReady(true) }
    const timer = window.setTimeout(go, 1200)
    void img.decode().then(go, go)
    return () => { live = false; window.clearTimeout(timer) }
  }, [])
  return ready
}

export function BrandLoader({ label = 'Loading' }: { label?: string }) {
  return <div className="boot-loader" role="status" aria-label={label}>
    <img className="boot-loader__logo" src={LOGO_SRC} width={2087} height={322} alt="" decoding="async" fetchPriority="high" draggable={false} />
    <div className="boot-progress" aria-hidden="true">
      <span className="boot-progress__dots" />
      <span className="boot-progress__text">Opening the workspace</span>
      <span className="boot-progress__count">0%</span>
    </div>
  </div>
}

/**
 * Full-screen variant for route hydration and session checks: the logo and its
 * progress line on black. While the static boot screen from index.html is still up, this only holds it (and renders
 * a plain placeholder under it) so the sequence already playing is not restarted or skipped.
 */
export function BootScreen({ label }: { label?: string }) {
  const [behindStatic] = useState(() => staticBootElement() !== null && window.__tedxBoot?.released !== true)
  useHoldStaticBoot(behindStatic)
  const ready = useArtworkReady()
  const screen = useRef<HTMLElement>(null)
  useEffect(() => ready && !behindStatic ? window.__tedxBoot?.progress?.(screen.current) : undefined, [ready, behindStatic])
  if (behindStatic) return <main className="boot-screen boot-screen--behind" aria-busy="true" />
  return <main ref={screen} className={`boot-screen${ready ? '' : ' is-waiting'}`}>
    <BrandLoader label={label} />
  </main>
}

