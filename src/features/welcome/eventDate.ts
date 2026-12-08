// Event-day countdown, kept apart from the welcome cinematic so the header chip and sign-in page
// don't pull the cinematic into the first download.
export const EVENT_DAY = { year: 2027, month: 4, day: 17 }
export const EVENT_LABEL = 'April 17, 2027'

/** Whole days from the local calendar day of `today` to April 17, 2027 (negative after the event). */
export function daysUntilEvent(today: Date = new Date()): number {
  const from = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate())
  const to = Date.UTC(EVENT_DAY.year, EVENT_DAY.month - 1, EVENT_DAY.day)
  return Math.round((to - from) / 86_400_000)
}
