import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { ChevronRight, Eye } from 'lucide-react'
import { Countdown } from '../../components/Countdown'
import { useListEnter } from '../../components/useListEnter'
import { isGuest, type WorkspaceContext } from '../../features/auth/gateway'
import type { CalendarEvent } from '../../features/calendar/api'
import { fromEvent } from '../../features/today/model'
import { comingUpRead, usePageRead } from '../../features/today/reads'
import { TodaySection } from '../../features/today/TodayList'
import { navIcon } from '../navIcons'
import { useShellServices } from '../shellServices'
import { CommitteeLinksPage } from '../../features/committee-links/CommitteeLinksPage'
import { filledSlots, type HubSlotName } from './slots'
import '../../features/today/today.css'
import './hubs.css'
import { ViewPage, type ViewDef } from '../views/ViewPage'

type HubLink = { id: string; to: string; label: string; description: string; icon?: string; tour?: string; capability?: string }

function useMember() {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  return context && !isGuest(context) ? context : null
}

function HubHeading({ title, description, actions }: { title: string; description: string; actions?: ReactNode }) {
  return <header className="hub-head">
    <div><h1>{title}</h1><p>{description}</p></div>
    {actions ? <div className="hub-head__actions">{actions}</div> : null}
  </header>
}

/** A list of destinations: icon, name, one line on what it is for. Rows, not cards. */
function HubLinks({ title, links, capabilities }: { title?: string; links: HubLink[]; capabilities: readonly string[] }) {
  const shown = links.filter(link => !link.capability || capabilities.includes(link.capability))
  // Hubs are visited many times a day: stagger only on the first visit this session.
  const enter = useListEnter(shown.length > 0, 'hub:' + (title ?? '') + shown.map(link => link.id).join(','))
  if (!shown.length) return null
  return <section className="hub-group" aria-label={title}>
    {title ? <h2 className="hub-group__title">{title}</h2> : null}
    <ul className={`hub-links ${enter}`.trim()}>{shown.map(link => {
      const Icon = navIcon(link.icon ?? link.id)
      return <li key={link.id + link.to}><Link className="hub-link" to={link.to} data-tour={link.tour}>
        <Icon className="icon hub-link__icon" size={18} strokeWidth={1.5} aria-hidden="true" />
        <span className="hub-link__text"><span className="hub-link__label">{link.label}</span><span className="hub-link__description">{link.description}</span></span>
        <ChevronRight className="icon hub-link__chevron" size={16} strokeWidth={1.75} aria-hidden="true" />
      </Link></li>
    })}</ul>
  </section>
}

/** Tour anchors on slot links (src/features/tutorial). */
const slotTours: Partial<Record<HubSlotName, string>> = {}

function Slots({ names, capabilities }: { names: HubSlotName[]; capabilities: readonly string[] }) {
  const slots = filledSlots(names, capabilities)
  if (!slots.length) return null
  return <>
    <HubLinks links={slots.filter(slot => slot.href && !slot.element).map(slot => ({ id: slot.key, to: slot.href!, label: slot.label, description: slot.description, icon: slot.icon ?? slot.name, tour: slotTours[slot.name] }))} capabilities={capabilities} />
    {slots.filter(slot => slot.element).map(slot => <section key={slot.key} className="hub-slot" data-slot={slot.name} aria-label={slot.label}>{slot.element}</section>)}
  </>
}

type Render = () => ReactNode

/** Committee tasks: the board, list or people view, the committee's deliverables, and Talent Management's dashboard for those who may open it. Route "/committee/tasks?view=". */
export function CommitteeTasksHub({ tasks, deliverables, talent, templates }: { tasks?: Render; deliverables?: Render; talent?: Render; templates?: Render }) {
  const member = useMember()
  const access = useTalentAccess(member, !!talent)
  const views: ViewDef[] = [
    ...(tasks ? [{ value: 'tasks', label: 'Tasks', render: tasks }] : []),
    ...(deliverables ? [{ value: 'deliverables', label: 'Deliverables', render: deliverables }] : []),
    ...(talent && access.show ? [{ value: 'talent', label: 'Talent Management', render: talent }] : []),
    ...(templates && member && ['committee.manage', 'admin.configure'].some(c => (member.capabilities as readonly string[]).includes(c)) ? [{ value: 'templates', label: 'Templates', render: templates }] : []),
  ]
  return <ViewPage title="Committee tasks" description="Everything your committee is working on, and who is doing it." label="Committee task views" idPrefix="work" views={views} loading={access.loading} className="view-page--wide" />
}

