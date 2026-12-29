import { Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate, useRouteLoaderData } from 'react-router'
import { ArrowRight, Eye, FileCheck2, Megaphone, MoreHorizontal, Package, RefreshCw, SlidersHorizontal, SquarePen } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { ErrorState } from '../../components/FeedbackState'
import { Menu, type MenuEntry } from '../../components/Menu'
import { CountdownChip } from '../../components/Countdown'
import { Avatar, Button, ProgressBar, Skeleton, StageEmptyState, StatusPill, announce, toast } from '../../components/stage'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { OverviewResult } from '../overview/api'
import type { Announcement } from '../announcements/api'
import type { CalendarEvent } from '../calendar/api'
import type { TasksApi } from '../tasks/api'
import { NextMoveButton, nextMove } from '../tasks/TaskQuickMenu'
import { lazyExport } from '../../lib/appUpdate'
import { MyCommitteeLinks } from '../committee-links/MyCommitteeLinks'
import { InstallBanner } from '../install/InstallBanner'
import { replayTour } from '../tutorial/events'
import { onPageReturn } from '../../lib/pageReturn'
import { buildSections, type TodayItem, type TodaySections } from './model'
import { announcementsRead, comingUpRead, okDeliverablesRead, overviewRead, usePageRead, type OkRow } from './reads'
import { TodaySection } from './TodayList'
import { LayoutSections } from '../overview/widgets'
import { useMyLayout } from '../overview/useMyLayout'
import './today.css'

type Loaded = { overview: OverviewResult | null; overviewError: boolean; announcements: Announcement[]; events: CalendarEvent[] }
type MemberContext = Extract<WorkspaceContext, { memberId: string }>

/** Today: what needs you now, lit by one "Next up" card. Route "/". */
// Only opened from "Add a personal task", so it loads on demand instead of with Today.
const TaskEditor = lazyExport(() => import('../tasks/TaskEditor'), 'TaskEditor')
const ReachCard = lazyExport(() => import('../reach/ReachCard'), 'ReachCard')
const CustomizeSheet = lazyExport(() => import('../overview/CustomizeSheet'), 'CustomizeSheet')

export function TodayPage() {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  return <TodayBody key={context.termId + context.termMembershipId} context={context} />
}

/* ── Header ─────────────────────────────────────────────── */

const manilaClock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Manila', weekday: 'long', day: 'numeric', month: 'long', hour: 'numeric', hourCycle: 'h23' })
function greeting(name: string, now = new Date()) {
  const parts = Object.fromEntries(manilaClock.formatToParts(now).map(part => [part.type, part.value]))
  const hour = Number(parts.hour) % 24
  const first = name.trim().split(/\s+/)[0] || 'there'
  return {
    date: `${parts.weekday}, ${parts.day} ${parts.month}`,
    hello: `${hour < 12 ? 'Morning' : hour < 18 ? 'Afternoon' : 'Evening'}, ${first}`,
  }
}

/* ── Next up ─────────────────────────────────────────────── */

function pickNext(sections: TodaySections): TodayItem | null {
  return sections.overdue[0] ?? sections.week[0] ?? sections.incoming[0] ?? sections.later[0] ?? null
}

function heroTaskRead(api: TasksApi, id: string) {
  return { name: 'today.heroTask', args: [id], load: () => api.detail!(id) }
}

const verbFor = (item: TodayItem) => item.kind !== 'task' ? 'Open' : item.state === 'in_progress' ? 'Continue' : 'Open'
const stateWords = (item: TodayItem) => item.kind === 'deliverable' ? 'Deliverable'
  : item.kind === 'handoff' ? 'Handoff ' + item.who : item.kind === 'request' ? 'Request ' + item.who
    : item.state === 'in_progress' ? 'You started this' : item.state === 'blocked' ? "You're stuck on this" : item.state === 'todo' ? 'Not started yet' : ''

