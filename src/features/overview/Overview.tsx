import { Suspense, useEffect, useState } from 'react'
import { followRead } from '../../lib/readCache'
import { Link, useNavigate, useRouteLoaderData } from 'react-router'
import { ArrowRight, BookOpen, Clock, Contact, LayoutTemplate, ListChecks, Search, Send, Share2, Shield, SlidersHorizontal, SquarePen } from 'lucide-react'
import { TurnoverLinks } from '../admin/turnover/TurnoverPage'
import { Countdown } from '../../components/Countdown'
import type { TurnoverApi } from '../admin/turnover/api'
import { PageHeading } from '../../components/Page'
import { Button, Card, Disclosure, HeroCard, InlineError, Row, RowList, Skeleton, StageEmptyState, StatusPill } from '../../components/stage'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { formatDateTime, formatDay, formatTime } from '../shared/dates'
import type { OverviewApi, OverviewResult, OverviewRow } from './api'
import { LayoutSections } from './widgets'
import { CustomizeSheet } from './CustomizeSheet'
import { useMyLayout } from './useMyLayout'
import './overview.css'
import './layouts-ui.css'
import { AnnouncementHighlights } from '../announcements/Reader'
import type { AnnouncementsApi } from '../announcements/api'
import { lazyExport } from '../../lib/appUpdate'
import type { TasksApi } from '../tasks/api'
import type { InventoryApi } from '../inventory/api'
import { InventoryOverviewActions } from '../inventory/InventoryPage'
import type { GrowthApi } from '../growth/api'
import { GrowthLink } from '../growth/GrowthPage'
import { EvaluationsLink } from '../evaluations/EvaluationsPage'
import type { EvaluationsApi } from '../evaluations/api'

type Props = { api: OverviewApi; announcements?: AnnouncementsApi; canSearch?: boolean; tasks?: TasksApi; inventory?: InventoryApi; growth?: GrowthApi; evaluations?: EvaluationsApi; turnover?: TurnoverApi }

/** The classic overview, route "/overview": every item with its owner, next step and status, plus shortcuts and the layout. */
// Only opened from "Add a personal task", so it loads on demand.
const TaskEditor = lazyExport(() => import('../tasks/TaskEditor'), 'TaskEditor')

export function Overview(props: Props) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  const subject = isGuest(context) ? 'guest:' + context.guestAccessId : 'member:' + context.termMembershipId
  return <OverviewBody key={context.organizationId + context.termId + subject} {...props} context={context} subject={subject} />
}

export function overviewHref(i: OverviewRow) {
  return (i.source === 'review' ? '/reviews/' + i.termId + '/' : i.source === 'request' ? '/requests/' + i.termId + '/' : i.source === 'task' ? '/tasks/' : i.source === 'handoff' ? '/working-together/handoffs/' : '/deliverables/') + i.id
}

const dateLabel = (at: string | null | undefined, on: string | null | undefined) => at ? formatDateTime(at) : formatDay(on)
const kindWord: Record<OverviewRow['source'], string> = { task: 'Task', deliverable: 'Deliverable', handoff: 'Handoff', review: 'Review', request: 'Ask' }

/** "TASK-006 · Stage Management · Due 3 Dec · Next: Review by Pia Tuazon". */
function metaFor(i: OverviewRow) {
  const when = i.source === 'review' || i.source === 'request'
    ? (i.dueOn ? 'Agreed for ' + dateLabel(null, i.dueOn) : i.requestedOn ? 'Asked ' + dateLabel(null, i.requestedOn) : 'No date agreed yet')
    : (i.dueOn || i.dueAt ? 'Due ' + dateLabel(i.dueAt, i.dueOn) : 'No due date')
  const next = i.person && i.person !== 'You' ? `Next: ${i.action} by ${i.person}` : i.owner && i.owner !== 'You' ? `Owner: ${i.owner}` : ''
  return [i.reference?.value ?? kindWord[i.source], i.committee ?? 'No committee', (i.overdue ? 'Overdue · ' : '') + when, next].filter(Boolean).join(' · ')
}

function WorkRows({ items }: { items: OverviewRow[] }) {
  return <>{items.map(i => <Row key={i.source + ':' + i.id} title={i.title} meta={metaFor(i)} to={overviewHref(i)} label={`Open ${i.title}`}
    value={<StatusPill state={i.overdue ? 'overdue' : i.state} label={i.overdue ? 'Overdue' : undefined} />} />)}</>
}

