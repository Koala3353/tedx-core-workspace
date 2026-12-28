import type { ReactNode } from 'react'
import { eventName, licenseLine } from '../../components/TedxLockup'
import { daysUntilEvent, EVENT_DAY } from '../welcome/eventDate'
import './signin.css'

const LOGO_ON_DARK = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`
const weekdays = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

/** One month as weeks starting on Monday. Null cells pad the first week. */
function monthCells(year: number, month: number): (number | null)[] {
  const lead = (new Date(year, month, 1).getDay() + 6) % 7
  const length = new Date(year, month + 1, 0).getDate()
  return [...Array<null>(lead).fill(null), ...Array.from({ length }, (_, i) => i + 1)]
}

/**
 * The wall calendar on laptops: this month to the event month, with the days gone crossed off, today
 * ringed and event day in red. The sentence above it says the same thing, so the grid is decoration
 * to a screen reader.
 */
function WallCalendar() {
  const today = new Date()
  const days = daysUntilEvent(today)
  const months: { year: number; month: number }[] = []
  for (let at = new Date(today.getFullYear(), today.getMonth(), 1); at <= new Date(EVENT_DAY.year, EVENT_DAY.month - 1, 1) && months.length < 6; at = new Date(at.getFullYear(), at.getMonth() + 1, 1)) {
    months.push({ year: at.getFullYear(), month: at.getMonth() })
  }
  return <aside className="si-wall">
    <p className="si-wall__count">{days > 1 ? <><strong>{days} days</strong> until event day</> : days === 1 ? <><strong>One day</strong> until event day</>
      : days === 0 ? <strong>Today is event day</strong> : <strong>Thank you for making it happen</strong>}</p>
    <p className="si-wall__date">Saturday, 17 April 2027</p>
    {days >= 0 ? <div className="si-months" data-count={months.length} aria-hidden="true">{months.map(({ year, month }) => <section key={`${year}-${month}`}>
      <h2>{new Date(year, month, 1).toLocaleDateString('en-GB', { month: 'long' })}</h2>
      <div className="si-month">
        {weekdays.map((day, i) => <span className="si-wd" key={'w' + i}>{day}</span>)}
        {monthCells(year, month).map((day, i) => {
          if (!day) return <span key={i} />
          const isEvent = year === EVENT_DAY.year && month === EVENT_DAY.month - 1 && day === EVENT_DAY.day
          const at = new Date(year, month, day), start = new Date(today.getFullYear(), today.getMonth(), today.getDate())
          const state = isEvent ? 'event' : at < start ? 'gone' : at.getTime() === start.getTime() ? 'today' : month === EVENT_DAY.month - 1 && day > EVENT_DAY.day ? 'after' : undefined
          return <span className="si-day" data-state={state} key={i}>{day}</span>
        })}
      </div>
    </section>)}</div> : null}
  </aside>
}

/** The page around every signed-out screen: the logo, one column of content, and the calendar on laptops. */
export function SignInFrame({ children }: { children: ReactNode }) {
  const days = daysUntilEvent()
  return <div className="signin stage">
    <div className="si-side">
      <header className="si-top">
        <img className="si-logo" src={LOGO_ON_DARK} width={2087} height={322} alt={`${eventName}, x = independently organized TED event`} />
        {days >= 0 ? <p className="si-left">{days === 0 ? 'Today is event day' : days === 1 ? 'One day until event day' : `${days} days until 17 April`}</p> : null}
      </header>
      <main className="si-main">{children}</main>
      <p className="si-foot">{licenseLine}</p>
    </div>
    <WallCalendar />
  </div>
}
