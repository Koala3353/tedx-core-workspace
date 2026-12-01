import { useEffect, useRef, useState } from 'react'
import { ArrowRight } from 'lucide-react'
import './welcome.css'

/*
 * First-run welcome: an 8 second title sequence on a dark stage, shown once per person per device
 * before the tour. A stage light swings in and finds the centre, the red x of TEDx forms from two
 * blades that lock together, flies into place, and the official artwork opens outward from it.
 * Then the welcome, the person's committee and role, the days to the event and the closing line
 * arrive in turn, and the stage lets go into the app.
 *
 * Beat sheet (ms):
 *   0     letterbox bars slide in, the progress line starts
 *   200   the stage light swings in from the side and settles on the centre (one soft dip)
 *   700   the red carpet glow rises from the floor; a pool of light gathers at the centre
 *   1150  blade one of the x slides in along its stroke; 1280 blade two; they lock at about 1930
 *   1900  the x gives a small tactile pulse as it locks, a red bloom behind it
 *   2450  the x flies to its place in the logo (850ms)
 *   3150  the artwork opens outward from the x, both directions at once; the drawn x hands off
 *   3650  "Welcome to the team, {name}." rises word by word
 *   4500  committee and role
 *   4950  the countdown; the number counts up to the days left
 *   5800  "Ideas worth spreading." 6050 "Let's build the stage together."
 *   7200  the light narrows and the stage fades into the app; onDone at 8000
 * Reduced motion: the same frame fades up in two steps, holds, and fades out over 3 seconds.
 *
 * Only transform and opacity animate (Web Animations API), sequenced from one effect. Everything
 * pauses while the tab is hidden, so nobody comes back to the end of it.
 */

const EVENT_DAY = { year: 2027, month: 4, day: 17 }
const EVENT_LABEL = 'April 17, 2027'
const FULL_MS = 8000
const REDUCED_MS = 3000

/** Whole days from the local calendar day of `today` to April 17, 2027 (negative after the event). */
export function daysUntilEvent(today: Date = new Date()): number {
  const from = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const to = Date.UTC(EVENT_DAY.year, EVENT_DAY.month - 1, EVENT_DAY.day)
  return Math.round((to - from) / 86_400_000)
}

