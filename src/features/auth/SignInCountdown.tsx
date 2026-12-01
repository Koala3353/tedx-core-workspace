import { useEffect, useState } from 'react'
import { daysUntilEvent } from '../welcome/WelcomeCinematic'

/*
 * The sign-in countdown. The day count is the app's one helper (daysUntilEvent), so the stage and
 * the app always agree. Hours, minutes and seconds count down to the next midnight, the moment the
 * day count drops by one. Digits roll on the spring token; under reduced motion they just change.
 */

const DIGITS = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]

function RollingNumber({ value, length }: { value: number; length: number }) {
  const text = String(Math.max(0, value)).padStart(length, '0')
  return <span className="si-num">{[...text].map((digit, index) => <span className="si-dg" key={index}>
    <span style={{ transform: `translateY(${-Number(digit)}em)` }}>{DIGITS.map(d => <b key={d}>{d}</b>)}</span>
  </span>)}</span>
}

function untilMidnight(now: number): { h: number; m: number; s: number } {
  const next = new Date(now)
  next.setHours(24, 0, 0, 0)
  let left = Math.max(0, Math.floor((next.getTime() - now) / 1000))
  const h = Math.floor(left / 3600); left -= h * 3600
  const m = Math.floor(left / 60)
  return { h, m, s: left - m * 60 }
}

export function SignInCountdown() {
  // Starts at zero so the digits roll up into place once, then tick every second while visible.
  const [now, setNow] = useState<number | null>(null)
  useEffect(() => {
    const frame = requestAnimationFrame(() => requestAnimationFrame(() => setNow(Date.now())))
    const tick = () => { if (document.visibilityState === 'visible') setNow(Date.now()) }
    const timer = window.setInterval(tick, 1000)
    document.addEventListener('visibilitychange', tick)
    return () => { cancelAnimationFrame(frame); window.clearInterval(timer); document.removeEventListener('visibilitychange', tick) }
  }, [])
  const days = daysUntilEvent(now === null ? new Date() : new Date(now))
  const clock = now === null ? { h: 0, m: 0, s: 0 } : untilMidnight(now)

  if (days < 0) return <div className="si-count"><p className="si-kicker">Thank you for making it happen</p><p className="si-date">Saturday, 17 April 2027</p></div>
  if (days === 0) return <div className="si-count"><p className="si-today">Today is event day</p><p className="si-date">Saturday, 17 April 2027, in Manila</p></div>

  return <div className="si-count">
    <p className="si-kicker">Event day in</p>
    <div className="si-days" aria-hidden="true">
      <RollingNumber value={now === null ? 0 : days} length={String(days).length} />
      <span className="si-lab">{days === 1 ? 'Day' : 'Days'}</span>
    </div>
    <div className="si-hms" aria-hidden="true">
      <span className="si-u"><RollingNumber value={clock.h} length={2} /><span className="si-lab">Hours</span></span>
      <span className="si-sep"><i /><i /></span>
      <span className="si-u"><RollingNumber value={clock.m} length={2} /><span className="si-lab">Min</span></span>
      <span className="si-sep"><i /><i /></span>
      <span className="si-u"><RollingNumber value={clock.s} length={2} /><span className="si-lab">Sec</span></span>
    </div>
    <p className="visually-hidden">{days} {days === 1 ? 'day' : 'days'} until event day, Saturday 17 April 2027.</p>
    <p className="si-date" aria-hidden="true">Saturday, 17 April 2027, in Manila</p>
  </div>
}

/** Google's four-colour G, drawn from its published paths. */
export function GoogleG() {
  return <svg viewBox="0 0 48 48" aria-hidden="true" focusable="false">
    <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
    <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
    <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
    <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
  </svg>
}
