import { useEffect, useLayoutEffect, useState } from 'react'

/*
 * The workspace loader: a short title sequence on a black stage. Letterbox bars part, a stage
 * light strikes from above, and the official TEDxAteneodeManilaU artwork pulls into focus as a
 * soft edge of light sweeps it on, with a red glow blooming behind the x. Styles live in
 * public/boot.css.
 *
 * Hand-off. index.html paints the same markup as a static screen in #boot, outside the React root,
 * so React never replaces it mid-sequence (it used to: the static screen inside #root was swapped
 * for a React copy whose animations were shifted by the time since navigation start, which on a
 * slow first load skipped straight to the end frame). public/boot.js starts the sequence only once
 * the artwork has decoded and the tab is visible. React holds the static screen while the route
 * data loads (BootScreen), then crossfades it out:
 *   - the artwork has not started to appear yet (fast load): faded out at once, nothing flashes;
 *   - the artwork is revealing: held until the reveal has finished, never longer, then crossfaded;
 *   - repeat visits play the short version (about half a second), so the app is not held back.
 */

const LOGO_SRC = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`
const SEEN_KEY = 'tedx-boot-intro-seen'
/** Time from the start gate until the logo is fully revealed, per version (see public/boot.css). */
const REVEAL_END = { full: 1650, short: 800, reduced: 500 } as const
/** When the artwork starts to appear, per version. Before this only the empty stage has shown. */
const LOGO_START = { full: 550, short: 250, reduced: 250 } as const
/** Never hold a ready app back by more than this, whatever the sequence is doing. */
const MAX_HOLD = 1500

type StaticBoot = { mode: 'full' | 'short'; start: number; released: boolean }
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
  const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  const now = performance.now()
  const version = reduced ? 'reduced' : state.mode
  // Only a sequence whose artwork has begun to appear is worth finishing; otherwise get out of the way.
  const started = state.start >= 0 && now >= state.start + LOGO_START[version]
  if (!started) { fadeOut(element, state.start >= 0 && now >= state.start + 250 ? 220 : 140, reduced); return }
  const revealEnd = state.start + REVEAL_END[version]
  const wait = Math.min(MAX_HOLD, Math.max(0, revealEnd - now))
  if (state.mode === 'full' && !reduced) {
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
  const mark = element.querySelector<HTMLElement>('.boot-loader__mark')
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
    <span className="boot-loader__mark" aria-hidden="true">
      <span className="boot-loader__bloom" />
      <img className="boot-loader__logo" src={LOGO_SRC} width={2087} height={322} alt="" decoding="async" fetchPriority="high" draggable={false} />
      <span className="boot-loader__glint" />
    </span>
  </div>
}

/**
 * Full-screen variant for route hydration and session checks: the lockup on a lit, letterboxed
 * stage. While the static boot screen from index.html is still up, this only holds it (and renders
 * a plain placeholder under it) so the sequence already playing is not restarted or skipped.
 */
export function BootScreen({ label }: { label?: string }) {
  const [behindStatic] = useState(() => staticBootElement() !== null && window.__tedxBoot?.released !== true)
  useHoldStaticBoot(behindStatic)
  const ready = useArtworkReady()
  if (behindStatic) return <main className="boot-screen boot-screen--behind" aria-busy="true" />
  return <main className={`boot-screen${ready ? '' : ' is-waiting'}`}>
    <div className="boot-stage" aria-hidden="true">
      <span className="boot-stage__beam" />
      <span className="boot-stage__pool" />
      <span className="boot-stage__vignette" />
      <span className="boot-stage__bar boot-stage__bar--top" />
      <span className="boot-stage__bar boot-stage__bar--bottom" />
    </div>
    <BrandLoader label={label} />
  </main>
}

/** Placeholder rows shaped like list rows: title, meta line and a verb button. */
export function SkeletonRows({ rows = 3 }: { rows?: number }) {
  return <ul className="skeleton-rows" aria-hidden="true">
    {Array.from({ length: rows }, (_, index) => <li key={index} className="skeleton-row">
      <span className="skeleton-row__text"><span className="skeleton-bar skeleton-bar--title" /><span className="skeleton-bar skeleton-bar--meta" /></span>
      <span className="skeleton-bar skeleton-bar--verb" />
    </li>)}
  </ul>
}
