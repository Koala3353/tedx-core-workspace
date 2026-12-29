import { useEffect, useState, type ReactNode } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { Target } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { TasksApi, TaskSummary } from '../tasks/api'
import { NoDueDate, readUndated, undated } from '../tasks/NoDueDate'
import type { Deliverable, DeliverablesApi, Filters } from '../deliverables/api'
import type { HandoffsApi, HandoffView } from '../handoffs/api'
import { dateLabel } from '../deliverables/DeliverableFacts'
import { stateWords, stuckReason } from '../deliverables/flow'
import { HandoffSummary } from '../handoffs/HandoffScreens'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { formatDay, formatDue } from '../shared/dates'
import { refreshKey, settled } from '../shared/settled'
import { QuickLinks } from '../committee-links/QuickLinks'
import type { CommitteeLinksApi } from '../committee-links/api'
import { Avatar, Row, RowList, StatusPill } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { useShellServices } from '../../app/shellServices'
import { buildSections } from '../today/model'
import { followRead } from '../../lib/readCache'
import { okDeliverablesRead, overviewRead, usePageRead } from '../today/reads'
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
    return followRead('committee.part', [scope], load, value => setState({ key, value, error: false }), () => setState({ key, value: null, error: true }), epoch)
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

export function CommitteePage(apis: Apis) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  if (isGuest(context)) return <div className="committee-shell"><PageHeading title="Your committee" /><StageEmptyState framed art="noAccess" title="No committee for guests" description="Guests aren't part of a committee. Use the links that were shared with you instead." action={<Link className="button button--secondary" to="/shared">Shared with me</Link>} /></div>
  return <CommitteeBody key={context.termId + context.termMembershipId} {...apis} termId={context.termId} />
}

function CommitteeBody({ tasks, deliverables, handoffs, links, termId }: Apis & { termId: string }) {
  const [reload, setReload] = useState(0)
  useAutoRefresh(() => setReload(n => n + 1))
  const readOptions = tasks?.options
  const again = () => setReload(n => n + 1)
  const units = useLoaded(termId + ':units', reload, readOptions ? () => readOptions(termId).then(o => (o?.units ?? []).filter(u => u.canManage).map(({ id, name }) => ({ id, name }))) : null)
  // The sections load side by side but appear together, so nothing jumps while you start reading.
  const list = tasks?.list
  const open = useLoaded(termId + ':tasks', reload, list ? () => readOpenTasks(list, termId) : null)
  const settling = !!list && !open
  const heading = <PageHeading title="Your committee" description="Who is doing what, and what needs you." />
  if (!readOptions) return <div className="committee-shell">{heading}<StageEmptyState framed art="offline" title="Couldn't load your committee" description="The connection isn't available right now. Please try again later." action={<Link className="button button--secondary" to="/">Go to Today</Link>} /></div>
  if (!units) return <div className="committee-shell">{heading}<SectionLoader rows={4} label="Loading your committees" /></div>
  if (units.error || !units.value) return <div className="committee-shell">{heading}<InlineError title="Couldn't load your committees" description="Check your connection, then try again." onRetry={again} /></div>
  if (!units.value.length) return <div className="committee-shell">{heading}<StageEmptyState framed art="noAccess" title="You don't head a committee" description="This page is for committee heads. If you head one this term, ask an admin to update the roster." action={<Link className="button button--secondary" to="/deliverables?mine=1">Deliverables involving my committee</Link>} /></div>
  const managed = units.value
  return <div className="committee-shell">
    <PageHeading title={managed.length === 1 ? managed[0].name : 'Your committees'} description={managed.length === 1 ? 'Who is doing what, and what needs you.' : `You lead ${managed.map(u => u.name).join(', ')}.`}
      actions={<Link className="button button--secondary" to="/committee/tasks?new=1">Assign a task</Link>} />
    {settling ? <SectionLoader rows={6} label="Loading your committee" /> : null}
    <div className="committee-two" hidden={settling}>
      <div className="committee-page">
        <NeedsYourOk epoch={reload} termId={termId} />
        <FixFirst epoch={reload} onSaved={again} api={tasks} termId={termId} />
        <CommitteeTasks epoch={reload} onRetry={again} api={tasks} termId={termId} />
        <CommitteeHandoffs epoch={reload} onRetry={again} api={handoffs} termId={termId} units={managed} />
      </div>
      <div className="committee-page">
        {managed.slice(0, maxUnits).map(unit => <CommitteeDeliverables key={unit.id} epoch={reload} onRetry={again} api={deliverables} termId={termId} unit={unit} many={managed.length > 1} />)}
        {links ? managed.slice(0, maxUnits).map(unit => <QuickLinks key={'links' + unit.id} compact api={links} termId={termId} unitId={unit.id} unitName={unit.name} />) : null}
        {managed.length > maxUnits ? <p className="committee-note">Showing the first {maxUnits} committees. Use the deliverables committee filter for the others.</p> : null}
      </div>
    </div>
  </div>
}

