import type { BoardPerson, BoardUnit } from '../committee-pages/board'
import type { PersonOption } from '../people/peopleOptions'

/*
 * Who a person should ask, in one place, so every "Ask X" in the app follows the same rules:
 *  - Never the viewer. A head is never told to ask themselves.
 *  - A committee: its heads, then its main and backup contacts (people who are still on the team:
 *    the board and people options only list active members).
 *  - If the viewer leads that committee, or nobody else is listed for it: the project managers
 *    (people options, tier 'leadership'), never including the viewer. A PM gets the other PMs.
 *  - Every person comes with a Message link: their contact sheet in People (Messenger, Telegram,
 *    email), which works whatever they chose to share.
 */

export type AskRole = 'head' | 'co-head' | 'contact' | 'pm'
export type AskPerson = { id: string; name: string; role: AskRole; unit: BoardUnit | null }
/** Who to ask about a committee, from the viewer's point of view. */
export type AskAnswer = {
  people: AskPerson[]
  /** The viewer is a head or contact of this committee themselves. */
  viewerLeads: boolean
  /** The answer fell back to the project managers. */
  viaPm: boolean
}

export const firstName = (name: string) => name.trim().split(/\s+/)[0] || name

/** The person's contact sheet in People: Messenger, Telegram and email, whatever they share. */
export const messageHref = (person: { id: string }) => '/people?contact=' + encodeURIComponent(person.id)

/** "Head", "Co-head", "Main contact", "Project manager". */
export function askRoleLabel(person: AskPerson, unit?: BoardUnit | null): string {
  const of = unit ?? person.unit
  switch (person.role) {
    case 'head': return of ? `Head of ${of.name}` : 'Committee head'
    case 'co-head': return of ? `Also heads ${of.name}` : 'Co-head'
    case 'contact': return of ? `Main contact for ${of.name}` : 'Main contact'
    default: return 'Project manager'
  }
}

const leads = (unit: BoardUnit): BoardPerson[] => unit.people.filter(p => p.role !== 'member')

/** The project managers the viewer can ask (never the viewer), from people options. */
export function projectManagers(options: readonly PersonOption[] | null | undefined, viewerId: string | null): AskPerson[] {
  return (options ?? []).filter(p => p.tier === 'leadership' && p.memberId !== viewerId)
    .map(p => ({ id: p.memberId, name: p.name, role: 'pm' as const, unit: null }))
}

/**
 * Who to ask about `unit`. Heads first, then contacts, never the viewer. When the viewer leads the
 * committee, their co-heads come first (as "co-head"), then the PMs. When no one else is listed, the PMs.
 */
export function askFor(unit: BoardUnit | null, viewerId: string | null, pms: readonly AskPerson[]): AskAnswer {
  if (!unit) return { people: [...pms], viewerLeads: false, viaPm: pms.length > 0 }
  const all = leads(unit)
  const viewerLeads = all.some(p => p.id === viewerId)
  const others = all.filter(p => p.id !== viewerId)
  const heads = others.filter(p => p.role === 'head')
  const picked = heads.length ? heads : others
  const people: AskPerson[] = picked.map(p => ({ id: p.id, name: p.name, unit, role: p.role === 'head' ? (viewerLeads ? 'co-head' : 'head') : 'contact' }))
  if (people.length && !viewerLeads) return { people, viewerLeads, viaPm: false }
  // The viewer leads it (co-heads first, then PMs) or no one else is listed (PMs).
  const extra = pms.filter(p => !people.some(x => x.id === p.id))
  return { people: [...people, ...extra], viewerLeads, viaPm: !people.length && extra.length > 0 }
}

/**
 * The viewer's own go-to people: the heads of the committees they sit in (never themselves). A head
 * gets their co-heads, then the PMs; a PM with no committee gets the other PMs.
 */
export function askOwnLead(own: readonly BoardUnit[], viewerId: string | null, pms: readonly AskPerson[]): AskAnswer {
  const seen = new Set<string>()
  const people: AskPerson[] = []
  let viewerLeads = false
  for (const unit of own) {
    const answer = askFor(unit, viewerId, [])
    viewerLeads ||= answer.viewerLeads
    for (const p of answer.people) if (!seen.has(p.id)) { seen.add(p.id); people.push(p) }
  }
  const needPms = viewerLeads || !people.length
  const extra = needPms ? pms.filter(p => !seen.has(p.id)) : []
  return { people: [...people, ...extra], viewerLeads, viaPm: !people.length && extra.length > 0 }
}

/** "Kai", "Kai or Lia", "Kai, Lia or Gio" (first names). */
export function joinFirstNames(people: readonly { name: string }[], max = 3): string {
  const names = people.slice(0, max).map(p => firstName(p.name))
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' or ' + names[names.length - 1] : names[0] ?? ''
}

/**
 * The answer's first group: every head (or every co-head, contact or project manager) of the same
 * kind as the first person, so a committee with several heads names all of them, not just one.
 */
export function leadGroup(answer: AskAnswer, max = 4): AskPerson[] {
  const first = answer.people[0]
  return first ? answer.people.filter(p => p.role === first.role).slice(0, max) : []
}

/** "CJ and Trisha", "CJ, Trisha and Madi", "CJ, Trisha and 2 more". first: first names only. */
export function joinNames(people: readonly { name: string }[], { first = false, conj = 'and', max = 3 }: { first?: boolean; conj?: 'and' | 'or'; max?: number } = {}): string {
  const all = people.map(p => first ? firstName(p.name) : p.name)
  if (all.length <= 1) return all[0] ?? ''
  if (all.length > max) return `${all.slice(0, max - 1).join(', ')} and ${all.length - max + 1} more`
  return all.slice(0, -1).join(', ') + ` ${conj} ` + all[all.length - 1]
}

/** "CJ" or "CJ +1": first name of the first person and how many more, for tight spots. */
export function shortNames(people: readonly { name: string }[]): string {
  if (!people.length) return ''
  return firstName(people[0].name) + (people.length > 1 ? ` +${people.length - 1}` : '')
}

/** "the head", "the heads", "the main contact", "a project manager", "project managers". */
export function groupRole(people: readonly AskPerson[], unitName?: string): string {
  const many = people.length > 1, role = people[0]?.role
  const of = unitName ? ` of ${unitName}` : ''
  if (role === 'pm') return many ? 'project managers' : 'a project manager'
  if (role === 'contact') return (many ? 'the main contacts' : 'the main contact') + (unitName ? ` for ${unitName}` : '')
  if (role === 'co-head') return many ? 'your co-heads' : 'your co-head'
  return (many ? 'the heads' : 'the head') + of
}
