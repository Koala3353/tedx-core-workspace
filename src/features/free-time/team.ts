import type { Away, TeamPerson } from './api'

const dayMs = 86_400_000
const utc = (date: string) => Date.parse(date + 'T00:00:00Z')
export const plusDays = (date: string, days: number) => new Date(utc(date) + days * dayMs).toISOString().slice(0, 10)
/** 1 for Monday to 7 for Sunday. */
export const weekday = (date: string) => (new Date(utc(date)).getUTCDay() + 6) % 7 + 1
export const mondayOf = (date: string) => plusDays(date, 1 - weekday(date))
export const awayOn = (person: { away: Away[] }, date: string) => person.away.find(a => a.from <= date && date <= a.to)

type Person = Pick<TeamPerson, 'memberId' | 'name' | 'blocks' | 'away'>
/** Why someone can't make it at that time, or null when they are free. */
export function clash(person: Person, date: string, start: number, end: number): 'class' | 'exams' | 'away' | null {
  const off = awayOn(person, date)
  if (off) return off.kind
  const day = weekday(date)
  return person.blocks.some(b => b.day === day && b.start < end && b.end > start) ? 'class' : null
}
export type Slot = { date: string; start: number; free: number }
/** Every start time in a week, with how many people can make the whole meeting. */
export function weekSlots(people: Person[], monday: string, length: number, from: number, to: number, days = 6, step = 30): Slot[] {
  const out: Slot[] = []
  for (let d = 0; d < days; d++) for (let start = from; start + length <= to; start += step) {
    const date = plusDays(monday, d)
    out.push({ date, start, free: people.filter(p => !clash(p, date, start, start + length)).length })
  }
  return out
}
/** The best few times, spread over different days, keeping to 9 AM to 7 PM and out of the past. */
export function bestTimes(slots: Slot[], length: number, after: string, count = 3): Slot[] {
  const pool = slots.filter(s => s.date > after && s.start >= 540 && s.start + length <= 1140 && weekday(s.date) < 6 && s.free > 0)
    // With the same turnout, late afternoon suits students best because most classes are over.
    .sort((a, b) => b.free - a.free || Math.abs(a.start - 990) - Math.abs(b.start - 990) || a.date.localeCompare(b.date))
  const out: Slot[] = []
  for (const slot of pool) { if (out.length === count) break; if (!out.some(s => s.date === slot.date)) out.push(slot) }
  return out
}
