import { useEffect, useState } from 'react'
import { Status } from '../../components/Status'
import { Link, useRouteLoaderData } from 'react-router'
import { PageHeading, Panel } from '../../components/Page'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { TasksApi, TaskSummary } from '../tasks/api'
import type { Deliverable, DeliverablesApi, Filters } from '../deliverables/api'
import type { HandoffsApi, HandoffView } from '../handoffs/api'
import { DeliverableFacts } from '../deliverables/DeliverableFacts'
import { HandoffSummary } from '../handoffs/HandoffScreens'
import { WorkReference } from '../work-references/WorkReference'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { formatDay, formatDue } from '../shared/dates'
import { refreshKey, settled } from '../shared/settled'
import { useListEnter } from '../../components/useListEnter'
import { QuickLinks } from '../committee-links'
import type { CommitteeLinksApi } from '../committee-links/api'
import { EmptyBoard, EmptyInbox, EmptyTasks, NoAccess } from '../../components/illustrations'
import { Avatar, Row, RowList, StatusPill } from '../../components/stage'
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

const retry = (onRetry: () => void) => <button className="button button--secondary" type="button" onClick={onRetry}>Try again</button>

export function CommitteePage(apis: Apis) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  if (isGuest(context)) return <><PageHeading title="My committee" /><EmptyState illustration={<NoAccess />} title="No committee for guests" description="Guests aren't part of a committee. Use the links that were shared with you." action={<Link className="button button--secondary" to="/shared">Shared with me</Link>} /></>
  return <CommitteeBody key={context.termId + context.termMembershipId} {...apis} termId={context.termId} />
}

function CommitteeBody({ tasks, deliverables, handoffs, links, termId }: Apis & { termId: string }) {
  const [reload, setReload] = useState(0)
  useAutoRefresh(() => setReload(n => n + 1))
  const readOptions = tasks?.options
  const again = () => setReload(n => n + 1)
  const units = useLoaded(termId + ':units', reload, readOptions ? () => readOptions(termId).then(o => (o?.units ?? []).filter(u => u.canManage).map(({ id, name }) => ({ id, name }))) : null)
  const heading = <PageHeading title="My committee" description="Who owes what, your quick links, deliverables and incoming requests." />
  if (!readOptions) return <>{heading}<EmptyState title="Couldn't load your committee" description="The connection isn't available right now. Try again later." action={<Link className="button button--secondary" to="/">Back to Overview</Link>} /></>
  if (!units) return <>{heading}<LoadingState title="Loading your committees" /></>
  if (units.error || !units.value) return <>{heading}<ErrorState title="Couldn't load your committees" description="Check your connection, then try again." action={<button className="button button--secondary" type="button" onClick={() => setReload(n => n + 1)}>Try again</button>} /></>
  if (!units.value.length) return <>{heading}<EmptyState illustration={<NoAccess />} title="You don't head a committee" description="This page is for committee heads. If you head one this term, ask an admin to update the roster." action={<Link className="button button--secondary" to="/deliverables?mine=1">Deliverables involving my committee</Link>} /></>
  const managed = units.value
  return <>
    {heading}
    <p className="committee-lead">You lead {managed.map(u => u.name).join(', ')}.</p>
    <div className="committee-page">
      <CommitteeTasks epoch={reload} onRetry={again} api={tasks} termId={termId} />
      {links ? managed.slice(0, maxUnits).map(unit => <QuickLinks key={'links' + unit.id} compact api={links} termId={termId} unitId={unit.id} unitName={unit.name} />) : null}
      {managed.slice(0, maxUnits).map(unit => <CommitteeDeliverables key={unit.id} epoch={reload} onRetry={again} api={deliverables} termId={termId} unit={unit} />)}
      {managed.length > maxUnits ? <p className="muted">Showing the first {maxUnits} committees. Use the deliverables committee filter for the others.</p> : null}
      <CommitteeHandoffs epoch={reload} onRetry={again} api={handoffs} termId={termId} units={managed} />
    </div>
  </>
}

type Section = { epoch: number; onRetry: () => void }

