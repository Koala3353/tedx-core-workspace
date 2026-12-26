import type { Insights } from './api'
import { addDays, labelDay, weekStart } from '../war-room/model'

/** The finding of each chart in one sentence, worked out from the numbers. */
export const many = (n: number, one: string, more = one + 's') => `${n.toLocaleString('en-PH')} ${n === 1 ? one : more}`
const names = (list: string[]) => list.length < 2 ? list[0] ?? '' : list.slice(0, -1).join(', ') + ' and ' + list.at(-1)
export const nameOf = (v: Insights, id: string) => v.units.find(u => u.id === id)?.name ?? 'Another committee'
const total = <T,>(rows: T[], pick: (row: T) => number) => rows.reduce((sum, row) => sum + pick(row), 0)

export function sums(v: Insights) {
  const c = v.committees
  return {
    late: total(c, x => x.late), open: total(c, x => x.open), done: total(c, x => x.done), stuck: total(c, x => x.stuck),
    unassigned: total(c, x => x.unassigned), undated: total(c, x => x.undated), soon: total(c, x => x.soon),
    waiting: total(v.waiting, x => x.fresh + x.week + x.old), oldest: Math.max(0, ...v.waiting.map(x => x.oldestDays)),
  }
}

export function sayCommittees(v: Insights): string {
  const late = v.committees.filter(c => c.late).sort((a, b) => b.late - a.late || b.late / b.open - a.late / a.open)
  const s = sums(v)
  if (late.length) return `${nameOf(v, late[0].unitId)} is furthest behind with ${late[0].late} of its ${many(late[0].open, 'open task')} past the due date${late.length > 1 ? `, and ${many(late.length - 1, 'other committee has', 'other committees have')} late work too` : ', and no other committee is late'}.`
  const busiest = [...v.committees].sort((a, b) => b.open - a.open)[0]
  return s.open ? `No committee is late right now. ${nameOf(v, busiest.unitId)} has the most left to do, with ${many(busiest.open, 'open task')} out of ${s.open}.` : `All ${many(s.done, 'task is', 'tasks are')} done.`
}

export function sayOne(v: Insights): string {
  const s = sums(v)
  if (!s.open) return `All ${many(s.done, 'task is', 'tasks are')} done.`
  if (s.late) return `${s.late} of ${many(s.open, 'open task')} ${s.late === 1 ? 'is' : 'are'} past the due date.`
  return s.undated ? `Nothing is late, but ${s.undated} of ${many(s.open, 'open task')} ${s.undated === 1 ? 'has' : 'have'} no due date yet.` : `Nothing is late among ${many(s.open, 'open task')}.`
}

export function sayFlow(v: Insights): string {
  const added = total(v.flow, x => x.added), finished = total(v.flow, x => x.finished), gap = added - finished
  const period = `In ${v.weeks === 1 ? 'the last week' : `the last ${v.weeks} weeks`}, ${many(added, 'task was', 'tasks were')} added and ${finished} finished`
  return gap > 0 ? `${period}, which made the list ${gap} longer.` : gap < 0 ? `${period}, which made the list ${-gap} shorter.` : `${period}, and the list stayed the same length.`
}

export function sayDue(v: Insights): string {
  const weeks = new Map<string, number>()
  for (const d of v.due) if (d.week !== 'late' && d.week !== 'after') weeks.set(d.week, (weeks.get(d.week) ?? 0) + d.n)
  const undated = sums(v).undated
  const missing = undated ? ` ${many(undated, 'open task has', 'open tasks have')} no due date and cannot show up here.` : ''
  const peak = Math.max(0, ...weeks.values())
  if (!peak) return `Nothing is due between now and the event.${missing}`
  const top = [...weeks].filter(([, n]) => n === peak).map(([w]) => w).sort()
  if (top.length > 2) return `Deadlines are spread out, with at most ${peak} in any one week.${missing}`
  const lead = v.due.filter(d => d.week === top[0]).sort((a, b) => b.n - a.n)[0]
  const mostly = v.committees.length > 1 && top.length === 1 && lead.n > 1 && lead.n / peak >= .5 ? `, ${lead.n === peak ? 'all' : lead.n} from ${nameOf(v, lead.unitId)}` : ''
  return `The busiest ${top.length === 1 ? 'week starts' : 'weeks start'} ${names(top.map(w => labelDay(w)))}, with ${many(peak, 'deadline')}${top.length > 1 ? ' each' : ''}${mostly}.${missing}`
}

