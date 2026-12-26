import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRight, CalendarDays, Clock, Eye, FlaskConical, Users } from 'lucide-react'
import { HeroCard, Row, RowList } from '../components/stage'
import type { WorkspaceContext } from '../features/auth/gateway'
import type { OverviewRow } from '../features/overview/api'
import { buildSections } from '../features/today/model'
import { TodaySection } from '../features/today/TodayList'
import { CountdownChip } from '../components/Countdown'
import { formatDayLabel } from '../lib/format'
import { getMenu, getVisibleNavigation, type NavigationContext } from './navigation'
import '../features/today/today.css'

// The member preview page itself lives in src/features/view-as (loaded on first visit).
// This module keeps the small pieces the router, the shell and the dev preview need up front.

export const memberPreviewPath = '/member-preview'
export const isMemberPreviewPath = (path: string) => {
  const lower = path.toLowerCase()
  return lower === memberPreviewPath || lower.startsWith(memberPreviewPath + '/')
}
/** Heads and admins can preview what a regular member sees (sample data for everyone but full admins). */
export function canPreviewAsMember(context: WorkspaceContext) {
  return 'memberId' in context && context.capabilities.some(c => c === 'admin.configure' || c === 'committee.manage')
}
/** Full admins (admin.configure and roles.manage) can view any real member. */
export function isFullAdmin(context: WorkspaceContext) {
  return 'memberId' in context && context.capabilities.includes('admin.configure') && context.capabilities.includes('roles.manage')
}
/**
 * Viewing a real member's data: full admins see anyone; committee heads see the regular members of
 * their own committee only (no PMs, admins or other heads), and never their notifications. The server
 * enforces both and hides any item the head could not open themselves.
 */
export function canViewRealMember(context: WorkspaceContext) {
  return isFullAdmin(context) || ('memberId' in context && context.capabilities.includes('committee.manage'))
}
/** Admins can also look at the committee head's tabs, with sample data. */
export function canPreviewAsHead(context: WorkspaceContext) {
  return 'memberId' in context && context.capabilities.includes('admin.configure')
}

export const memberNavigation: NavigationContext = { audience: 'core', capabilities: [] }
export const headNavigation: NavigationContext = { audience: 'core', capabilities: ['committee.manage'] }
export type SampleRole = 'member' | 'head'

// Fixed sample rows, dated relative to today so the preview always reads naturally.
function sampleRows(role: SampleRole): OverviewRow[] {
  const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10)
  const base = { owner: 'Sample member', person: 'Sample member', lane: 'actionable' as const, dueAt: null, overdue: false, state: 'in_progress' }
  const rows: OverviewRow[] = [
    { ...base, id: '307b8bad-6ac9-46ad-aca7-76ef4ea0b006', source: 'task', title: 'Confirm the stage rehearsal checklist', action: 'Check the list with your committee head', committee: 'Stage Management', dueOn: day(0) },
    { ...base, id: '307b8bad-6ac9-46ad-aca7-76ef4ea0b007', source: 'task', title: 'Upload your profile photo', action: 'Upload a photo', committee: 'Documentation', dueOn: day(-1), overdue: true, state: 'todo' },
    { ...base, id: '307b8bad-6ac9-46ad-aca7-76ef4ea0b009', source: 'task', title: 'Label the green room boxes', action: 'Do', committee: 'Stage Management', dueOn: day(3), state: 'todo' },
    { ...base, id: '307b8bad-6ac9-46ad-aca7-76ef4ea0b008', source: 'deliverable', title: 'Rehearsal cue sheet', action: 'Draft the cue sheet', committee: 'Programs & Activities', dueOn: day(12), lane: 'waiting' },
  ]
  if (role === 'head') rows.push({ ...base, id: '307b8bad-6ac9-46ad-aca7-76ef4ea0b00a', source: 'task', title: 'Speaker call times', owner: 'Pia Tuazon', person: 'Pia Tuazon', action: 'Review', committee: 'Stage Management', dueOn: day(1), state: 'ready_for_review' })
  return rows
}

/** A small "Sample data" marker so nobody mistakes the preview for real work. */
export function SampleBadge({ children = 'Sample data' }: { children?: ReactNode }) {
  return <span className="view-as-sample"><FlaskConical size={14} strokeWidth={1.9} aria-hidden="true" />{children}</span>
}