function CommitteeDeliverables({ api, termId, unit, epoch, onRetry }: Section & { api?: DeliverablesApi; termId: string; unit: Unit }) {
  const result = useLoaded(termId + unit.id, epoch, api ? () => api.list(termId, { ...noFilters, unit: unit.id }) : null)
  const all = <Link className="button button--secondary" to={'/deliverables?unit=' + unit.id}>All {unit.name} deliverables</Link>
  return <Panel title={unit.name + ' deliverables'} className="committee-section">
    {!api ? <EmptyState title="Deliverables unavailable" description="The connection isn't available right now. Try again later." />
      : !result ? <LoadingState title="Loading deliverables" />
      : result.error || !result.value ? <ErrorState title="Couldn't load deliverables" description="Check your connection, then try again." action={retry(onRetry)} />
      : !result.value.items.length ? <EmptyState illustration={<EmptyBoard />} title="No deliverables yet" description="Nothing led by or involving this committee yet." action={all} />
      : <><p role="status">{result.value.total} {result.value.total === 1 ? 'deliverable' : 'deliverables'}{result.value.total > result.value.items.length ? ` · showing ${result.value.items.length}` : ''}</p>
        <div className="deliverable-list">{result.value.items.map((item: Deliverable) => <article className="panel deliverable-row" key={item.id}>
          <h3><Link to={'/deliverables/' + item.id}>{item.title}</Link></h3>
          <WorkReference compact reference={item.reference} id={item.id} kind="deliverable" />
          <p>{item.nextAction}</p><DeliverableFacts item={item} />
        </article>)}</div>{all}</>}
  </Panel>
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
  const all = <Link className="button button--secondary" to="/tasks?view=unit">All committee tasks</Link>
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
    {people.length ? <RowList title="Who owes what" count={people.length} action={<Link to="/tasks?view=unit">See tasks</Link>}>
      {people.map(p => <Row key={p.name} icon={<Avatar name={p.name} size="sm" />} title={p.name}
        meta={[`${p.open} to do`, p.overdue ? `${p.overdue} overdue` : null, p.stuck ? `${p.stuck} stuck` : null].filter(Boolean).join(' · ')}
        value={p.overdue ? <StatusPill state="overdue" label={`${p.overdue} overdue`} /> : p.stuck ? <StatusPill state="blocked" label={`${p.stuck} stuck`} /> : undefined}
        to="/tasks?view=unit" label={`${p.name}: ${p.open} to do${p.overdue ? `, ${p.overdue} overdue` : ''}. Open committee tasks`} />)}
    </RowList> : null}
    {partial && people.length ? <p className="muted committee-note">Counted from the first {items.length} of {result?.value?.total} tasks.</p> : null}
    <Panel title="Committee tasks" className="committee-section">
    {!list ? <EmptyState title="Tasks unavailable" description="The connection isn't available right now. Try again later." />
      : !result ? <LoadingState title="Loading tasks" />
      : result.error || !result.value ? <ErrorState title="Couldn't load tasks" description="Check your connection, then try again." action={retry(onRetry)} />
      : !result.value.items.length ? <EmptyState illustration={<EmptyTasks />} title="No committee tasks yet" description="Assign the first tasks to get your committee going. They show up here with who owes what." action={<Link className="button button--secondary" to="/tasks?view=unit&new=1">New task</Link>} />
      : <><p role="status">{result.value.total} {result.value.total === 1 ? 'task' : 'tasks'}{result.value.total > result.value.items.length ? ` · showing ${result.value.items.length}` : ''}</p>
        <ul className={'committee-list ' + enter}>{result.value.items.map((t: TaskSummary) => <li key={t.id}>
          <h3><Link to={'/tasks/' + t.id}>{t.title}</Link></h3>
          <WorkReference compact reference={t.reference} id={t.id} kind="task" />
          <p className="committee-meta"><Status state={t.state} /> <span>{t.assigneeName ?? 'Unassigned'} · {dueText(t)}</span></p>
        </li>)}</ul>{all}</>}
    </Panel>
  </>
}

function CommitteeHandoffs({ api, termId, units, epoch, onRetry }: Section & { api?: HandoffsApi; termId: string; units: Unit[] }) {
  const result = useLoaded(termId + ':handoffs', epoch, api ? () => api.list(termId, 'incoming', null, 1) : null)
  const ids = new Set(units.map(u => u.id))
  const items = result?.value?.items.filter((h: HandoffView) => ids.has(h.receiverUnitId)) ?? []
  const all = <Link className="button button--secondary" to="/working-together/handoffs">All requests</Link>
  return <Panel title="Incoming requests" className="committee-section">
    {!api ? <EmptyState title="Handover requests unavailable" description="The connection isn't available right now. Try again later." />
      : !result ? <LoadingState title="Loading handoffs" />
      : result.error ? <ErrorState title="Couldn't load handoffs" description="Check your connection, then try again." action={retry(onRetry)} />
      : !items.length ? <EmptyState illustration={<EmptyInbox />} title="No incoming requests" description="Nothing has come in from other committees recently." action={all} />
      : <><p className="muted">Recent requests to your committees.</p><ul className="committee-list">{items.map(h => <HandoffSummary key={h.id} h={h} />)}</ul>{all}</>}
  </Panel>
}