export const waitingName = { task: 'Tasks to check', deliverable: 'Deliverables to accept', ask: 'Requests and handovers' } as const
const waitingThing = { task: 'a task to check', deliverable: 'a deliverable to accept', ask: 'a request or handover' } as const
export function sayWaiting(v: Insights): string {
  const s = sums(v), oldest = [...v.waiting].sort((a, b) => b.oldestDays - a.oldestDays)[0], old = total(v.waiting, x => x.old)
  if (!oldest) return ''
  if (s.oldest < 1) return `${many(s.waiting, 'item is', 'items are')} waiting, all sent in the last day.`
  return `${many(s.waiting, 'item is', 'items are')} waiting, and the oldest is ${waitingThing[oldest.kind]} from ${many(oldest.oldestDays, 'day')} ago${old > 1 ? `. ${old} have waited more than a week` : ''}.`
}

export function sayAnswers(v: Insights): string {
  const quick = total(v.answers, x => x.quick), slow = total(v.answers, x => x.slow), waiting = total(v.answers, x => x.waiting), answered = quick + slow
  const slowest = [...v.answers].filter(x => x.slow).sort((a, b) => b.slow - a.slow)[0]
  const start = answered ? `${quick} of ${many(answered, 'answer')} came within 3 days` : 'Nothing has been answered in this period'
  return `${start}${waiting ? `, and ${many(waiting, 'request is', 'requests are')} still waiting` : ''}.${slowest && v.answers.length > 1 ? ` ${nameOf(v, slowest.unitId)} was late the most often.` : ''}`
}

export function sayPeople(v: Insights): string {
  const assigned = total(v.people, p => p.open), idle = v.people.filter(p => !p.open).length, top = v.people[0]
  const rest = idle ? idle === 1 ? ', while 1 person has none' : `, while ${idle} people have none` : ', and everyone has at least one'
  return `${top.name} has the most, with ${top.open} of the ${many(assigned, 'assigned task')}${v.people.length > 1 ? rest : ''}.`
}

export function sayReach(v: Insights): string {
  const { people, signedIn, reminders } = v.reach, away = people - signedIn
  const first = away ? `${many(away, 'person has', 'people have')} not signed in yet and cannot see any of this` : `All ${people} people have signed in`
  if (reminders === null) return first + '.'
  const quiet = people - reminders
  return `${first}, ${away ? 'and' : quiet ? 'but' : 'and'} ${quiet ? `${many(quiet, 'person gets', 'people get')} no reminders outside the portal` : 'everyone gets reminders outside the portal'}.`
}

export const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
const hour = (h: number) => h % 24 === 0 ? '12 AM' : h === 12 ? '12 PM' : h < 12 ? `${h} AM` : `${h - 12} PM`
export const blocks = Array.from({ length: 8 }, (_, i) => ({ key: String(i), short: hour(i * 3), label: `${hour(i * 3)} to ${hour(i * 3 + 3)}` }))
export function sayUsage(cells: { day: number; block: number; n: number }[]): string {
  const top = [...cells].sort((a, b) => b.n - a.n)[0]
  const sum = total(cells, c => c.n)
  return top ? `${days[top.day - 1]} from ${blocks[top.block].label} is the busiest time, with ${top.n} of ${many(sum, 'saved change')}.` : ''
}

/** Mondays from this week to the week of the event. */
export function weeksUntilEvent(v: Insights): string[] {
  const out: string[] = [], last = weekStart(v.eventOn && v.eventOn >= v.today ? v.eventOn : addDays(v.today, 7 * 11))
  for (let w = weekStart(v.today); w <= last && out.length < 40; w = addDays(w, 7)) out.push(w)
  return out
}