function NextUp({ item, tasks, spotlight, termId, epoch, onChanged }: { item: TodayItem; tasks?: TasksApi; spotlight: boolean; termId: string; epoch: number; onChanged: () => void }) {
  const detail = usePageRead(tasks?.detail && item.kind === 'task' ? heroTaskRead(tasks, item.href.split('/').pop()!) : null, epoch)
  const checklist = detail.value?.checklist ?? []
  const done = checklist.filter(entry => entry.done).length
  // Finishing gets the slider, on its own row and as the one red thing on the card.
  const finishing = !!tasks?.execute && !!detail.value && nextMove(detail.value)?.to === 'done'
  const chip = item.late ? item.when : item.when.replace(/^Due today/, 'Due today')
  const sub = [item.committee, stateWords(item)].filter(Boolean).join(' · ')
  return <section className="today-next" data-finish-stage aria-labelledby="today-next-title">
    <p className="today-next__label">{item.kind === 'task' && item.state === 'blocked' ? <StatusPill state="blocked" /> : null}{chip ? <span className={`today-chip${item.late || /today/i.test(chip) ? ' today-chip--warn' : ''}`}>{chip}</span> : null}Next up</p>
    <h2 className="today-next__title" id="today-next-title">{item.title}</h2>
    {sub ? <p className="today-next__sub">{sub}</p> : null}
    <div className="today-next__row">
      {checklist.length ? <span className="today-next__progress"><ProgressBar value={done} max={checklist.length} label={`${done} of ${checklist.length} steps done`} /><span className="tnum" aria-hidden="true">{done} of {checklist.length}</span></span> : <span className="today-next__progress" />}
      {detail.value && tasks && !finishing ? <NextMoveButton task={detail.value} api={tasks} termId={termId} onChanged={onChanged} /> : null}
      <Link className={`button ${spotlight && !finishing ? 'button--primary' : 'button--secondary'} press today-next__go`} to={item.href}>{verbFor(item)}<span className="visually-hidden">: {item.title}</span><ArrowRight size={18} strokeWidth={2} aria-hidden="true" /></Link>
      {detail.value && tasks && finishing ? <NextMoveButton task={detail.value} api={tasks} termId={termId} onChanged={onChanged} /> : null}
    </div>
  </section>
}

/* ── Waiting for your OK ─────────────────────────────────── */

function WaitingForOk({ reviews, extra, spotlight }: { reviews: TodayItem[]; extra: OkRow[]; spotlight: boolean }) {
  const navigate = useNavigate()
  const total = reviews.length + extra.length
  if (!total) return null
  // Five rows keep the card short; the rest open one by one from the review pages.
  const shownReviews = reviews.slice(0, 5), shownExtra = extra.slice(0, Math.max(0, 5 - shownReviews.length))
  const more = total - shownReviews.length - shownExtra.length
  return <section className="today-ok" aria-labelledby="today-ok-title">
    <div className="today-ok__head"><h2 id="today-ok-title">Waiting for your OK</h2><span className="today-ok__n tnum" aria-label={`${total} items`}>{total}</span></div>
    <p className="today-ok__lead">Check these and accept them, or send them back with a note.</p>
    <ul className="today-ok__list">
      {shownReviews.map(item => <li key={item.key}><Link className="today-ok__row press press--row" to={item.href}>
        {item.kind === 'review' ? <span className="today-tile" aria-hidden="true"><Eye size={16} strokeWidth={1.75} /></span> : <Avatar name={item.person || item.title} size="sm" />}
        <span className="today-row__txt"><span className="today-row__title">{item.title}</span>
          <span className="today-row__meta">{[item.kind === 'review' ? item.chip : item.person, item.committee, item.when].filter(Boolean).join(' · ')}</span></span>
        {item.late ? <span className="today-due today-due--late">Late</span> : null}
      </Link></li>)}
      {shownExtra.map(row => <li key={row.key}><Link className="today-ok__row press press--row" to={row.href}>
        <span className="today-tile" aria-hidden="true">{row.kind === 'publicity' ? <FileCheck2 size={16} strokeWidth={1.75} /> : <Package size={16} strokeWidth={1.75} />}</span>
        <span className="today-row__txt"><span className="today-row__title">{row.title}</span><span className="today-row__meta">{row.meta}</span></span>
      </Link></li>)}
    </ul>
    {more > 0 ? <p className="today-ok__more">{more} more after these</p> : null}
    <Button block variant={spotlight ? 'primary' : 'secondary'} onClick={() => { void navigate('/approve') }}>Start reviewing</Button>
  </section>
}

