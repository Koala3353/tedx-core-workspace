import { CalendarPlus, Link2, ListTodo, Package, Users, type LucideIcon } from 'lucide-react'
import type { CommitteeSetup, SetupItem, SetupItemKey } from './api'

/** Wording, icon and the place to fix each checklist item. Server wording for the tasks: committee_setup_copy. */
export type ItemCopy = { icon: LucideIcon; title: string; todo: (unit: CommitteeSetup, item: SetupItem) => string; href: (unit: CommitteeSetup) => string; action: string }

const page = (unit: CommitteeSetup) => '/team/committees/' + encodeURIComponent(unit.code)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const itemCopy: Record<SetupItemKey, ItemCopy> = {
  members: {
    icon: Users, title: 'Check your member list', action: 'Open the committee page', href: page,
    todo: unit => `No members are listed in ${unit.name} besides its heads yet, so ask a project manager to add them.`,
  },
  links: {
    icon: Link2, title: "Add your committee's links", action: 'Add links', href: page,
    todo: () => 'Your members can then open your Drive folder, sheets and forms from here.',
  },
  meeting: {
    icon: CalendarPlus, title: 'Put your first meeting on the calendar', action: 'Open the calendar', href: () => '/calendar',
    todo: () => 'After it\'s on the calendar, members see it on Today and get a reminder.',
  },
  deliverable: {
    icon: Package, title: 'Plan your first deliverable', action: 'Open deliverables', href: () => '/deliverables',
    todo: () => 'Pick something your committee owns and give it a due date. It then shows on the timeline.',
  },
  member_tasks: {
    icon: ListTodo, title: 'Give each member a first task', action: 'Create a task', href: () => '/tasks?new=1',
    todo: (_unit, item) => item.total ? `${item.count ?? 0} of ${plural(item.total, 'member has', 'members have')} one so far.`
      : 'As your members sign in, give each of them something to start on.',
  },
}

const dayFormat = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', day: 'numeric', month: 'short' })
export function shortDate(value: string | null): string | null {
  if (!value) return null
  const at = new Date(value)
  return Number.isNaN(at.getTime()) ? null : dayFormat.format(at)
}

/** "Done by Pia Tuazon, 28 Nov" (who did it matters most when several heads share the list). */
export function doneLine(item: SetupItem): string {
  const when = shortDate(item.doneAt)
  if (item.doneBy) return `Done by ${item.doneBy}${when ? ', ' + when : ''}`
  return when ? `Done ${when}` : 'Done'
}

export function firstName(name: string): string { return name.trim().split(/\s+/)[0] || name }

/** "Kai", "Kai and Pia", "Kai, Pia and Migs" (first names, "you" for the viewer, you first). */
export function namesWithYou(people: readonly { id: string; name: string }[], myId: string | null): string {
  const names = [...people].sort((a, b) => Number(b.id === myId) - Number(a.id === myId)).map(p => p.id === myId ? 'you' : firstName(p.name))
  if (names.length <= 1) return names[0] ?? ''
  return names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}

/** "Solo" or "Shared with Pia" / "Shared with Pia and Trisha", from the caller's point of view. */
export function ownershipLabel(unit: CommitteeSetup, myId: string | null): string {
  if (unit.mode === 'solo') return 'Solo'
  const others = unit.heads.filter(h => h.id !== myId)
  if (others.length > 3) return `Shared with ${others.length} heads`
  return 'Shared with ' + namesWithYou(others, null)
}

/**
 * "Task with you and Pia": everyone on the item's task (assignee, then collaborators), shown when it
 * isn't simply every head (for example a co-head who hasn't signed in yet isn't on it).
 */
export function taskPeopleLabel(unit: CommitteeSetup, item: SetupItem, myId: string | null): string | null {
  if (!item.people.length) return null
  const on = new Set(item.people.map(p => p.id))
  if (unit.heads.length === on.size && unit.heads.every(h => on.has(h.id))) return null
  return 'Task with ' + namesWithYou(item.people, myId)
}

/** Heads still to sign in: "Madi and Trisha haven't signed in yet." */
export function notSignedInLine(unit: CommitteeSetup): string | null {
  const waiting = unit.heads.filter(h => !h.signedIn)
  if (!waiting.length) return null
  return `${namesWithYou(waiting, null)} ${waiting.length === 1 ? "hasn't" : "haven't"} signed in yet, but they join the shared tasks once they do.`
}

/** Spoken and shown progress, e.g. "3 of 5 done". */
export function progressLabel(unit: CommitteeSetup): string { return `${unit.done} of ${unit.total} done` }
