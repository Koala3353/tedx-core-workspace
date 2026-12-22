import { useEffect, useState, type ReactNode } from 'react'
import { Link, Navigate, useRouteLoaderData, useSearchParams } from 'react-router'
import { ChevronRight, Eye, SquarePlus } from 'lucide-react'
import { Countdown } from '../../components/Countdown'
import { useListEnter } from '../../components/useListEnter'
import { Skeleton } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../../features/auth/gateway'
import type { OverviewRow } from '../../features/overview/api'
import type { CalendarEvent } from '../../features/calendar/api'
import { fromEvent, fromOverview } from '../../features/today/model'
import { comingUpRead, overviewRead, usePageRead } from '../../features/today/reads'
import { TodaySection } from '../../features/today/TodayList'
import { openPalette } from '../../features/palette/events'
import { navIcon } from '../navIcons'
import { useShellServices } from '../shellServices'
import { CommitteeLinksPage } from '../../features/committee-links'
import { useDeveloperBadge } from '../../features/developer-portal/status'
import { filledSlots, type HubSlotName } from './slots'
import '../../features/today/today.css'
import './hubs.css'
import { EmptyState } from '../../components/FeedbackState'
import { ViewPage, type ViewDef } from '../views/ViewPage'
import { AllDone } from '../../components/illustrations'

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

/** Old Work hub scopes, as views (links to /work?scope= keep working). */
const scopeViews: Record<string, string> = { mine: '/work', committee: '/work?view=committee', between: '/inbox?view=between', all: '/work?view=deliverables' }

type Render = () => ReactNode

/**
 * Work: "My Tasks" (only what's assigned to you), "Committee" (your committee's tasks) and, for
 * Talent Management and PMs, "Talent Management". Talent Management heads use that tab instead of
 * Committee.
 * Older views redirect: mine to My Tasks, tasks to My Tasks or Committee. Route "/work?view=".
 */
export function WorkHub({ myTasks, committee, deliverables, talent }: { myTasks?: Render; committee?: Render; deliverables?: Render; talent?: Render }) {
  const member = useMember()
  const access = useTalentAccess(member, !!talent)
  const [params] = useSearchParams()
  const scope = params.get('scope')
  if (scope && scopeViews[scope]) return <Navigate replace to={scopeViews[scope]} />
  const view = params.get('view')
  // Talent Management heads have their own tab in place of Committee.
  if (view === 'committee' && access.talentOnly) return <Navigate replace to="/work?view=talent" />
  if (view === 'mine' || view === 'tasks') {
    const next = new URLSearchParams(params)
    const toCommittee = view === 'tasks' && !!params.get('tab') && params.get('tab') !== 'assigned'
    next.delete('view')
    if (toCommittee) next.set('view', 'committee'); else next.delete('tab')
    return <Navigate replace to={'/work' + (next.size ? '?' + next.toString() : '')} />
  }
  const views: ViewDef[] = [
    myTasks ? { value: 'my-tasks', label: 'My tasks', render: myTasks } : { value: 'my-tasks', label: 'My tasks', render: () => member ? <MyWork termId={member.termId} /> : null },
    ...(committee && !access.talentOnly ? [{ value: 'committee', label: 'Committee', render: committee }] : []),
    ...(talent && access.talentOnly ? [{ value: 'talent', label: 'Talent Management', render: talent }] : []),
    ...(deliverables ? [{ value: 'deliverables', label: 'Deliverables', render: deliverables }] : []),
    // For PMs and admins this is someone else's committee, so it comes after the tabs they use daily.
    ...(talent && access.show && !access.talentOnly ? [{ value: 'talent', label: 'Talent Management', render: talent }] : []),
  ]
  return <ViewPage title="Tasks" description="Your tasks, and your committee's." label="Task views" idPrefix="work" views={views} loading={access.loading}
    actions={<>
      {/* Task lists have their own red New button; one red button per view. */}
      {view === 'talent' || view === 'deliverables' ? null : !myTasks ? <button className="button" type="button" onClick={() => openPalette('', 'add')}><SquarePlus className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />New task</button> : null}
    </>} />
}

/**
 * Talent Management tab: that committee's members and PMs (the server checks again).
 * `talentOnly`: in Talent Management and not a PM, so the Talent Management tab replaces Committee.
 */
