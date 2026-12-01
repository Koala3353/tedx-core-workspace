import { useEffect, useId, useRef, useState, type ReactNode } from 'react'

/*
 * Stage line art. Every scene shares one set: a soft spotlight cone from above, the drawing in
 * thin ink lines, and the red carpet ellipse on the floor as the only red. The drawing draws
 * itself in once, the first time it scrolls into view (skipped under reduced motion).
 * Use `className="ln"` + `pathLength={1}` on strokes that should draw in, `dsh` for dashed
 * secondary lines, `dotf` for small filled dots and wrap a burst in <g className="pop">.
 */

const prefersReduced = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches } catch { return true } }

/** Draw-in once when the art first becomes visible. Returns true while the art should look "not yet drawn". */
function useDrawIn<T extends Element>(): [React.RefObject<T | null>, boolean] {
  const ref = useRef<T>(null)
  const [pre, setPre] = useState(() => typeof IntersectionObserver !== 'undefined' && !prefersReduced())
  useEffect(() => {
    const node = ref.current
    if (!pre || !node) return
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) { requestAnimationFrame(() => setPre(false)); observer.disconnect() }
    }, { threshold: .35 })
    observer.observe(node)
    // Never leave art undrawn (hidden tab, zero-size container): show it after a second regardless.
    const fallback = window.setTimeout(() => setPre(false), 1200)
    return () => { observer.disconnect(); clearTimeout(fallback) }
  }, [pre])
  return [ref, pre]
}

export type StageArtProps = {
  /** Rendered width in CSS pixels (max). Height follows the 200:140 frame. */
  width?: number
  /** Leave out the cone and carpet, e.g. inside the dark error scene. */
  bare?: boolean
  className?: string
}

export function StageArt({ width, bare = false, className, children, viewBox = '0 0 200 140' }: StageArtProps & { children: ReactNode; viewBox?: string }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, '')
  const [ref, pre] = useDrawIn<SVGSVGElement>()
  const style = width ? { ['--art-w' as string]: `${width}px` } : undefined
  return <svg ref={ref} className={`st-art${pre ? ' is-pre' : ''}${className ? ' ' + className : ''}`} viewBox={viewBox} style={style}
    aria-hidden="true" focusable="false">
    {bare ? null : <>
      <defs>
        <linearGradient id={`${id}c`} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="currentColor" stopOpacity=".14" /><stop offset="1" stopColor="currentColor" stopOpacity="0" /></linearGradient>
        <filter id={`${id}s`} x="-30%" y="-10%" width="160%" height="130%"><feGaussianBlur stdDeviation="2.4" /></filter>
        <radialGradient id={`${id}r`} cx=".5" cy=".5" r=".5"><stop offset="0" stopColor="#eb0028" stopOpacity=".34" /><stop offset=".55" stopColor="#eb0028" stopOpacity=".12" /><stop offset="1" stopColor="#eb0028" stopOpacity="0" /></radialGradient>
      </defs>
      <path className="cone" d="M90 0h20l48 118H42Z" fill={`url(#${id}c)`} filter={`url(#${id}s)`} />
      <ellipse className="carpet" cx="100" cy="118" rx="66" ry="11" fill={`url(#${id}r)`} />
    </>}
    {children}
  </svg>
}

type A = { width?: number; className?: string }

/* ── The eight empty-state scenes from the prototype ─────────────────────────────── */

/** "Nothing assigned yet": a clipboard with blank lines. */
export const NothingAssignedArt = (p: A) => <StageArt {...p}>
  <rect className="ln" pathLength={1} x="76" y="42" width="48" height="64" rx="7" />
  <path className="ln" pathLength={1} d="M90 42v-4a4 4 0 0 1 4-4h12a4 4 0 0 1 4 4v4" />
  <path className="dsh" d="M87 62h26M87 74h26M87 86h16" />
</StageArt>

/** "All done for today": a check in a circle with a small burst. */
export const AllDoneArt = (p: A) => <StageArt {...p}>
  <circle className="ln" pathLength={1} cx="100" cy="72" r="24" />
  <path className="ln" pathLength={1} d="m89 72 7.5 7.5L112 64" />
  <g className="pop">
    <path className="ln" pathLength={1} d="M100 38v-9M126 47l6-6M74 47l-6-6M134 72h9M66 72h-9" />
    <rect className="ln" pathLength={1} x="140" y="34" width="6" height="6" rx="1.5" transform="rotate(20 143 37)" />
    <rect className="ln" pathLength={1} x="52" y="88" width="6" height="6" rx="1.5" transform="rotate(-15 55 91)" />
    <circle className="dotf" cx="148" cy="92" r="2" /><circle className="dotf" cx="58" cy="34" r="2" />
  </g>
</StageArt>

/** "No requests yet": a paper plane on its way. */
export const NoRequestsArt = (p: A) => <StageArt {...p}>
  <path className="ln" pathLength={1} d="M66 74 136 44l-20 58-18-20Z" />
  <path className="ln" pathLength={1} d="m98 82 38-38" />
  <path className="dsh" d="M56 98c10-8 20-10 32-8" />
</StageArt>

/** "Nothing on this day": a calendar page with dots. */
export const NothingOnDayArt = (p: A) => <StageArt {...p}>
  <rect className="ln" pathLength={1} x="66" y="40" width="68" height="64" rx="9" />
  <path className="ln" pathLength={1} d="M66 57h68M84 33v13M116 33v13" />
  <circle className="dotf" cx="82" cy="72" r="2" /><circle className="dotf" cx="100" cy="72" r="2" /><circle className="dotf" cx="118" cy="72" r="2" />
  <circle className="dotf" cx="82" cy="88" r="2" /><circle className="dotf" cx="100" cy="88" r="2" /><circle className="dotf" cx="118" cy="88" r="2" />