type Section = { epoch: number; onRetry: () => void }

const unavailable = (what: string) => <StageEmptyState level={3} compact framed title={what + ' unavailable'} description="The connection isn't available right now. Please try again later." />

function deliverableState(item: Deliverable) {
  if (stuckReason(item)) return <StatusPill state="blocked" />
  if (item.overdue) return <StatusPill state="overdue" label="Overdue" />
  return <StatusPill {...stateWords(item)} />
}

/** The committee's next deliverables: the first three that are still open. */
function CommitteeDeliverables({ api, termId, unit, many, epoch, onRetry }: Section & { api?: DeliverablesApi; termId: string; unit: Unit; many: boolean }) {
  const result = useLoaded(termId + unit.id, epoch, api ? () => api.list(termId, { ...noFilters, unit: unit.id }) : null)
  const path = '/committee/tasks?view=deliverables&unit=' + unit.id
  const items = (result?.value?.items ?? []).filter((item: Deliverable) => item.workflowState !== 'accepted' && item.workflowState !== 'cancelled').slice(0, 3)
  return <Section title={many ? `Next for ${unit.name}` : 'Next deliverables'} action={result?.value?.items.length ? <Link to={path}>See all</Link> : undefined}>
    {!api ? unavailable('Deliverables')
      : !result ? <SectionLoader rows={2} label="Loading deliverables" />
      : result.error || !result.value ? <InlineError title="Couldn't load deliverables" description="Check your connection, then try again." onRetry={onRetry} />
      : !items.length ? <p className="committee-note">{result.value.items.length ? 'Every deliverable here is finished.' : 'Nothing is led by this committee yet.'}</p>
      : <RowList label={unit.name + ' deliverables'}>{items.map((item: Deliverable) => <Row key={item.id} to={'/deliverables/' + item.id} icon={<Target size={18} strokeWidth={1.75} />}
        title={item.title} meta={<>{dateLabel(item.dueAt, item.dueOn)} {deliverableState(item)}</>} label={`Open ${item.title}`} chevron={false} />)}</RowList>}
  </Section>
}

const closed = new Set(['done', 'completed', 'cancelled', 'accepted', 'approved', 'closed'])

/** Open tasks per person, worst first: overdue, then stuck, then everything else. From the first page of committee tasks. */
function owes(items: TaskSummary[]) {
  const people = new Map<string, { name: string; open: number; overdue: number; stuck: number; checking: number }>()
  for (const t of items) {
    if (closed.has(t.state)) continue
    const name = t.assigneeName ?? 'Unassigned'
    const row = people.get(name) ?? { name, open: 0, overdue: 0, stuck: 0, checking: 0 }
    row.open++; if (t.overdue) row.overdue++; if (t.state === 'blocked') row.stuck++; if (t.state === 'ready_for_review') row.checking++
    people.set(name, row)
  }
  return [...people.values()].sort((a, b) => (a.name === 'Unassigned' ? -1 : 0) - (b.name === 'Unassigned' ? -1 : 0) || b.overdue - a.overdue || b.stuck - a.stuck || b.open - a.open || a.name.localeCompare(b.name))
}

/** Work waiting for the head's answer: the first three, then the rest under To approve. */
function NeedsYourOk({ termId, epoch }: { termId: string; epoch: number }) {
  const { gateway } = useShellServices()
  const work = usePageRead(gateway?.overview ? overviewRead(gateway.overview, termId) : null, epoch)
  const extra = usePageRead(gateway?.deliverables ? okDeliverablesRead(gateway.deliverables, termId) : null, epoch)
  const items = [
    ...(work.value ? buildSections(work.value.items, [], []).reviews.map(item => ({ key: item.key, title: item.title, who: item.person || item.title, meta: [item.person || item.committee, item.when].filter(Boolean).join(' · ') })) : []),
    ...(extra.value ?? []).map(row => ({ key: row.key, title: row.title, who: row.title, meta: row.meta })),
  ]
  if (!items.length) return null
  return <Section title="Needs your OK" count={items.length} action={<Link to="/approve">See all</Link>}>
    <RowList label="Needs your OK">{items.slice(0, 3).map(item => <Row key={item.key} to={'/approve?item=' + encodeURIComponent(item.key)} icon={<Avatar name={item.who} size="sm" />} title={item.title} meta={item.meta} />)}</RowList>
  </Section>
}

/** Who is doing what: open, late and stuck per person, from up to 100 open tasks. */
/** Every open committee task (up to 100) and the ones without a date. Two sections share this one read. */
async function readOpenTasks(list: NonNullable<TasksApi['list']>, termId: string) {
  const read = (page: number) => list(termId, page, 'unit', { states: ['todo', 'in_progress', 'blocked', 'ready_for_review'] })
  const [first, second] = await Promise.all([read(1), read(2)])
  const rest = await Promise.all(Array.from({ length: Math.min(3, Math.max(0, Math.ceil(first.total / 20) - 2)) }, (_, i) => read(i + 3)))
  const items = [...new Map([first, second, ...rest].flatMap(page => page.items).map(task => [task.id, task])).values()]
  return { total: first.total, items, undated: items.length >= first.total ? items.filter(undated) : await readUndated(list, termId) }
}

