import { useEffect, useState } from 'react'
import { CalendarCheck } from 'lucide-react'
import { eventDay } from '../features/timeline/dates'
import { daysUntilEvent } from '../features/welcome/WelcomeCinematic'
import { eventName } from './TedxLockup'
import './countdown.css'

const eventLabel = new Intl.DateTimeFormat('en', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC' }).format(new Date(eventDay + 'T00:00:00Z'))

/** The one shared day count (header chip, Today, sign-in and the welcome all agree). */
const daysToEvent = () => daysUntilEvent()

function useDaysToEvent() {
  const [days, setDays] = useState(daysToEvent)
  useEffect(() => {
    const timer = window.setInterval(() => setDays(daysToEvent()), 60 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])
  return days
}

/** Compact header chip: "142 days to go". Hidden after the event. */
export function CountdownChip({ className = '' }: { className?: string }) {
  const days = useDaysToEvent()
  if (days < 0) return null
  return <span className={`countdown-mini ${className}`.trim()} title={`${eventName} · ${eventLabel}`}>
    <span className="countdown-mini__dot" aria-hidden="true" />
    <span>{days === 0 ? 'Event day' : <><span className="numeric">{days}</span> {days === 1 ? 'day' : 'days'} to go</>}<span className="visually-hidden"> until {eventName} on {eventLabel}</span></span>
  </span>
}

export function Countdown({ variant = 'sidebar' }: { variant?: 'sidebar' | 'hero' | 'overview' }) {
  const days = useDaysToEvent()
  const className = `countdown countdown--${variant === 'sidebar' ? 'sidebar' : 'hero'}${variant === 'overview' ? ' countdown--overview' : ''}`
  const date = <time dateTime={eventDay}>{eventLabel}</time>
  if (days < 0) return variant === 'sidebar' ? null : <div className={className}><p className="countdown__caption">Thank you for making <strong>{eventName}</strong> happen · {date}</p></div>
  if (days === 0) return <div className={className}><span className="countdown-chip"><CalendarCheck className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Event day</span><p className="countdown__caption"><strong>{eventName}</strong> · {date}</p></div>
  // One accessible name for the whole block, so the number is never read (or copied) twice.
  return <div className={className} role="group" aria-label={`${days} ${days === 1 ? 'day' : 'days'} to ${eventName}, ${eventLabel}`}>
    <span className="countdown__number numeric" aria-hidden="true">{days}</span>
    <p className="countdown__caption" aria-hidden="true">{days === 1 ? 'day' : 'days'} to <strong>{eventName}</strong> · {date}</p>
  </div>
}