/** Where the superscript x sits in the official artwork (2087x322), as fractions of the logo box. */
const ARTWORK_X = { left: 418 / 2087, top: 31 / 322, width: 87 / 2087, height: 85 / 322 }
const LOGO_SRC = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`

const EASE = {
  out: 'cubic-bezier(0.16, 1, 0.3, 1)',
  burst: 'cubic-bezier(0.22, 1, 0.36, 1)',
  inOut: 'cubic-bezier(0.77, 0, 0.175, 1)',
  sweep: 'cubic-bezier(0.45, 0, 0.15, 1)',
  // A spring-like settle: a little past the mark, then back.
  lock: 'cubic-bezier(0.34, 1.4, 0.64, 1)',
  exit: 'cubic-bezier(0.4, 0, 0.2, 1)',
}

type Props = { name?: string | null; committee?: string | null; role?: string | null; onDone: () => void }

export function WelcomeCinematic({ name, committee, role, onDone }: Props) {
  const rootRef = useRef<HTMLDivElement>(null)
  const skipRef = useRef<HTMLButtonElement>(null)
  const numberRef = useRef<HTMLSpanElement>(null)
  const doneRef = useRef(onDone)
  doneRef.current = onDone
  const skipActionRef = useRef<() => void>(() => {})
  const [announcement, setAnnouncement] = useState('')
  const [reduced] = useState(() => typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches)

  const firstName = (name ?? '').trim().split(/\s+/)[0] ?? ''
  const days = daysUntilEvent()
  const titleWords = ['Welcome', 'to', 'the', firstName ? 'team,' : 'team']
  const roleLine = [committee?.trim(), role?.trim()].filter((part): part is string => !!part)
  const countLabel = days === 1 ? `day to ${EVENT_LABEL}` : `days to ${EVENT_LABEL}`
  const spoken = [
    `Welcome to the team${firstName ? `, ${firstName}` : ''}.`,
    roleLine.length ? `${roleLine.join(', ')}.` : '',
    days > 0 ? `${days} ${countLabel}.` : days === 0 ? 'It is event day.' : '',
    "Ideas worth spreading. Let's build the stage together.",
  ].filter(Boolean).join(' ')

  // Focus the Skip button, keep focus inside, lock page scroll, and give focus back afterwards.
  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null
    skipRef.current?.focus({ preventScroll: true })
    const html = document.documentElement
    const overflow = html.style.overflow
    html.style.overflow = 'hidden'
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') { event.preventDefault(); skipActionRef.current() }
      else if (event.key === 'Tab') { event.preventDefault(); skipRef.current?.focus() }
    }
    window.addEventListener('keydown', onKey)
    const announce = window.setTimeout(() => setAnnouncement(spoken), 450)
    return () => {
      window.removeEventListener('keydown', onKey)
      window.clearTimeout(announce)
      html.style.overflow = overflow
      previous?.focus?.({ preventScroll: true })
    }
    // The announcement is fixed for one showing.
  }, [])

  // The sequence.
  useEffect(() => {
    const root = rootRef.current
    if (!root) return
    const q = <T extends Element = HTMLElement>(selector: string) => root.querySelector<T>(selector)
    const qa = (selector: string) => Array.from(root.querySelectorAll<HTMLElement>(selector))
    const animations: Animation[] = []
    let finished = false
    let cancelled = false
    let frame = 0
    let flight: Animation | null = null

    const finish = () => {
      if (finished || cancelled) return
      finished = true
      doneRef.current()
    }
    const add = (element: Element | null, keyframes: Keyframe[], options: KeyframeAnimationOptions) => {
      if (!element) return null
      const animation = element.animate(keyframes, { fill: 'both', ...options })
      animations.push(animation)
      return animation
    }

    // Skip: stop where it is and fade the whole stage out quickly.
    skipActionRef.current = () => {
      if (finished) return
      animations.forEach(animation => animation.pause())
      const out = root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: reduced ? 160 : 280, easing: EASE.exit, fill: 'forwards' })
      out.finished.then(finish, finish)
    }

    /** The transform that puts the big centred x exactly over the artwork's x. */
    const flightKeyframes = (): Keyframe[] => {
      const x = q('.wc-x'), logo = q('.wc-logo')
      if (!x || !logo) return [{ transform: 'none' }, { transform: 'none' }]
      const from = x.getBoundingClientRect(), box = logo.getBoundingClientRect()
      const targetLeft = box.left + ARTWORK_X.left * box.width, targetTop = box.top + ARTWORK_X.top * box.height
      const scaleX = (ARTWORK_X.width * box.width) / from.width, scaleY = (ARTWORK_X.height * box.height) / from.height
      const dx = targetLeft - from.left, dy = targetTop - from.top
      return [{ transform: 'translate(0, 0) scale(1, 1)' }, { transform: `translate(${dx}px, ${dy}px) scale(${scaleX}, ${scaleY})` }]
    }
    const onResize = () => { if (flight && flight.playState !== 'finished') (flight.effect as KeyframeEffect | null)?.setKeyframes(flightKeyframes()) }

    const run = () => {
      if (cancelled) return
      root.classList.add('is-playing')
      const total = reduced ? REDUCED_MS : FULL_MS
      const progress = add(q('.wc-progress__fill'), [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], { duration: total, easing: 'linear' })
      progress?.finished.then(finish, () => {})

      if (reduced) {
        add(q('.wc-stage'), [{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: EASE.out })
        add(q('.wc-logo'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 100, easing: EASE.out })
        add(q('.wc-title'), [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 200, easing: EASE.out })
        qa('.wc-line').forEach(line => add(line, [{ opacity: 0 }, { opacity: 1 }], { duration: 600, delay: 650, easing: EASE.out }))
        add(root, [{ opacity: 1 }, { opacity: 0 }], { duration: 550, delay: total - 550, easing: EASE.exit, fill: 'forwards' })
        return
      }

      // Stage.
      for (const [selector, direction] of [['.wc-bar--top', -1], ['.wc-bar--bottom', 1]] as const) {
        add(q(selector), [{ transform: `translateY(${direction * 100}%)` }, { transform: 'translateY(0)' }], { duration: 900, easing: EASE.out })
        add(q(selector), [{ transform: 'translateY(0)' }, { transform: `translateY(${direction * 100}%)` }], { duration: 650, delay: 7300, easing: EASE.inOut, fill: 'forwards' })
      }
      add(q('.wc-beam-pivot'), [
        { transform: 'rotate(-38deg)', opacity: 0 },
        { transform: 'rotate(-30deg)', opacity: 0.75, offset: 0.18 },
        { transform: 'rotate(-27deg)', opacity: 0.4, offset: 0.26 },
        { transform: 'rotate(0deg)', opacity: 1 },
      ], { duration: 1300, delay: 200, easing: EASE.sweep })
      // The spotlight narrows and goes out.
      add(q('.wc-beam'), [{ transform: 'scaleX(1)', opacity: 1 }, { transform: 'scaleX(0.18)', opacity: 0 }], { duration: 750, delay: 7150, easing: EASE.inOut, fill: 'forwards' })
      add(q('.wc-carpet'), [{ opacity: 0, transform: 'scale(0.82)' }, { opacity: 1, transform: 'scale(1)' }], { duration: 1400, delay: 700, easing: EASE.out })
      add(q('.wc-carpet'), [{ opacity: 1 }, { opacity: 0 }], { duration: 700, delay: 7250, easing: EASE.exit, fill: 'forwards' })
      add(q('.wc-pool'), [
        { opacity: 0, transform: 'scale(0.5)' },
        { opacity: 1, transform: 'scale(0.75)', offset: 0.45 },
        { opacity: 1, transform: 'scale(0.75)', offset: 0.62 },
        { opacity: 0.85, transform: 'scale(1.35)' },
      ], { duration: 3000, delay: 1000, easing: EASE.inOut })
      add(q('.wc-pool'), [{ opacity: 0.85 }, { opacity: 0 }], { duration: 700, delay: 7200, easing: EASE.exit, fill: 'forwards' })

      // The x forms: two blades slide in along their own strokes and lock.
      add(q('.wc-blade--a'), [{ transform: 'translate(-85%, -85%)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translate(0, 0)', opacity: 1 }], { duration: 650, delay: 1150, easing: EASE.lock })
      add(q('.wc-blade--b'), [{ transform: 'translate(85%, -85%)', opacity: 0 }, { opacity: 1, offset: 0.35 }, { transform: 'translate(0, 0)', opacity: 1 }], { duration: 650, delay: 1280, easing: EASE.lock })
      add(q('.wc-x__inner'), [{ transform: 'scale(1)' }, { transform: 'scale(1.07)', offset: 0.35 }, { transform: 'scale(1)' }], { duration: 460, delay: 1880, easing: EASE.out })
      add(q('.wc-x__glow'), [{ opacity: 0, transform: 'scale(0.6)' }, { opacity: 1, transform: 'scale(1.05)', offset: 0.4 }, { opacity: 0, transform: 'scale(1.3)' }], { duration: 1300, delay: 1800, easing: EASE.out })
      flight = add(q('.wc-x'), flightKeyframes(), { duration: 850, delay: 2450, easing: EASE.inOut })
      add(q('.wc-x__inner'), [{ opacity: 1 }, { opacity: 0 }], { duration: 300, delay: 3550, easing: EASE.exit, fill: 'forwards' })

      // The artwork opens outward from the x.
      add(q('.wc-logo__window--left'), [{ transform: 'translateX(101%)' }, { transform: 'translateX(0)' }], { duration: 650, delay: 3150, easing: EASE.burst })
      add(q('.wc-logo__window--left > .wc-logo__counter'), [{ transform: 'translateX(-101%)' }, { transform: 'translateX(0)' }], { duration: 650, delay: 3150, easing: EASE.burst })
      add(q('.wc-logo__window--right'), [{ transform: 'translateX(-101%)' }, { transform: 'translateX(0)' }], { duration: 1050, delay: 3150, easing: EASE.burst })
      add(q('.wc-logo__window--right > .wc-logo__counter'), [{ transform: 'translateX(101%)' }, { transform: 'translateX(0)' }], { duration: 1050, delay: 3150, easing: EASE.burst })
      qa('.wc-logo__edge').forEach((edge, index) => add(edge, [{ opacity: 0 }, { opacity: 1, offset: 0.15 }, { opacity: 0 }], { duration: index === 0 ? 650 : 1050, delay: 3150, easing: 'ease-out' }))

      // Words and lines.
      qa('.wc-word').forEach((word, index) => add(word, [
        { opacity: 0, transform: 'translateY(0.45em)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 800, delay: 3650 + index * 75, easing: EASE.out }))
      const lineStarts = [4500, 4950, 5800, 6050]
      qa('.wc-line').forEach((line, index) => add(line, [
        { opacity: 0, transform: 'translateY(14px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ], { duration: 750, delay: lineStarts[index] ?? 6050, easing: EASE.out }))

      // The countdown counts up to the days left.
      const number = numberRef.current
      const count = add(number, [{ transform: 'none' }, { transform: 'none' }], { duration: 950, delay: 5050, easing: 'linear' })
      if (number && count && days > 0) {
        const tick = () => {
          const p = count.effect?.getComputedTiming().progress
          const eased = typeof p === 'number' ? 1 - Math.pow(1 - p, 3) : count.playState === 'finished' ? 1 : 0
          number.textContent = String(Math.round(eased * days))
          if (count.playState !== 'finished' && !cancelled) frame = requestAnimationFrame(tick)
        }
        number.textContent = '0'
        frame = requestAnimationFrame(tick)
      }

      // Let go into the app.
      add(q('.wc-content'), [{ opacity: 1, transform: 'translateY(0) scale(1)' }, { opacity: 0, transform: 'translateY(-10px) scale(0.98)' }], { duration: 520, delay: 7250, easing: EASE.exit, fill: 'forwards' })
      add(root, [{ opacity: 1 }, { opacity: 0 }], { duration: 500, delay: 7500, easing: EASE.exit, fill: 'forwards' })
    }

    // Start only once the type and artwork are ready, so the first frames are never empty.
    const img = new Image()
    img.src = LOGO_SRC
    const ready = Promise.all([img.decode().catch(() => {}), document.fonts?.ready.catch(() => {})])
    const timeout = new Promise(resolve => window.setTimeout(resolve, 800))
    let started = false
    const start = () => { if (started) return; started = true; requestAnimationFrame(run) }
    void Promise.race([ready, timeout]).then(start)

    // Hold the sequence while the tab is hidden and pick it up where it was (only what was paused here).
    const heldWhileHidden = new Set<Animation>()
    const onVisibility = () => {
      if (finished) return
      if (document.visibilityState === 'hidden') {
        animations.forEach(animation => { if (animation.playState === 'running') { animation.pause(); heldWhileHidden.add(animation) } })
      } else {
        heldWhileHidden.forEach(animation => animation.play())
        heldWhileHidden.clear()
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    window.addEventListener('resize', onResize)
    return () => {
      cancelled = true
      cancelAnimationFrame(frame)
      document.removeEventListener('visibilitychange', onVisibility)
      window.removeEventListener('resize', onResize)
      animations.forEach(animation => animation.cancel())
      root.classList.remove('is-playing')
    }
    // One showing per mount; remount (key) to replay.
  }, [])

  return <div ref={rootRef} className={`wc${reduced ? ' wc--reduced' : ''}`} role="dialog" aria-modal="true" aria-label="Welcome to TEDxAteneodeManilaU">
    <div className="wc-stage" aria-hidden="true">
      <span className="wc-ambient" />
      <span className="wc-carpet" />
      <span className="wc-pool" />
      <span className="wc-beam-pivot"><span className="wc-beam" /></span>
      <span className="wc-vignette" />
    </div>

    <div className="wc-content" aria-hidden="true">
      <div className="wc-logo">
        {(['left', 'right'] as const).map(side => <span key={side} className={`wc-logo__half wc-logo__half--${side}`}>
          <span className={`wc-logo__window wc-logo__window--${side}`}>
            <span className="wc-logo__counter"><img className="wc-logo__img" src={LOGO_SRC} width={2087} height={322} alt="" draggable={false} /></span>
            <span className="wc-logo__edge" />
          </span>
        </span>)}
      </div>
      <p className="wc-title">
        {titleWords.flatMap(word => [<span key={word} className="wc-word">{word}</span>, ' '])}
        {firstName && <br />}
        {firstName && <span className="wc-word wc-word--name">{firstName}<span className="wc-red">.</span></span>}
      </p>
      {roleLine.length > 0 && <p className="wc-line wc-meta">
        {roleLine.map((part, index) => <span key={part + index} className="wc-meta__part">{index > 0 && <span className="wc-dot" />}{part}</span>)}
      </p>}
      {days >= 0 && <p className="wc-line wc-count">
        {days > 0
          ? <><span ref={numberRef} className="wc-count__number" style={{ minWidth: `${String(days).length}ch` }}>{days}</span><span className="wc-count__label">{countLabel}</span></>
          : <span className="wc-count__label">It's event day.</span>}
      </p>}
      <p className="wc-line wc-tag">Ideas worth spreading.</p>
      <p className="wc-line wc-tag wc-tag--quiet">Let's build the stage together.</p>
    </div>

    <div className="wc-x" aria-hidden="true">
      <span className="wc-x__glow" />
      <span className="wc-x__inner">
        <svg className="wc-blade wc-blade--a" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="0,0 34,0 100,100 66,100" /></svg>
        <svg className="wc-blade wc-blade--b" viewBox="0 0 100 100" preserveAspectRatio="none"><polygon points="66,0 100,0 34,100 0,100" /></svg>
      </span>
    </div>

    <span className="wc-bar wc-bar--top" aria-hidden="true" />
    <span className="wc-bar wc-bar--bottom" aria-hidden="true"><span className="wc-progress"><span className="wc-progress__fill" /></span></span>

    <button ref={skipRef} type="button" className="wc-skip" onClick={() => skipActionRef.current()}>
      Skip intro<ArrowRight aria-hidden="true" size={16} strokeWidth={2} />
    </button>
    <p className="wc-sr" aria-live="polite">{announcement}</p>
  </div>
}
