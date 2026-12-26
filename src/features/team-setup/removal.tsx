import { CalendarClock, History, ListTodo, RotateCcw, UserX } from 'lucide-react'
import type { RemovalFailure, RemovalPreview, RemovedMember } from './api'

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name

export const removalFailureText: Record<RemovalFailure, string> = {
  not_deployed: "Removing people isn't switched on yet because the database update is pending.",
  denied: "Your role can't remove people from the team.",
  not_allowed: 'Only a full admin can remove someone who holds a head or leadership position.',
  blocked: 'They still have something to hand over first. Open their sheet again to see what.',
  stale: 'Someone changed this person a moment ago. Open their sheet again and try once more.',
  not_on_roster: "They're no longer on this term's roster.",
  not_removed: "They're already back on the team.",
  invalid: "That didn't work. Refresh the page and try again.",
  unavailable: "Couldn't reach the workspace. Check your connection and try again.",
}

const blockerText = (kind: string, title: string) => kind === 'request_contact'
  ? `They're the contact for "${title}". Pick a new contact in Phases and statuses first.`
  : kind === 'reviewer' ? `They review "${title}". Hand that review to someone else first.`
    : `"${title}" still needs them. Hand it over first.`

/** Why this person can't be removed right now, in plain words. Empty when they can be. */
export function removalBlockers(p: RemovalPreview): string[] {
  if (p.canRemove) return []
  const out: string[] = []
  if (p.removed) out.push(`${firstName(p.name)} is already off the team. Restore them from Removed.`)
  if (p.self) out.push("You can't remove yourself. Ask another admin to do it.")
  if (p.needsFullAdmin) out.push('Only a full admin can remove someone who holds a head or leadership position.')
  for (const b of p.blockers) out.push(blockerText(b.kind, b.title))
  if (!out.length) out.push("They can't be removed right now. The term may have ended.")
  return out
}

/** The plain summary shown in the confirm sheet: what they lose, what happens to their work, what stays. */
export function RemovalSummary({ preview: p }: { preview: RemovalPreview }) {
  const first = firstName(p.name)
  const tasks = p.work.filter(w => w.kind === 'task')
  const deliverables = p.work.filter(w => w.kind === 'deliverable')
  const openTasks = Math.max(p.openTasks, tasks.length)
  const openDeliverables = Math.max(p.openDeliverables, deliverables.length)
  const committees = [...new Set(p.work.map(w => w.committee).filter((c): c is string => !!c))]
  const heads = committees.length === 1 ? `the ${committees[0]} head` : 'their committee heads'
  const positions = p.positions.map(pos => pos.roleName)
  const shown = p.work.slice(0, 3)
  return <div className="ts-removal">
    <ul className="ts-removal__list">
      <li><UserX aria-hidden="true" /><span>{first} can't sign in or see the workspace from today.{positions.length ? ` Their position ends: ${positions.join(', ')}.` : ''}</span></li>
      <li><ListTodo aria-hidden="true" /><span>{openTasks || openDeliverables
        ? `${[openTasks ? `${openTasks} open task${openTasks === 1 ? '' : 's'}` : null, openDeliverables ? `${openDeliverables} deliverable${openDeliverables === 1 ? '' : 's'}` : null].filter(Boolean).join(' and ')} stay where they are, flagged so ${heads} can hand ${openTasks + openDeliverables === 1 ? 'it' : 'them'} to someone else.`
        : `${first} has no open tasks or deliverables.`}</span></li>
      <li><History aria-hidden="true" /><span>Their updates, files and history stay.</span></li>
      <li><RotateCcw aria-hidden="true" /><span>You can bring {first} back any time from People and roles, under Removed.</span></li>
    </ul>
    {shown.length ? <div className="ts-removal__work">
      <p className="ts-removal__work-title">Work to hand on</p>
      <ul>{shown.map(w => <li key={w.id}>{w.title}{w.committee ? <span className="ts-muted"> · {w.committee}</span> : null}</li>)}</ul>
      {p.work.length > shown.length ? <p className="ts-muted">And {p.work.length - shown.length} more.</p> : null}
    </div> : null}
  </div>
}

/** One line under a removed person's name: when, by whom, why. */
export function removedMeta(m: RemovedMember, ago: (iso: string) => string) {
  return [`Removed ${ago(m.removedAt)}${m.removedByName ? ` by ${m.removedByName}` : ''}`, m.reason].filter(Boolean).join(' · ')
}

export function RestoreSummary({ member: m }: { member: RemovedMember }) {
  const first = firstName(m.name)
  return <ul className="ts-removal__list">
    <li><RotateCcw aria-hidden="true" /><span>{first} can sign in again today.</span></li>
    <li><CalendarClock aria-hidden="true" /><span>{m.positions.length ? `They get back ${m.positions.join(', ')} if no one else has taken it.` : 'They come back as a committee member.'}</span></li>
    {m.work.length ? <li><ListTodo aria-hidden="true" /><span>{m.work.length} open item{m.work.length === 1 ? ' is' : 's are'} still waiting for a new owner. Their heads can give {m.work.length === 1 ? 'it' : 'them'} back.</span></li> : null}
  </ul>
}