function CommitteeTasks({ api, termId, epoch, onRetry }: Section & { api?: TasksApi; termId: string }) {
  const list = api?.list
  const result = useLoaded(termId + ':tasks', epoch, list ? () => readOpenTasks(list, termId) : null)
  const items = result?.value?.items ?? []
  const people = owes(items)
  return <Section title="Who is doing what" count={people.length || undefined} action={people.length ? <Link to="/committee/tasks">Open the board</Link> : undefined}>
    {!list ? unavailable('Tasks')
      : !result ? <SectionLoader rows={4} label="Loading tasks" />
      : result.error || !result.value ? <InlineError title="Couldn't load tasks" description="Check your connection, then try again." onRetry={onRetry} />
      : !people.length ? <StageEmptyState level={3} compact framed art="nothingAssigned" title="No open tasks yet" description="Nothing is open in your committee right now. Assign a task, and you'll see who is doing it." action={<Link className="button button--secondary button--sm" to="/committee/tasks?new=1">New task</Link>} />
      : <>
        <table className="committee-people">
          <thead><tr><th scope="col">Person</th><th scope="col">Open</th><th scope="col">Being checked</th><th scope="col">Status</th></tr></thead>
          <tbody>{people.map(p => <tr key={p.name}>
            <th scope="row"><span>{p.name === 'Unassigned' ? <i className="committee-nobody" aria-hidden="true" /> : <Avatar name={p.name} size="sm" />}{p.name === 'Unassigned' ? 'No one yet' : p.name}</span></th>
            <td className="tnum">{p.open}</td><td className="tnum">{p.checking}</td>
            <td>{p.name === 'Unassigned' ? <StatusPill state="not_started" tone="warn" label="Needs a person" /> : p.overdue ? <StatusPill state="overdue" label={`${p.overdue} late`} /> : p.stuck ? <StatusPill state="blocked" label={`${p.stuck} stuck`} /> : <span className="committee-ok">On track</span>}</td>
          </tr>)}</tbody>
        </table>
        {result.value.total > items.length ? <p className="committee-note">Counted from the first {items.length} of {result.value.total} open tasks.</p> : null}
      </>}
  </Section>
}

/** Tasks that can't move yet: nobody is doing them, or nobody gets a reminder about them. */
function FixFirst({ api, termId, epoch, onSaved }: { api?: TasksApi; termId: string; epoch: number; onSaved: () => void }) {
  const list = api?.list
  const open = useLoaded(termId + ':tasks', epoch, list ? () => readOpenTasks(list, termId) : null)?.value
  const nobody = (open?.items ?? []).filter(t => !t.assigneeName && t.state !== 'ready_for_review').slice(0, 5)
  if (!api || !open || (!open.undated.length && !nobody.length)) return null
  return <>
    {nobody.length ? <Section title="No one is doing these" count={nobody.length}>
      <RowList label="Tasks without a person">{nobody.map(t => <Row key={t.id} title={t.title} meta={dueText(t)} value={<Link className="button button--secondary button--sm" to={`/tasks/${t.id}?assign=1`} aria-label={`Assign ${t.title}`}>Assign</Link>} />)}</RowList>
    </Section> : null}
    {open.undated.length ? <NoDueDate tasks={open.undated} api={api} termId={termId} onSaved={onSaved} /> : null}
  </>
}

function CommitteeHandoffs({ api, termId, units, epoch, onRetry }: Section & { api?: HandoffsApi; termId: string; units: Unit[] }) {
  const result = useLoaded(termId + ':handoffs', epoch, api ? () => api.list(termId, 'incoming', null, 1) : null)
  const ids = new Set(units.map(u => u.id))
  const items = result?.value?.items.filter((h: HandoffView) => ids.has(h.receiverUnitId)) ?? []
  return <Section title="Incoming requests" count={items.length || undefined} action={items.length ? <Link to="/approve?view=handovers">See all</Link> : undefined}>
    {!api ? unavailable('Handover requests')
      : !result ? <SectionLoader rows={2} label="Loading handoffs" />
      : result.error ? <InlineError title="Couldn't load handoffs" description="Check your connection, then try again." onRetry={onRetry} />
      : !items.length ? <StageEmptyState level={3} compact framed art="noRequests" title="No incoming requests" description="Nothing has come in from other committees recently." action={<Link className="button button--secondary button--sm" to="/approve?view=handovers">All handovers</Link>} />
      : <><p className="committee-note">These are recent requests to your committees.</p><RowList label="Incoming requests">{items.map(h => <HandoffSummary key={h.id} h={h} />)}</RowList></>}
  </Section>
}