function OverviewBody({ api, announcements, context, subject, canSearch = false, tasks, inventory, growth, evaluations, turnover }: Props & { context: WorkspaceContext; subject: string }) {
  const termId = context.termId, guest = isGuest(context), audience = guest ? 'guest' : 'member'
  const navigate = useNavigate()
  const [addingTask, setAddingTask] = useState(false)
  const [customizing, setCustomizing] = useState(false)
  const [result, setResult] = useState<OverviewResult | null>(null), [error, setError] = useState(false), [reload, setReload] = useState(0)
  const mine = useMyLayout({ org: context.organizationId, term: termId, subject, audience, api: guest ? undefined : api.layouts })
  const manager = !guest && context.capabilities?.some(c => ['admin.configure', 'committee.manage'].includes(c))

  useEffect(() => followRead('overview.read', [termId], () => api.read(termId), r => { setResult(r); setError(false) }, () => { setResult(null); setError(true) }, reload), [api, termId, reload])
  useEffect(() => { const refresh = () => setReload(n => n + 1), visible = () => { if (document.visibilityState === 'visible') refresh() }; window.addEventListener('focus', refresh); document.addEventListener('visibilitychange', visible); return () => { window.removeEventListener('focus', refresh); document.removeEventListener('visibilitychange', visible) } }, [])

  const actionable = result?.items.filter(i => i.lane === 'actionable') ?? []
  const waiting = result?.items.filter(i => i.lane === 'waiting') ?? []
  const [first, ...rest] = actionable

  return <div className="ov">
    <PageHeading title="Overview" description="See what's on you and what's waiting on others, with owners and next steps." />
    <Countdown variant="overview" />

    {error ? <InlineError title="Your work did not load" description="Check your connection, then try again. Meanwhile, the shortcuts below still work." onRetry={() => setReload(n => n + 1)} />
      : !result ? <Skeleton rows={4} label="Loading your work" />
        : <>
          <p className="ov-updated" role="status">Updated {formatTime(result.refreshedAt)}, Manila time{result.hasMore ? '. Showing the first 50 items. Open Tasks or Work for the rest.' : ''}</p>
          {first ? <HeroCard label={<><Clock size={14} aria-hidden="true" /> Waiting on you · {actionable.length}</>} title={first.title} subtitle={metaFor(first)}
            actions={<Link className="button button--primary press" to={overviewHref(first)}>Open<span className="visually-hidden">: {first.title}</span><ArrowRight size={18} aria-hidden="true" /></Link>}>
            <StatusPill state={first.overdue ? 'overdue' : first.state} label={first.overdue ? 'Overdue' : undefined} />
          </HeroCard>
            : <StageEmptyState art="allDone" title="Nothing is waiting on you" description="You have no new tasks, reviews or requests." level={2} />}
          {rest.length ? <RowList title="Also on you" count={rest.length}><WorkRows items={rest} /></RowList> : null}
        </>}

    <section className="ov-sections" aria-labelledby="ov-sections-title">
      <div className="ov-sections__head">
        <h2 id="ov-sections-title">Your sections</h2>
        <Button variant="secondary" size="sm" icon={<SlidersHorizontal size={16} aria-hidden="true" />} onClick={() => setCustomizing(true)}>Customize</Button>
      </div>
      <p className="lw-muted">{mine.repaired ? 'You\'re seeing the default because your saved layout no longer works.' : mine.message} Today uses the same sections.</p>
      <LayoutSections layout={mine.layout} items={result?.items ?? []} guest={guest}
        waiting={<RowList title="Waiting on others" count={waiting.length} headingLevel={3}>
          {waiting.length ? <WorkRows items={waiting} /> : <Row title="Nothing waiting on others" meta="You aren't waiting on anyone. Work you hand off or submit stays here until someone acts on it." />}
        </RowList>} />
    </section>

    <RowList title="Shortcuts">
      <Row icon={<ListChecks />} title="My tasks" meta="Everything assigned to you" to="/tasks" />
      {canSearch && !guest ? <Row icon={<Search />} title="Find" meta="Work, guides and people" to="/search" /> : null}
      {!guest ? <Row icon={<Send />} title="Ask another committee" meta="A room, budget, a poster or a hand" to="/requests" /> : null}
      <Row icon={<BookOpen />} title="Start here" meta="Guides, templates and who to ask" to="/resources" />
      {guest ? <Row icon={<Share2 />} title="Shared with me" meta="Work shared with your guest account" to="/shared" /> : <Row icon={<Contact />} title="Find a contact" meta="Committee contacts and the directory" to="/people" />}
      <Row icon={<Shield />} title="Privacy and help" meta="Read the notice or ask for a copy" to="/privacy" />
      {manager ? <Row icon={<LayoutTemplate />} title="Today layouts for the team" meta="Set the default for a committee, a role or everyone" to="/admin/layouts" /> : null}
    </RowList>

    {!guest && (inventory || growth || turnover || evaluations) ? <Card className="ov-tools" aria-labelledby="ov-tools-title"><h2 className="ov-tools__title" id="ov-tools-title">More for you</h2>
      {inventory ? <InventoryOverviewActions api={inventory} term={termId} /> : null}
      {growth ? <GrowthLink api={growth} term={termId} /> : null}
      {turnover ? <TurnoverLinks api={turnover} term={termId} /> : null}
      {evaluations ? <EvaluationsLink api={evaluations} term={termId} /> : null}
    </Card> : null}

    {!guest && tasks?.execute ? <Card className="ov-add" flush>
      <Disclosure title="Add a personal task" icon={<SquarePen size={18} aria-hidden="true" />} open={addingTask} onOpenChange={setAddingTask}>
        {addingTask ? <Suspense fallback={null}><TaskEditor personal termId={termId} api={tasks} onSaved={(id: string) => void navigate('/tasks/' + id)} /></Suspense> : null}
      </Disclosure>
    </Card> : null}

    <AnnouncementHighlights api={announcements} term={termId} refresh={reload} />

    <CustomizeSheet open={customizing} onClose={() => setCustomizing(false)} mine={mine} audience={audience} accountApi={guest ? undefined : api.layouts}
      term={termId} identity={subject} canSetDefaults={!!manager} />
  </div>
}
