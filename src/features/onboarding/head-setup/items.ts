import { CalendarPlus, Link2, ListTodo, Package, Users, type LucideIcon } from 'lucide-react'
import type { CommitteeSetup, SetupItem, SetupItemKey } from './api'

/** Wording, icon and the place to fix each checklist item. Server wording for the tasks: committee_setup_copy. */
export type ItemCopy = { icon: LucideIcon; title: string; todo: (unit: CommitteeSetup, item: SetupItem) => string; href: (unit: CommitteeSetup) => string; action: string }

const page = (unit: CommitteeSetup) => '/team/committees/' + encodeURIComponent(unit.code)
const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`

export const itemCopy: Record<SetupItemKey, ItemCopy> = {
  members: {
    icon: Users, title: 'Check your member list', action: 'Open the committee page', href: page,
    todo: unit => `No members are listed in ${unit.name} besides its heads yet. A PM adds people, so message one with your list.`,
  },
  links: {
    icon: Link2, title: "Add your committee's links", action: 'Add links', href: page,
    todo: () => 'Your Drive folder, sheets and forms, one tap away for members.',
  },
  meeting: {
    icon: CalendarPlus, title: 'Put your first meeting on the calendar', action: 'Open the calendar', href: () => '/calendar',
    todo: () => 'Members see it on Today and get a reminder.',
  },
  deliverable: {
    icon: Package, title: 'Plan your first deliverable', action: 'Open deliverables', href: () => '/deliverables',
    todo: () => 'Something your committee owns, with a due date, so it shows on the timeline.',
  },
  member_tasks: {
    icon: ListTodo, title: 'Give each member a first task', action: 'Create a task', href: () => '/tasks?new=1',
    todo: (_unit, item) => item.total ? `${item.count ?? 0} of ${plural(item.total, 'member has', 'members have')} one so far.`
      : 'Once your members sign in, give each of them something to start on.',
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

/** "Solo" or "Shared with Pia" / "Shared with 2 heads", from the caller's point of view. */
export function ownershipLabel(unit: CommitteeSetup, myId: string | null): string {
  if (unit.mode === 'solo') return 'Solo'
  const others = unit.heads.filter(h => h.id !== myId)
  if (others.length === 1) return 'Shared with ' + firstName(others[0].name)
  return `Shared with ${others.length} heads`
}

/** Spoken and shown progress, e.g. "3 of 5 done". */
export function progressLabel(unit: CommitteeSetup): string { return `${unit.done} of ${unit.total} done` }