/* ── To read ─────────────────────────────────────────────── */

function ToRead({ items, onRead }: { items: TodayItem[]; onRead: (item: TodayItem) => Promise<string | null> }) {
  const [gone, setGone] = useState<Set<string>>(() => new Set())
  const timers = useRef<number[]>([])
  useEffect(() => () => timers.current.forEach(clearTimeout), [])
  const visible = items.filter(item => !gone.has(item.key))
  if (!visible.length) return null
  return <section className="today-read" aria-labelledby="today-read-title">
    <div className="today-ok__head"><Megaphone size={18} strokeWidth={1.75} aria-hidden="true" /><h2 id="today-read-title">To read</h2><span className="today-ok__n tnum">{visible.length}</span></div>
    <ul className="today-read__list">
      {visible.map(item => <li key={item.key} className="today-read__item">
        <Link className="today-read__link" to={item.href}><span className="today-row__title">{item.title}</span><span className="today-row__meta">{[item.who, item.when].filter(Boolean).join(' · ')}</span></Link>
        <Button size="sm" variant="secondary" pendingLabel="Saving…" successLabel="Read" aria-label={`I've read this: ${item.title}`}
          onClick={async () => {
            const failure = await onRead(item)
            if (failure) { toast(failure, { tone: 'error' }); throw new Error(failure) }
            announce('Marked as read')
            timers.current.push(window.setTimeout(() => setGone(previous => new Set(previous).add(item.key)), 1200))
          }}>I&rsquo;ve read this</Button>
      </li>)}
    </ul>
  </section>
}

/* ── Page ────────────────────────────────────────────────── */