/** Today with fixed sample rows, in the real Today's shape. Used by the member preview and the dev shell preview. */
export function SampleToday({ role = 'member' }: { role?: SampleRole }) {
  const sections = buildSections(sampleRows(role), [], [])
  const next = sections.overdue[0] ?? sections.week[0]
  const without = (items: typeof sections.week) => items.filter(item => item.key !== next?.key)
  return <div className="today">
    <header className="today-head">
      <div className="today-head__text">
        <p className="today-head__date">{formatDayLabel(new Date())} · {sections.count} things need you</p>
        <h1 className="today-head__hello">{role === 'head' ? 'Morning, Alex' : 'Morning, Sam'}</h1>
        <CountdownChip className="today-head__countdown" />
      </div>
      <SampleBadge />
    </header>
    <div data-tour="today-list" className="today-body">
      {next ? <HeroCard label={<><Clock size={14} aria-hidden="true" /> Next up</>} title={next.title} subtitle={[next.committee, next.when].filter(Boolean).join(' · ')}
        actions={<span className="button button--primary view-as-inert" aria-disabled="true">Start<ArrowRight size={18} aria-hidden="true" /></span>} /> : null}
      {sections.reviews.length ? <TodaySection title="Waiting for your OK" items={sections.reviews} illustrative /> : null}
      <TodaySection title="Overdue" items={without(sections.overdue)} illustrative tourFirstVerb />
      <TodaySection title="Due this week" items={without(sections.week)} illustrative />
      <TodaySection title="Waiting on others" items={sections.waiting} illustrative collapsible />
    </div>
  </div>
}

const examples: Record<string, { title: string; meta: string; icon?: ReactNode }[]> = {
  tasks: [{ title: 'Confirm the stage rehearsal checklist', meta: 'Stage Management · Due today' }, { title: 'Label the green room boxes', meta: 'Stage Management · Due in 3 days' }],
  'committee-tasks': [{ title: 'Confirm the stage rehearsal checklist', meta: 'Stage Management · Due today' }, { title: 'Stage rehearsal plan', meta: 'Deliverable · In progress' }],
  calendar: [{ title: 'Stage rehearsal', meta: 'Thursday, 3:00 PM', icon: <CalendarDays /> }, { title: 'Venue walk-through', meta: 'Saturday, 9:00 AM', icon: <CalendarDays /> }],
  event: [{ title: 'Stage rehearsal', meta: 'Thursday, 3:00 PM', icon: <CalendarDays /> }, { title: 'Run of show', meta: 'The event-day running order', icon: <CalendarDays /> }],
  help: [{ title: 'Who do I ask?', meta: 'Find the right committee and person' }, { title: 'Ask Logistics for a room', meta: 'See what the service needs before you start' }],
  files: [{ title: 'Drive folder', meta: 'Google Drive' }, { title: 'Equipment tracker', meta: 'Google Sheets' }],
  committee: [{ title: 'Pia Tuazon', meta: '4 open tasks', icon: <Users /> }, { title: 'Rico Salvador', meta: '3 open tasks, 1 late', icon: <Users /> }],
  approve: [{ title: 'Speaker call times', meta: 'Pia Tuazon · Due tomorrow' }],
  notifications: [{ title: 'Task assigned', meta: 'Confirm the stage rehearsal checklist' }],
  resources: [{ title: 'New member guide', meta: 'Start with your committee’s checklist and contact' }],
  people: [{ title: 'Stage Management', meta: 'Sample member · Core' }],
}

/** The sample person's page for a preview sub-path ("/" is Today). */
export function SamplePreviewContent({ path, role = 'member', note }: { path: string; role?: SampleRole; note?: ReactNode }) {
  if (path === '/') return <SampleToday role={role} />
  const nav = role === 'head' ? headNavigation : memberNavigation
  const tab = getMenu(nav).flatMap(group => group.entries).find(item => item.href === path)
  const active = getVisibleNavigation(nav).find(item => item.href === path)
  const id = tab?.id ?? active?.id ?? ''
  const rows = examples[id] ?? []
  return <div className="view-as-sample-page">
    <header className="view-as-sample-page__head">
      <div><h1>{tab?.label ?? active?.label ?? 'Not part of the preview'}</h1>{tab?.description ?? active?.description ? <p>{tab?.description ?? active?.description}</p> : null}</div>
      <SampleBadge />
    </header>
    {note ? <p className="view-as-note">{note}</p> : null}
    {rows.length ? <RowList title="Examples" count={rows.length}>{rows.map(r => <Row key={r.title} icon={r.icon ?? <Eye />} title={r.title} meta={r.meta} />)}</RowList>
      : <p className="view-as-note">This page has no sample content. In the real app it shows the person’s own {(tab?.label ?? active?.label ?? 'page').toLowerCase()}.</p>}
    {!tab && !active ? <Link className="button button--secondary" to={memberPreviewPath}>Back to Today</Link> : null}
  </div>
}
