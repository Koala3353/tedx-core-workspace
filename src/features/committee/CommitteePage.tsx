import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { ListChecks, Target } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { TasksApi, TaskSummary } from '../tasks/api'
import { NoDueDate, readUndated } from '../tasks/NoDueDate'
import type { Deliverable, DeliverablesApi, Filters } from '../deliverables/api'
import type { HandoffsApi, HandoffView } from '../handoffs/api'
import { dateLabel } from '../deliverables/DeliverableFacts'
import { readinessLabel } from '../deliverables/Readiness'
import { HandoffSummary } from '../handoffs/HandoffScreens'
import { validWorkReference } from '../work-references/api'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { formatDay, formatDue } from '../shared/dates'
import { refreshKey, settled } from '../shared/settled'
import { useListEnter } from '../../components/useListEnter'
import { QuickLinks } from '../committee-links'
import type { CommitteeLinksApi } from '../committee-links/api'
import { Avatar, Row, RowList, StatusPill } from '../../components/stage'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import './committee.css'

type Unit = { id: string; name: string }
type Loaded<T> = { key: string; value: T | null; error: boolean }
type Apis = { tasks?: TasksApi; deliverables?: DeliverablesApi; handoffs?: HandoffsApi; links?: CommitteeLinksApi }

const noFilters: Filters = { phase: '', unit: '', owner: '', blocked: false, overdue: false, mine: false, review: false, page: 1 }
// Bounded fan-out: one first-page request per managed committee.
const maxUnits = 6

function dueText(t: TaskSummary): string {
  const due = t.dueAt ?? t.dueOn
  if (!due) return 'No due date'
  const label = formatDue(due)
  return !t.overdue && label.startsWith('Overdue') ? 'Due ' + formatDay(due) : label
}

/**
 * Load once per scope and refresh epoch; stale responses are ignored. Passing no loader means the
 * area is not connected. A refresh of the same scope keeps the last result on screen (no skeleton flash).
 */
function useLoaded<T>(scope: string, epoch: number, load: (() => Promise<T>) | null): Loaded<T> | null {
  const key = refreshKey(scope, epoch)
  const [state, setState] = useState<Loaded<T> | null>(null)
  useEffect(() => {
    if (!load) return
    let live = true
    load().then(value => { if (live) setState({ key, value, error: false }) }, () => { if (live) setState({ key, value: null, error: true }) })
    return () => { live = false }
    // The key identifies the request; the loader closure is recreated every render.
  }, [key])
  return settled(state, key)
}

/** A titled block for one area of the page: the heading, then rows, a state, or a quiet note. */
function Section({ title, count, action, children }: { title: string; count?: number; action?: ReactNode; children: ReactNode }) {
  const id = 'committee-' + title.toLowerCase().replace(/[^a-z0-9]+/g, '-')
  return <section className="committee-section" aria-labelledby={id}>
    <div className="committee-section__head"><h2 id={id}>{title}</h2>{count !== undefined ? <span className="committee-section__n">{count}</span> : null}{action ? <span className="committee-section__act">{action}</span> : null}</div>
    {children}
  </section>
}

const reference = (value: unknown, kind: 'task' | 'deliverable') => validWorkReference(value, kind) ? value.value : null

export function CommitteePage(apis: Apis) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  if (isGuest(context)) return <div className="committee-shell"><PageHeading title="My committee" /><StageEmptyState framed art="noAccess" title="No committee for guests" description="Guests aren't part of a committee, so use the links that were shared with you instead." action={<Link className="button button--secondary" to="/shared">Shared with me</Link>} /></div>
  return <CommitteeBody key={context.termId + context.termMembershipId} {...apis} termId={context.termId} />
}