/** Talent Management tab: that committee's members and PMs (the server checks again). */
function useTalentAccess(member: ReturnType<typeof useMember>, wanted: boolean) {
  const myUnits = useShellServices().gateway?.tasks?.myUnits
  const admin = !!member?.capabilities.includes('admin.configure')
  const [units, setUnits] = useState<{ talent: boolean } | null>(null)
  useEffect(() => {
    if (!wanted || !member || !myUnits) return
    let live = true
    myUnits(member.termId).then(list => { if (live) setUnits({ talent: list.some(u => /talent/i.test(u.name)) }) })
      .catch(() => { if (live) setUnits({ talent: false }) })
    return () => { live = false }
  }, [wanted, member, myUnits])
  const known = !wanted || !member || !myUnits || !!units
  return { show: wanted && (admin || !!units?.talent), loading: !known }
}

/** To approve: everything waiting for an answer in one list, then requests, deals between committees and handovers. Route "/approve?view=". */
export function ApproveHub({ waiting, review, between, handovers }: { waiting?: Render; review?: Render; between?: Render; handovers?: Render }) {
  const caps = useMember()?.capabilities ?? []
  const views: ViewDef[] = [
    ...(waiting ? [{ value: 'waiting', label: 'Waiting for you', render: waiting }] : []),
    ...(review && caps.includes('department.review') ? [{ value: 'review', label: 'All requests', render: review }] : []),
    ...(between ? [{ value: 'between', label: 'Between committees', render: between }] : []),
    ...(handovers ? [{ value: 'handovers', label: 'Handovers', render: handovers }] : []),
  ]
  return <ViewPage title="To approve" description="Work, requests and handovers that need your answer, with the oldest first." label="Approval views" idPrefix="approve" views={views} className="view-page--wide" />
}

/** People: the directory, and what each committee does. Route "/people?view=". */
export function PeopleHub({ people, committees: list }: { people?: Render; committees?: Render }) {
  return <ViewPage title="People" description="Everyone on the core team, and what each committee does." label="People views" idPrefix="people" views={[
    ...(people ? [{ value: 'people', label: 'People', render: people }] : []),
    ...(list ? [{ value: 'committees', label: 'Committees', render: list }] : []),
  ]} actions={<Link className="button button--secondary" to="/team/ask">Who do I ask?</Link>} />
}

/** Speakers: the tracker, nominations and guest invitations. Route "/speakers?view=". */
export function SpeakersHub({ tracker, nominations, guests }: { tracker?: Render; nominations?: Render; guests?: Render }) {
  const caps = useMember()?.capabilities ?? []
  return <ViewPage title="Speakers" description="Where each speaker is, who has been nominated, and who has been invited as a guest." label="Speaker views" idPrefix="speakers" className="view-page--wide" views={[
    ...(tracker ? [{ value: 'tracker', label: 'Tracker', render: tracker }] : []),
    ...(nominations ? [{ value: 'nominations', label: 'Nominations', render: nominations }] : []),
    ...(guests && caps.includes('roles.manage') ? [{ value: 'guests', label: 'Guest invitations', render: guests }] : []),
  ]} actions={<Link className="button button--secondary" to="/guest-preview"><Eye className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Preview as guest</Link>} />
}

/** All committees: how each one is doing, or the same deliverables over the weeks. Route "/committees?view=". */
export function CommitteesHub({ status, timeline }: { status: Render; timeline: Render }) {
  return <ViewPage title="All committees" description="The ones that need you are at the top." label="Committee views" idPrefix="committees" className="view-page--wide" views={[
    { value: 'status', label: 'Status', render: status }, { value: 'timeline', label: 'Timeline', render: timeline },
  ]} />
}

/** Files and links: Drive folders, trackers and group chats. Route "/files". */
export function FilesPage() {
  const member = useMember()
  const { gateway } = useShellServices()
  if (!member) return null
  return <div className="files-page">
    <HubHeading title="Files and links" description="The Drive folders, trackers and group chats each committee works from." />
    <CommitteeLinksPage api={gateway?.committeePages} tasks={gateway?.tasks} termId={member.termId} />
  </div>
}