</StageArt>

/** "No announcements yet": a microphone on a stand. */
export const NoAnnouncementsArt = (p: A) => <StageArt {...p}>
  <rect className="ln" pathLength={1} x="91" y="34" width="18" height="30" rx="9" />
  <path className="ln" pathLength={1} d="M82 56a18 18 0 0 0 36 0M100 74v30M88 106h24" />
  <path className="dsh" d="M126 42c5 5 5 14 0 19M133 35c9 9 9 24 0 33" />
</StageArt>

/** "No matches": a magnifier with a question mark. */
export const NoMatchesArt = (p: A) => <StageArt {...p}>
  <circle className="ln" pathLength={1} cx="94" cy="66" r="22" />
  <path className="ln" pathLength={1} d="m110 82 20 20" />
  <path className="ln" pathLength={1} d="M88 60a6 6 0 0 1 12 1c0 4-6 4-6 8" />
  <circle className="dotf" cx="94" cy="76" r="1.8" />
</StageArt>

/** "You're offline": a cloud with a line through it. */
export const OfflineArt = (p: A) => <StageArt {...p}>
  <path className="ln" pathLength={1} d="M76 96h52a17 17 0 0 0 0-34 23 23 0 0 0-44-4 17 17 0 0 0-8 38Z" />
  <path className="ln" pathLength={1} d="M70 44l66 62" />
</StageArt>

/** "No one matches": one person lit, two in the dark. */
export const NoOneMatchesArt = (p: A) => <StageArt {...p}>
  <circle className="dsh" cx="70" cy="66" r="10" /><path className="dsh" d="M53 104a17 17 0 0 1 34 0" />
  <circle className="ln" pathLength={1} cx="100" cy="60" r="12" />
  <path className="ln" pathLength={1} d="M80 104a20 20 0 0 1 40 0" />
  <circle className="dsh" cx="130" cy="66" r="10" /><path className="dsh" d="M113 104a17 17 0 0 1 34 0" />
</StageArt>

/* ── Error family scenes ─────────────────────────────────────────────────────────── */

/** "You don't have access": stanchions with a rope across. */
export const NoAccessArt = (p: A) => <StageArt {...p}>
  <path className="ln" pathLength={1} d="M68 64v46M132 64v46" />
  <circle className="ln" pathLength={1} cx="68" cy="60" r="4" /><circle className="ln" pathLength={1} cx="132" cy="60" r="4" />
  <path className="ln" pathLength={1} d="M70 66c12 22 48 22 60 0" />
  <path className="ln" pathLength={1} d="M58 110h20M122 110h20" />
</StageArt>

/** The error page: a stage lamp knocked off its rig, its cable trailing to the floor. */
export const BrokenLampArt = (p: A) => <StageArt {...p} bare viewBox="0 0 200 150">
  <rect className="ln" pathLength={1} x="86" y="6" width="28" height="20" rx="5" />
  <path className="ln" pathLength={1} d="M112 20c26 8 40 40 30 72s-16 30-6 36" />
  <rect className="ln" pathLength={1} x="131" y="124" width="12" height="8" rx="2" />
  <rect className="ln" pathLength={1} x="54" y="124" width="16" height="8" rx="2" />
  <path className="dsh" d="M76 118l-4-6M82 116l2-7M74 126h-7" />
</StageArt>

/**
 * The offline page: the red TEDx dot sending a signal that fades before it reaches anyone. The inner
 * ring holds, the outer rings break and flicker out, the dot breathes. Static under reduced motion.
 * Drawn for the dark error scene (no cone or carpet).
 */
export function SignalLostArt({ width = 220, className }: { width?: number; className?: string }) {
  return <svg className={`st-signal${className ? ' ' + className : ''}`} viewBox="0 0 200 130" width={width} style={{ maxWidth: '100%', height: 'auto' }} aria-hidden="true" focusable="false">
    <path className="st-signal__floor" d="M40 116h120" />
    <path className="st-signal__stand" d="M100 92v24M88 116h24" />
    <circle className="st-signal__halo" cx="100" cy="84" r="14" />
    <circle className="st-signal__dot" cx="100" cy="84" r="7" />
    <path className="st-signal__ring st-signal__ring--1" d="M84 70a22 22 0 0 1 32 0" />
    <path className="st-signal__ring st-signal__ring--2" d="M72 58a38 38 0 0 1 22-11M106 47a38 38 0 0 1 22 11" />
    <path className="st-signal__ring st-signal__ring--3" d="M60 46a54 54 0 0 1 20-13M92 27.5a54 54 0 0 1 8-.5M120 33a54 54 0 0 1 20 13" />
    <path className="st-signal__spark" d="M146 30l6-6M150 38l8-2M140 22l2-8" />
  </svg>
}

/** Every scene by name, for EmptyState's `art` prop and the README contact sheet. */
export const stageArt = {
  nothingAssigned: NothingAssignedArt,
  allDone: AllDoneArt,
  noRequests: NoRequestsArt,
  nothingOnDay: NothingOnDayArt,
  noAnnouncements: NoAnnouncementsArt,
  noMatches: NoMatchesArt,
  offline: OfflineArt,
  noOneMatches: NoOneMatchesArt,
  noAccess: NoAccessArt,
} as const
export type StageArtName = keyof typeof stageArt