function CommitteeBody({ tasks, deliverables, handoffs, links, termId }: Apis & { termId: string }) {
  const [reload, setReload] = useState(0)
  useAutoRefresh(() => setReload(n => n + 1))
  const readOptions = tasks?.options
  const again = () => setReload(n => n + 1)
  const units = useLoaded(termId + ':units', reload, readOptions ? () => readOptions(termId).then(o => (o?.units ?? []).filter(u => u.canManage).map(({ id, name }) => ({ id, name }))) : null)
  const heading = <PageHeading title="My committee" description="See who owes what, along with your links, deliverables and incoming requests." />
  if (!readOptions) return <div className="committee-shell">{heading}<StageEmptyState framed art="offline" title="Couldn't load your committee" description="The connection isn't available right now. Please try again later." action={<Link className="button button--secondary" to="/">Go to Today</Link>} /></div>
  if (!units) return <div className="committee-shell">{heading}<Skeleton rows={4} label="Loading your committees" /></div>
  if (units.error || !units.value) return <div className="committee-shell">{heading}<InlineError title="Couldn't load your committees" description="Check your connection, then try again." onRetry={again} /></div>
  if (!units.value.length) return <div className="committee-shell">{heading}<StageEmptyState framed art="noAccess" title="You don't head a committee" description="This page is for committee heads. If you head one this term, ask an admin to update the roster." action={<Link className="button button--secondary" to="/deliverables?mine=1">Deliverables involving my committee</Link>} /></div>
  const managed = units.value
  return <div className="committee-shell">
    {heading}
    <p className="committee-lead">You lead {managed.map(u => u.name).join(', ')}.</p>
    <div className="committee-page">
      <CommitteeTasks epoch={reload} onRetry={again} api={tasks} termId={termId} />
      {links ? managed.slice(0, maxUnits).map(unit => <QuickLinks key={'links' + unit.id} compact api={links} termId={termId} unitId={unit.id} unitName={unit.name} />) : null}
      {managed.slice(0, maxUnits).map(unit => <CommitteeDeliverables key={unit.id} epoch={reload} onRetry={again} api={deliverables} termId={termId} unit={unit} />)}
      {managed.length > maxUnits ? <p className="committee-note">Showing the first {maxUnits} committees. Use the deliverables committee filter for the others.</p> : null}
      <CommitteeHandoffs epoch={reload} onRetry={again} api={handoffs} termId={termId} units={managed} />
    </div>
  </div>
}

type Section = { epoch: number; onRetry: () => void }

const unavailable = (what: string) => <StageEmptyState level={3} compact framed title={what + ' unavailable'} description="The connection isn't available right now. Please try again later." />

function deliverableState(item: Deliverable) {
  if (item.blocked) return <StatusPill state="blocked" />
  if (item.overdue) return <StatusPill state="overdue" label="Overdue" />
  return <StatusPill state={item.readiness} label={readinessLabel(item.readiness)} />
}

function CommitteeDeliverables({ api, termId, unit, epoch, onRetry }: Section & { api?: DeliverablesApi; termId: string; unit: Unit }) {
  const result = useLoaded(termId + unit.id, epoch, api ? () => api.list(termId, { ...noFilters, unit: unit.id }) : null)
  const path = '/deliverables?unit=' + unit.id
  const total = result?.value?.items.length ? result.value.total : undefined
  return <Section title={unit.name + ' deliverables'} count={total} action={total !== undefined ? <Link to={path}>See all</Link> : undefined}>
    {!api ? unavailable('Deliverables')
      : !result ? <Skeleton rows={2} label="Loading deliverables" />
      : result.error || !result.value ? <InlineError title="Couldn't load deliverables" description="Check your connection, then try again." onRetry={onRetry} />
      : !result.value.items.length ? <StageEmptyState level={3} compact framed art="nothingAssigned" title="No deliverables yet" description="Nothing is led by or involves this committee yet." action={<Link className="button button--secondary button--sm" to={path}>All {unit.name} deliverables</Link>} />
      : <>
        <RowList label={unit.name + ' deliverables'}>{result.value.items.map((item: Deliverable) => <Row key={item.id} to={'/deliverables/' + item.id} icon={<Target size={18} strokeWidth={1.75} />}
          title={item.title} meta={[reference(item.reference, 'deliverable'), item.owner.name, dateLabel(item.dueAt, item.dueOn), item.nextAction].filter(Boolean).join(' · ')}
          value={deliverableState(item)} label={`Open ${item.title}`} />)}</RowList>
        {result.value.total > result.value.items.length ? <p className="committee-note" role="status">Showing {result.value.items.length} of {result.value.total}.</p> : null}
      </>}
  </Section>
}

const closed = new Set(['done', 'completed', 'cancelled', 'accepted', 'approved', 'closed'])

/** Open tasks per person, worst first: overdue, then stuck, then everything else. From the first page of committee tasks. */
function owes(items: TaskSummary[]) {
  const people = new Map<string, { name: string; open: number; overdue: number; stuck: number }>()
  for (const t of items) {
    if (closed.has(t.state)) continue
    const name = t.assigneeName ?? 'Unassigned'
    const row = people.get(name) ?? { name, open: 0, overdue: 0, stuck: 0 }
    row.open++; if (t.overdue) row.overdue++; if (t.state === 'blocked') row.stuck++
    people.set(name, row)
  }
  return [...people.values()].sort((a, b) => (a.name === 'Unassigned' ? -1 : 0) - (b.name === 'Unassigned' ? -1 : 0) || b.overdue - a.overdue || b.stuck - a.stuck || b.open - a.open || a.name.localeCompare(b.name))
}