/** Links between the pages that share one Setup entry in the menu. Shows only what this person may open. */
const setupStrips: { label: string; pages: { to: string; label: string; any: readonly string[] }[] }[] = [
  { label: 'People and roles', pages: [
    { to: '/team/setup', label: 'People', any: ['admin.configure', 'roles.manage'] },
    { to: '/admin/access', label: 'Roles and access', any: ['admin.configure', 'roles.manage'] },
    { to: '/admin/imports', label: 'Imports', any: ['admin.configure', 'roles.manage'] },
  ] },
  { label: 'Services and phases', pages: [
    { to: '/admin/config', label: 'Services', any: ['admin.configure'] },
    { to: '/admin/process', label: 'Phases and statuses', any: ['admin.configure'] },
    { to: '/admin/layouts', label: 'Today layouts', any: ['admin.configure', 'committee.manage'] },
  ] },
  { label: 'Privacy and data', pages: [
    { to: '/admin/privacy', label: 'Privacy', any: ['admin.configure'] },
    { to: '/admin/visibility', label: 'Visibility and security', any: ['admin.configure', 'committee.manage'] },
    { to: '/admin/data', label: 'Data', any: ['admin.configure'] },
  ] },
]
export function SetupStrip({ at }: { at: string }) {
  const caps = useMember()?.capabilities ?? []
  const strip = setupStrips.find(s => s.pages.some(page => page.to === at))
  const pages = strip?.pages.filter(page => page.any.some(cap => (caps as readonly string[]).includes(cap))) ?? []
  if (!strip || pages.length < 2) return null
  return <nav className="setup-strip" aria-label={strip.label}>{pages.map(page => <Link key={page.to} to={page.to} aria-current={page.to === at ? 'page' : undefined}>{page.label}</Link>)}</nav>
}

/** Calendar: dates in one place. Views Month (events and deadlines), Agenda and Gantt (work over the weeks). Route "/calendar?view=". */
export function ScheduleHub({ month, agenda, gantt, free, title = 'Calendar' }: { month: Render; agenda?: Render; gantt?: Render; free?: Render; title?: string }) {
  const views: ViewDef[] = [
    { value: 'month', label: 'Month', render: month },
    ...(agenda ? [{ value: 'agenda', label: 'Agenda', render: agenda }] : []),
    ...(gantt ? [{ value: 'gantt', label: 'Gantt chart', render: gantt }] : []),
    ...(free ? [{ value: 'free', label: 'Free time', render: free }] : []),
  ]
  // Committee, owner and work-type filters carry across views.
  return <ViewPage title={title} description="Meetings, deadlines and committee work over the weeks, all in Manila time." label="Calendar views" idPrefix="schedule" views={views}
    keep={['unit', 'units', 'owner', 'type']} className="view-page--wide" />
}

/** Committee codes the PMs' placement rules refer to (org_units.code; compared loosely). */
const committees = { logistics: ['LOG', 'LOGISTICS'], contest: ['RECSEC', 'RS', 'MARKSTRAT', 'MS', 'PROGACT', 'PROG', 'PA'] } as const
const codeKey = (code: string) => code.toUpperCase().replace(/[^A-Z0-9]/g, '')

type MyCommittee = { unitId: string; code: string; name: string }
/** The viewer's committees (with codes), for placement only. Null while loading; empty outside a committee. */
function useMyCommittees(termId: string | undefined): MyCommittee[] | null {
  const { gateway } = useShellServices()
  const api = gateway?.committeePages
  const [state, setState] = useState<{ key: string; units: MyCommittee[] } | null>(null)
  const key = termId ?? ''
  useEffect(() => {
    if (!api || !termId) return
    let live = true
    api.readMyLinks(termId, 1).then(value => { if (live) setState({ key, units: value?.units.map(u => ({ unitId: u.unitId, code: u.code, name: u.name })) ?? [] }) },
      () => { if (live) setState({ key, units: [] }) })
    return () => { live = false }
  }, [api, termId, key])
  if (!api || !termId) return []
  return state?.key === key ? state.units : null
}
const inCommittee = (mine: MyCommittee[] | null, codes: readonly string[]) => !!mine?.some(u => codes.includes(codeKey(u.code)))

export type WarRoomScopeInput = { units: string[]; all: boolean }
type EventRender = () => ReactNode

/**
 * Event day in one page. Route "/event?view=". Placement rules from the PMs (UI only; the server
 * still decides what each person can read or change): run of show for everyone, the war room for PMs
 * (every committee) and heads (their own first). Inventory is a tab for Logistics; everyone else opens
 * it from event-day tools or a borrow link. QR codes sit under event-day tools. The online contest
 * board shows only for RecSec, MarkStrat and Programs.
 */