function useTalentAccess(member: ReturnType<typeof useMember>, wanted: boolean) {
  const myUnits = useShellServices().gateway?.tasks?.myUnits
  const admin = !!member?.capabilities.includes('admin.configure')
  const [units, setUnits] = useState<{ talent: boolean; other: boolean } | null>(null)
  useEffect(() => {
    if (!wanted || !member || !myUnits) return
    let live = true
    myUnits(member.termId).then(list => { if (live) setUnits({ talent: list.some(u => /talent/i.test(u.name)), other: list.some(u => !/talent/i.test(u.name)) }) })
      .catch(() => { if (live) setUnits({ talent: false, other: true }) })
    return () => { live = false }
  }, [wanted, member, myUnits])
  const known = !wanted || !member || !myUnits || !!units
  return { show: wanted && (admin || !!units?.talent), talentOnly: wanted && !admin && !!units?.talent && !units.other, loading: !known }
}

/** Inbox: everything asked of you or by you. Views To review, Between committees, Handovers, My requests. Route "/inbox?view=". */
export function InboxHub({ review, between, handovers, mine }: { review?: Render; between?: Render; handovers?: Render; mine?: Render }) {
  const member = useMember()
  const caps = member?.capabilities ?? []
  const views: ViewDef[] = [
    ...(review && caps.includes('department.review') ? [{ value: 'review', label: 'To review', render: review }] : []),
    ...(between ? [{ value: 'between', label: 'Between committees', render: between }] : []),
    ...(handovers ? [{ value: 'handovers', label: 'Handovers', render: handovers }] : []),
    ...(mine ? [{ value: 'mine', label: 'My requests', render: mine }] : []),
  ]
  return <ViewPage title="Requests" description="Requests to review, what committees asked of each other, and handovers." label="Request views" idPrefix="inbox" views={views}
    actions={<>
      {/* Inventory is Logistics' tab; everyone else borrows equipment from here. On phones it is the first card under New request. */}
      <Link className="button button--secondary view-page__wide-only" to="/event?view=inventory">Borrow equipment</Link>
      <Link className="button" to="/requests"><SquarePlus className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />New request</Link>
    </>} />
}

/** Schedule: dates in one place. Views Month (events and deadlines), Agenda and Gantt (work over the weeks). Route "/calendar?view=". */
export function ScheduleHub({ month, agenda, gantt, title = 'Schedule' }: { month: Render; agenda?: Render; gantt?: Render; title?: string }) {
  const views: ViewDef[] = [
    { value: 'month', label: 'Calendar', render: month },
    ...(agenda ? [{ value: 'agenda', label: 'Agenda', render: agenda }] : []),
    ...(gantt ? [{ value: 'gantt', label: 'Gantt chart', render: gantt }] : []),
  ]
  // Committee, owner and work-type filters carry across views.
  return <ViewPage title={title} description="Meetings, deadlines and committee work over the weeks, all in Manila time." label="Schedule views" idPrefix="schedule" views={views}
    keep={['unit', 'units', 'owner', 'type']} className="view-page--wide" />
}

function MyWork({ termId }: { termId: string }) {
  const { gateway } = useShellServices()
  const overview = gateway?.overview
  // Shares Today's read (stale-while-revalidate): coming from Today, the list shows at once.
  const read = usePageRead(overview ? overviewRead(overview, termId) : null)
  const rows: { items: OverviewRow[] | null } | null = read.value ? { items: read.value.items } : read.error ? { items: null } : null
  if (!overview) return null
  if (!rows) return <Skeleton rows={3} label="Loading your work" />
  if (!rows.items) return <p className="hub-note">Your items could not load, but the lists below still work.</p>
  const now = new Date()
  const mine = rows.items.filter(row => row.lane === 'actionable').map(row => fromOverview(row, now)).sort((a, b) => a.sortAt - b.sortAt)
  const waiting = rows.items.filter(row => row.lane === 'waiting').map(row => fromOverview(row, now)).sort((a, b) => a.sortAt - b.sortAt)
  return <div className="hub-work">
    <TodaySection title="On you" items={mine} />
    <TodaySection title="Waiting on others" items={waiting} collapsible />
    {!mine.length && !waiting.length ? <EmptyState level={3} illustration={<AllDone size={96} />} title="Nothing on you right now"
      description="Tasks and deliverables assigned to you show up here. If you need help from another committee, send them a request." /> : null}
  </div>
}