function CommitteeTasks({ api, termId, epoch, onRetry }: Section & { api?: TasksApi; termId: string }) {
  const list = api?.list
  const result = useLoaded(termId + ':tasks', epoch, list ? () => list(termId, 1, 'unit') : null)
  const undated = useLoaded(termId + ':undated', epoch, list ? () => readUndated(list, termId) : null)
  const enter = useListEnter(!!result?.value?.items.length)
  const items = result?.value?.items ?? []
  const open = items.filter(t => !closed.has(t.state))
  const people = owes(items)
  const partial = !!result?.value && result.value.total > items.length
  return <>
    {result?.value && items.length ? <dl className="committee-pulse" aria-label="Committee pulse">
      <div><dt>Overdue</dt><dd className="tnum">{open.filter(t => t.overdue).length}</dd></div>
      <div><dt>Stuck</dt><dd className="tnum">{open.filter(t => t.state === 'blocked').length}</dd></div>
      <div><dt>Waiting for your OK</dt><dd className="tnum">{open.filter(t => ['ready_for_review', 'in_review', 'submitted'].includes(t.state)).length}</dd></div>
      <div><dt>Unassigned</dt><dd className="tnum">{open.filter(t => !t.assigneeName).length}</dd></div>
    </dl> : null}
    {api && undated?.value?.length ? <NoDueDate tasks={undated.value} api={api} termId={termId} onSaved={onRetry} /> : null}
    {people.length ? <RowList title="Who owes what" count={people.length} action={<Link to="/tasks?view=unit">See tasks</Link>}>
      {people.map(p => <Row key={p.name} icon={<Avatar name={p.name} size="sm" />} title={p.name}
        meta={[`${p.open} to do`, p.overdue ? `${p.overdue} overdue` : null, p.stuck ? `${p.stuck} stuck` : null].filter(Boolean).join(' · ')}
        value={p.overdue ? <StatusPill state="overdue" label={`${p.overdue} overdue`} /> : p.stuck ? <StatusPill state="blocked" label={`${p.stuck} stuck`} /> : undefined}
        to="/tasks?view=unit" label={`${p.name}: ${p.open} to do${p.overdue ? `, ${p.overdue} overdue` : ''}. Open committee tasks`} />)}
    </RowList> : null}
    {partial && people.length ? <p className="committee-note committee-note--tight">Counted from the first {items.length} of {result?.value?.total} tasks.</p> : null}
    <Section title="Committee tasks" count={result?.value?.items.length ? result.value.total : undefined} action={result?.value?.items.length ? <Link to="/tasks?view=unit">See all</Link> : undefined}>
      {!list ? unavailable('Tasks')
        : !result ? <Skeleton rows={3} label="Loading tasks" />
        : result.error || !result.value ? <InlineError title="Couldn't load tasks" description="Check your connection, then try again." onRetry={onRetry} />
        : !result.value.items.length ? <StageEmptyState level={3} compact framed art="nothingAssigned" title="No committee tasks yet" description="Assign the first tasks to get your committee going, and they show up here with who owes what." action={<Link className="button button--secondary button--sm" to="/tasks?view=unit&new=1">New task</Link>} />
        : <div className={enter}>
          <RowList label="Committee tasks">{result.value.items.map((t: TaskSummary) => <Row key={t.id} to={'/tasks/' + t.id} icon={<ListChecks size={18} strokeWidth={1.75} />} title={t.title}
            meta={[reference(t.reference, 'task'), t.assigneeName ?? 'Unassigned', dueText(t)].filter(Boolean).join(' · ')} value={<StatusPill state={t.state} />} label={`Open ${t.title}`} />)}</RowList>
          {result.value.total > result.value.items.length ? <p className="committee-note" role="status">Showing {result.value.items.length} of {result.value.total}.</p> : null}
        </div>}
    </Section>
  </>
}

function CommitteeHandoffs({ api, termId, units, epoch, onRetry }: Section & { api?: HandoffsApi; termId: string; units: Unit[] }) {
  const result = useLoaded(termId + ':handoffs', epoch, api ? () => api.list(termId, 'incoming', null, 1) : null)
  const ids = new Set(units.map(u => u.id))
  const items = result?.value?.items.filter((h: HandoffView) => ids.has(h.receiverUnitId)) ?? []
  return <Section title="Incoming requests" count={items.length || undefined} action={items.length ? <Link to="/working-together/handoffs">See all</Link> : undefined}>
    {!api ? unavailable('Handover requests')
      : !result ? <Skeleton rows={2} label="Loading handoffs" />
      : result.error ? <InlineError title="Couldn't load handoffs" description="Check your connection, then try again." onRetry={onRetry} />
      : !items.length ? <StageEmptyState level={3} compact framed art="noRequests" title="No incoming requests" description="Nothing has come in from other committees recently." action={<Link className="button button--secondary button--sm" to="/working-together/handoffs">All requests</Link>} />
      : <><p className="committee-note">These are recent requests to your committees.</p><RowList label="Incoming requests">{items.map(h => <HandoffSummary key={h.id} h={h} />)}</RowList></>}
  </Section>
}