export function EventHub({ runOfShow, warRoom, inventory, qr, progress }: { runOfShow?: EventRender; warRoom?: (scope: WarRoomScopeInput) => ReactNode; inventory?: EventRender; qr?: EventRender; progress?: EventRender }) {
  const member = useMember()
  const caps = member?.capabilities ?? []
  const mine = useMyCommittees(member?.termId)
  const pm = caps.includes('admin.configure') || caps.includes('roles.manage')
  const head = caps.includes('committee.manage')
  const logistics = inCommittee(mine, committees.logistics)
  const views: ViewDef[] = [
    { value: 'overview', label: 'Overview', render: () => <EventOverview caps={caps} mine={mine} inventory={!!inventory && !logistics} qr={!!qr} /> },
    ...(progress ? [{ value: 'progress', label: 'Progress', render: progress }] : []),
    ...(runOfShow ? [{ value: 'run-of-show', label: 'Run of show', render: runOfShow }] : []),
    ...(warRoom && (pm || head) ? [{ value: 'war-room', label: 'War room', render: () => warRoom({ units: (mine ?? []).map(u => u.unitId), all: pm }) }] : []),
    ...(inventory ? [{ value: 'inventory', label: 'Inventory', render: inventory, tucked: !logistics }] : []),
    ...(qr ? [{ value: 'qr', label: 'QR codes', render: qr, tucked: true }] : []),
  ]
  return <ViewPage title="Event day" description="The countdown, run of show and event-day tools." label="Event views" idPrefix="event" views={views} loading={mine === null} className="view-page--wide" />
}

function EventOverview({ caps, mine, inventory, qr }: { caps: readonly string[]; mine: MyCommittee[] | null; inventory: boolean; qr: boolean }) {
  const member = useMember()
  const contest = inCommittee(mine, committees.contest)
  return <div className="hub hub--event">
    <div className="hub-countdown"><Countdown variant="overview" /></div>
    {member ? <ComingUp termId={member.termId} /> : null}
    <HubLinks title="Plan the event" capabilities={caps} links={[
      { id: 'calendar', to: '/calendar', label: 'Calendar', description: 'Meetings, deadlines and the Gantt chart' },
      { id: 'timeline', to: '/calendar?view=gantt', label: 'Gantt chart', description: 'Committee work laid out over the weeks' },
      { id: 'progress', to: '/event?view=progress', label: 'Project progress', description: 'Topic and speaker stages, and updates for the adviser' },
      { id: 'nominations', icon: 'speakers', to: '/speakers?view=nominations', label: 'Speaker nominations', description: 'The public nomination link, and what people have sent' },
    ]} />
    <Slots names={contest ? ['event.tedifyBoard', 'event.contestBoard'] : ['event.tedifyBoard']} capabilities={caps} />
    <HubLinks title="Event-day tools" capabilities={caps} links={[
      ...(inventory ? [{ id: 'inventory', to: '/event?view=inventory', label: 'Borrow equipment', description: 'Equipment and borrowed items that Logistics runs' }] : []),
      ...(qr ? [{ id: 'qr', to: '/event?view=qr', label: 'Event QR codes', description: 'Item labels and the crew check-in code to print' }] : []),
    ]} />
  </div>
}

function ComingUp({ termId }: { termId: string }) {
  const { gateway } = useShellServices()
  const calendar = gateway?.calendar
  // Shares Today's "coming up" read (stale-while-revalidate).
  const read = usePageRead(calendar ? comingUpRead(calendar, termId) : null)
  const events: CalendarEvent[] | null = read.value ? read.value.items : read.error ? [] : null
  if (!calendar || !events) return null
  const now = Date.now()
  const upcoming = events
    .filter(event => event.state !== 'cancelled')
    .map(event => fromEvent(event, new Date(now)))
    .filter(item => Number.isFinite(item.sortAt) && item.sortAt >= now - 86_400_000)
    .sort((a, b) => a.sortAt - b.sortAt)
    .slice(0, 4)
  return upcoming.length ? <TodaySection title="Coming up" items={upcoming} />
    : <section className="today-section" aria-label="Coming up"><h2 className="today-section__title">Coming up</h2>
      <p className="hub-note">There's nothing on the calendar for the next three weeks. <Link to="/calendar">Open the calendar</Link></p></section>
}

export { HelpHub } from './HelpHub'