/** Committee codes the PMs' placement rules refer to (org_units.code; compared loosely). */
const committees = { talent: ['TALREC', 'TALENT', 'TALREL', 'TR'], logistics: ['LOG', 'LOGISTICS'], contest: ['RECSEC', 'RS', 'MARKSTRAT', 'MS', 'PROGACT', 'PROG', 'PA'] } as const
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
 * Event: event day in one page. Route "/event?view=". Placement rules from the PMs (UI only; the
 * server still decides what each person can read or change):
 * Run of show for everyone. War room for PMs (every committee) and heads (their own committee first).
 * Inventory is a tab for Logistics; everyone else opens it from event-day tools or a borrow link.
 * QR codes are tucked under event-day tools. Speakers and guest invitations live with Talent
 * Relations under Team. The online contest board shows only for RecSec, MarkStrat and Programs.
 */
export function EventHub({ runOfShow, warRoom, inventory, qr, progress, nominations }: { runOfShow?: EventRender; warRoom?: (scope: WarRoomScopeInput) => ReactNode; inventory?: EventRender; qr?: EventRender; progress?: EventRender; nominations?: EventRender }) {
  const member = useMember()
  const caps = member?.capabilities ?? []
  const mine = useMyCommittees(member?.termId)
  const pm = caps.includes('admin.configure') || caps.includes('roles.manage')
  const head = caps.includes('committee.manage')
  const logistics = inCommittee(mine, committees.logistics)
  const views: ViewDef[] = [
    { value: 'overview', label: 'Overview', render: () => <EventOverview caps={caps} mine={mine} inventory={!!inventory && !logistics} qr={!!qr} /> },
    ...(progress ? [{ value: 'progress', label: 'Progress', render: progress }] : []),
    ...(nominations ? [{ value: 'nominations', label: 'Nominations', render: nominations }] : []),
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
  return <div className="hub">
    <div className="hub-countdown"><Countdown variant="overview" /></div>
    {member ? <ComingUp termId={member.termId} /> : null}
    <HubLinks title="Plan the event" capabilities={caps} links={[
      { id: 'calendar', to: '/calendar', label: 'Schedule', description: 'Meetings, deadlines and the Gantt chart' },
      { id: 'timeline', to: '/calendar?view=gantt', label: 'Gantt chart', description: 'Committee work laid out over the weeks' },
      { id: 'progress', to: '/event?view=progress', label: 'Project progress', description: 'Topic and speaker stages, and updates for the adviser' },
      { id: 'nominations', icon: 'speakers', to: '/event?view=nominations', label: 'Speaker nominations', description: 'The public nomination link, and what people have sent' },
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

/** Team > Links: the viewer's committee links, with adding for heads and PMs. */
function TeamLinks({ termId }: { termId: string }) {
  const { gateway } = useShellServices()
  return <CommitteeLinksPage api={gateway?.committeePages} tasks={gateway?.tasks} termId={termId} />
}

/**
 * Team: people and committees in one page. Views My committee (heads), Links (committee links), Speakers (Talent Relations:
 * the speaker tracker, guest invitations and Preview as guest), People, Committees, Who do I ask.
 */
export function TeamHub({ people, committees: committeeList, committee, ask, speakers, guests }: { people?: Render; committees?: Render; committee?: Render; ask?: Render; speakers?: Render; guests?: Render }) {
  const member = useMember()
  const caps = member?.capabilities ?? []
  const head = caps.includes('committee.manage')
  const mine = useMyCommittees(member?.termId)
  const talent = inCommittee(mine, committees.talent)
  const views: ViewDef[] = [
    ...(committee && head ? [{ value: 'committee', label: 'My committee', render: committee, tour: 'team-committee' }] : []),
    ...(member ? [{ value: 'links', label: 'Links', render: () => <TeamLinks termId={member.termId} /> }] : []),
    ...(talent && speakers ? [{ value: 'speakers', label: 'Speakers', render: () => <TalentTools speakers={speakers} guests={caps.includes('roles.manage') ? guests : undefined} /> }] : []),
    ...(people ? [{ value: 'people', label: 'People', render: people, tour: 'team-people' }] : []),
    ...(committeeList ? [{ value: 'committees', label: 'Committees', render: committeeList }] : []),
    ...(ask ? [{ value: 'ask', label: 'Who do I ask', render: ask, tour: 'team-ask' }] : []),
  ]
  const rosterManager = caps.includes('roles.manage') || caps.includes('admin.configure')
  return <ViewPage title="Team" description="Your committee's links, people, and who to ask." label="Team views" idPrefix="team" views={views} defaultView={head ? 'committee' : 'people'} loading={mine === null}
    actions={<>
      {rosterManager ? <Link className="button button--secondary" to="/team/setup">Team setup</Link> : null}
      <Link className="button button--secondary" to="/resources">Start here</Link>
    </>} />
}

/** Talent Relations' place: the speaker tracker, then guest invitations (for people who can send them). */
function TalentTools({ speakers, guests }: { speakers: Render; guests?: Render }) {
  return <div className="talent-tools">
    <div className="talent-tools__bar"><Link className="button button--secondary" to="/guest-preview"><Eye className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Preview as guest</Link></div>
    {speakers()}
    {guests ? <section className="talent-tools__guests" aria-labelledby="talent-guests"><h2 id="talent-guests">Guest invitations</h2>{guests()}</section> : null}
  </div>
}

/** Desk: role tools, by job. Route "/desk". */
export function DeskHub() {
  const member = useMember()
  const caps = member?.capabilities ?? []
  const { gateway } = useShellServices()
  const developer = useDeveloperBadge(gateway?.developerPortal, member?.termId)
  return <div className="hub">
    <HubHeading title="Desk" description="These are the tools for your role, while everyday work stays in Today and Tasks." />
    {developer.developer ? <HubLinks title="Developer" capabilities={caps} links={[
      { id: 'developer', to: '/developer', label: 'Developer portal', description: developer.attention
        ? `${developer.attention} ${developer.attention === 1 ? 'ticket needs' : 'tickets need'} you. Requests, bug reports, messages and app errors.`
        : 'Feature requests, bug reports, messages and app errors' },
    ]} /> : null}
    <HubLinks title="Review" capabilities={caps} links={[
      { id: 'finance', to: '/finance', label: 'Budget', description: 'Budget requests waiting for your review', capability: 'finance.review' },
      { id: 'signoff', to: '/publicity', label: 'Publicity sign-off', description: 'Review final publicity before it goes out', capability: 'mcd.review' },
      { id: 'feedback', to: '/prism', label: 'Check-ins', description: 'PRISM check-ins assigned to you', capability: 'feedback.review' },
      { id: 'mentoring', to: '/mentoring', label: 'Mentoring', description: 'Goals and check-ins with your mentees', capability: 'mentoring.view' },
    ]} />
    <HubLinks title="Run the workspace" capabilities={caps} links={[
      { id: 'reports', to: '/reports', label: 'Reports', description: 'Progress and exports for your area', capability: 'reports.view' },
      { id: 'admin', to: '/admin', label: 'Admin', description: 'Roster, roles, services, phases, layouts and privacy', capability: 'admin.configure', tour: 'desk-admin' },
      { id: 'access', to: '/admin/access', label: 'Roles & access', description: 'Give someone a role or change what a role can do', capability: 'roles.manage', icon: 'admin' },
      ...(caps.includes('admin.configure') && caps.includes('roles.manage') ? [{ id: 'data', to: '/admin/data', label: 'Data', description: 'Read-only spreadsheet view of people, positions and work', icon: 'resources' }] : []),
      { id: 'imports', to: '/admin/imports', label: 'Imports', description: 'Bring in tasks or people from a spreadsheet', capability: 'roles.manage', icon: 'resources' },
      ...(caps.includes('admin.configure') || caps.includes('roles.manage') ? [{ id: 'nominations', icon: 'speakers' as const, to: '/event?view=nominations', label: 'Speaker nominations', description: 'The public nomination form and what people have sent' }] : []),
      { id: 'guests', to: '/guests', label: 'Guest invitations', description: 'Invite speakers and partners. Talent Relations also has them under Team.', capability: 'roles.manage' },
      { id: 'announcements', to: '/admin/announcements', label: 'Publish announcements', description: 'Write and send an announcement', capability: 'admin.configure' },
      ...(caps.includes('committee.manage') || caps.includes('admin.configure') ? [{ id: 'visibility', to: '/admin/visibility', label: 'Visibility and security', description: 'What members can see, and your devices' }] : []),
    ]} />
    <Slots names={['desk.tools']} capabilities={caps} />
  </div>
}

export { HelpHub } from './HelpHub'