function TodayBody({ context }: { context: MemberContext }) {
  const { gateway } = useShellServices()
  const navigate = useNavigate()
  const termId = context.termId
  const [epoch, setEpoch] = useState(0)
  const [adding, setAdding] = useState(false)
  const [customizing, setCustomizing] = useState(false)
  // Mounted from the first time it opens, so closing it still animates.
  const customizeOpened = useRef(false)
  if (customizing) customizeOpened.current = true
  const ackKeys = useRef(new Map<string, string>())
  const overview = gateway?.overview, announcements = gateway?.announcements, calendar = gateway?.calendar
  const head = context.capabilities.includes('committee.manage')
  const deliverables = head ? gateway?.deliverables : undefined
  // The sections under the tasks follow the person's layout (this device, else the team default).
  const mine = useMyLayout({ org: context.organizationId, term: termId, subject: 'member:' + context.termMembershipId, audience: 'member', api: overview?.layouts })

  // Stale-while-revalidate: a return visit shows the last result at once and refreshes it in
  // place; link intent on the Today tab may already have started these reads (see reads.ts).
  const work = usePageRead(overview ? overviewRead(overview, termId) : null, epoch)
  const news = usePageRead(announcements ? announcementsRead(announcements, termId) : null, epoch)
  const dates = usePageRead(calendar ? comingUpRead(calendar, termId) : null, epoch)
  const okExtra = usePageRead(deliverables ? okDeliverablesRead(deliverables, termId) : null, epoch)
  const done = (read: { value: unknown; error: boolean }, present: unknown) => !present || read.value !== undefined || read.error
  const ready = done(work, overview) && done(news, announcements) && done(dates, calendar)
  // Announcements, dates and the heads' extras are optional: their failure never hides your work.
  const data = useMemo<Loaded | null>(() => ready ? {
    overview: work.value ?? null, overviewError: !overview || work.value === undefined,
    announcements: news.value?.items ?? [] as Announcement[], events: dates.value?.items ?? [] as CalendarEvent[],
  } : null, [ready, overview, work.value, news.value, dates.value])

  // Refresh in place when the person comes back to the tab; the current list stays visible.
  useEffect(() => onPageReturn(() => setEpoch(n => n + 1)), [])

  const acknowledge = useCallback(async (item: TodayItem): Promise<string | null> => {
    const a = item.announcement
    if (!a || !announcements) return 'Open the announcement to confirm you read it.'
    const key = ackKeys.current.get(a.id) ?? crypto.randomUUID()
    ackKeys.current.set(a.id, key)
    const result = await announcements.run({ action: 'ack', term: termId, id: a.id, materialRevisionId: a.materialRevisionId, version: a.version }, key)
    if (result.ok) { ackKeys.current.delete(a.id); return null }
    if (!result.error.retryable) ackKeys.current.delete(a.id)
    return result.error.kind === 'stale_version' ? 'This announcement changed. Open it to read the latest version.' : result.error.message
  }, [announcements, termId])

  // Derived once per load, not on every render (typing in the add-task form re-renders the page).
  const sections = useMemo(() => data?.overview ? buildSections(data.overview.items, data.announcements, data.events) : null, [data])
  const next = sections ? pickNext(sections) : null
  const without = (items: TodayItem[]) => next ? items.filter(item => item.key !== next.key) : items
  const extra = okExtra.value ?? []
  const okCount = (sections?.reviews.length ?? 0) + extra.length

  const again = () => setEpoch(n => n + 1)
  const quick = gateway?.tasks?.execute && gateway.tasks.detail ? { api: gateway.tasks, termId, onChanged: again } : undefined
  const manager = context.capabilities.some(capability => ['admin.configure', 'committee.manage'].includes(capability))
  const customize: MenuEntry[] = [
    ...(gateway?.tasks?.execute ? [{ kind: 'action' as const, label: 'Add a personal task', icon: <SquarePen size={16} strokeWidth={1.75} />, onSelect: () => setAdding(true) }] : []),
    { kind: 'action', label: 'Refresh', icon: <RefreshCw size={16} strokeWidth={1.75} />, onSelect: () => setEpoch(n => n + 1) },
    { kind: 'separator' },
    { kind: 'link', label: 'All announcements', to: '/announcements' },
    { kind: 'action', label: 'Customize Today', icon: <SlidersHorizontal size={16} strokeWidth={1.75} />, onSelect: () => setCustomizing(true) },
    { kind: 'link', label: 'Classic overview', to: '/overview', hint: 'Every item with owners and next steps' },
    ...(manager ? [{ kind: 'link' as const, label: 'Today layouts for the team', to: '/admin/layouts' }] : []),
    { kind: 'action', label: 'Replay the tour', onSelect: replayTour },
  ]

  const { date, hello } = greeting(context.displayName)
  const needs = sections ? sections.count + extra.length : 0
  const summary = !sections ? date : needs === 0 ? `${date} · nothing needs you` : `${date} · ${needs} ${needs === 1 ? 'thing needs' : 'things need'} you`
  const live = sections?.comingUp.filter(item => item.live) ?? []
  const upcoming = sections?.comingUp.filter(item => !item.live) ?? []
  // Something late or due by the day after tomorrow brings back a closed reminder card.
  const soon = Date.now() + 3 * 86_400_000
  const urgent = !!sections && (sections.overdue.length > 0 || sections.week.some(item => item.sortAt > 0 && item.sortAt <= soon))
  const allDone = !!sections && !next && !okCount && !sections.toRead.length && !sections.overdue.length && !sections.week.length && !sections.incoming.length

  return <div className="today">
    {/* Desktop and tablet: the countdown chip is in the app header. Phones hide that chip, so Today shows it under the greeting. */}
    <header className="today-head">
      <div className="today-head__text">
        <p className="today-head__date">{summary}</p>
        <h1 className="today-head__hello">{hello}</h1>
        <CountdownChip className="today-head__countdown" />
      </div>
      <Menu label="More on Today" align="end" triggerClassName="icon-button today-customize"
        trigger={<MoreHorizontal size={20} strokeWidth={1.75} aria-hidden="true" />} entries={customize} />
    </header>

    {adding && gateway?.tasks?.execute ? <section className="today-add panel-reveal" aria-label="Add a personal task">
      <div className="today-add__head"><h2>Add a personal task</h2><Button variant="quiet" size="sm" onClick={() => setAdding(false)}>Cancel</Button></div>
      <Suspense fallback={<Skeleton rows={3} label="Loading the task form" />}><TaskEditor personal termId={termId} api={gateway.tasks} onSaved={(id: string) => void navigate('/tasks/' + id)} /></Suspense>
    </section> : null}

    <div data-tour="today-list" className="today-body">
      {!data ? <Skeleton rows={4} label="Loading Today" />
        : data.overviewError || !sections ? <ErrorState title="Today didn't load" description="Check your connection, then try again." action={<Button variant="secondary" onClick={() => setEpoch(n => n + 1)}>Try again</Button>} />
          : <>
            <div className="today-main">
              {next ? <NextUp item={next} tasks={gateway?.tasks} spotlight termId={termId} epoch={epoch} onChanged={again} /> : null}
              <WaitingForOk reviews={sections.reviews} extra={extra} spotlight={!next} />
              {/* The committee setup checklist was turned off on 2026-12-10 (PM request: blank slate). CommitteeSetupCard is kept for later. */}
              {allDone ? <StageEmptyState className="today-done" art="allDone" title="All done for today"
                description={sections.nextDeadline ? <>Next up: <Link to={sections.nextDeadline.href}>{sections.nextDeadline.title}</Link>{sections.nextDeadline.when ? `, ${sections.nextDeadline.when.toLowerCase()}` : ''}.</> : 'You\'re up to date. We\'ll add new work, approvals and announcements here as they come in.'}
                action={<Link className="button button--secondary button--sm" to="/calendar">Look at this week</Link>} /> : null}
              <TodaySection title="Overdue" items={without(sections.overdue)} quick={quick} tourFirstVerb />
              <TodaySection title="Due this week" items={without(sections.week)} quick={quick} tourFirstVerb={!sections.overdue.length} />
              <TodaySection title="Sent to you" items={without(sections.incoming)} />
              <TodaySection title="Later" items={without(sections.later)} quick={quick} collapsible />
              {data.overview?.hasMore ? <p className="today-more">Showing your first 50 items. <Link to="/tasks">See all your tasks</Link>.</p> : null}
            </div>
            <div className="today-side">
              <ToRead items={sections.toRead} onRead={acknowledge} />
              {next || sections.week.length || sections.overdue.length ? <Suspense fallback={null}><ReachCard where="today" urgent={urgent} /></Suspense> : null}
              <TodaySection title="Happening now" items={live} />
              <LayoutSections layout={mine.layout} items={data.overview?.items ?? []} label="Your sections"
                waiting={sections.waiting.length ? <TodaySection title="Waiting on others" items={sections.waiting} /> : null}
                calendar={upcoming.length ? <TodaySection title="Coming up" items={upcoming} action={<Link className="today-section__link" to="/calendar">Calendar</Link>} /> : null} />
              <MyCommitteeLinks api={gateway?.committeePages} termId={termId} />
            </div>
          </>}
    </div>
    <InstallBanner />
    {customizeOpened.current ? <Suspense fallback={null}><CustomizeSheet open={customizing} onClose={() => setCustomizing(false)} mine={mine} audience="member" accountApi={overview?.layouts}
      term={termId} identity={'member:' + context.termMembershipId} canSetDefaults={manager} /></Suspense> : null}
  </div>
}

