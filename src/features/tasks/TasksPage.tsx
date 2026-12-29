import { useCallback, useEffect, useState } from 'react'
import { Link, useNavigate, useRouteLoaderData } from 'react-router'
// Inside a view page (src/app/views) this page's own ?view= is read and written as ?tab=.
import { useScopedSearchParams as useSearchParams, ViewActions } from '../../app/views/ViewPage'
import { Package, Plus } from 'lucide-react'
import type { WorkspaceContext } from '../auth/gateway'
import { LoadingState, ErrorState, EmptyState } from '../../components/FeedbackState'
import { EmptyResults, ListToolbar } from '../../components/list'
import { Button, Row, RowList, SegmentedTabs, SectionLoader, StatusPill, stateLabel } from '../../components/stage'
import { useShellServices } from '../../app/shellServices'
import { formatDay, formatDue } from '../shared/dates'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { refreshKey, settled } from '../shared/settled'
import { committeeChips, compactFilters, resolveUnits, stateChips, toolbarState, useMyUnits, useServerFilters, type ServerFilters } from '../shared/serverList'
import { followRead, peekRead } from '../../lib/readCache'
import { Pager } from '../shared/Pager'
import { OverflowMenu } from '../shared/OverflowMenu'
import { TaskEditor } from './TaskEditor'
import { TaskQuickMenu } from './TaskQuickMenu'
import { CommitteeBoard } from './CommitteeBoard'
import { safeStorage } from '../../lib/clientState'
import type { TasksApi, OwnedTask, TaskPage } from './api'
import type { FilesApi } from '../files/api'
import { WorkCsvDownload } from '../exports/WorkCsvDownload'
import type { OperationalExport } from '../exports/operational'
import { parseFilters, type Deliverable } from '../deliverables/api'
import { stateWords } from '../deliverables/flow'
import { EmptySearch, EmptyTasks, AllDone, NothingShared } from '../../components/illustrations'
import './tasks.css'

const taskViews = [['assigned', 'Assigned to me'], ['watching', 'Shared with me'], ['overdue', 'Overdue'], ['created', 'Created by me'], ['unit', 'Committee tasks']] as const
type TaskView = typeof taskViews[number][0]
const taskStates = [['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Stuck'], ['ready_for_review', 'Ready for review'], ['done', 'Done'], ['cancelled', 'Cancelled']] as const
const filterKeys = ['unit', 'state'] as const
type Loaded = { key: string; items: (TaskPage['items'][number] | OwnedTask)[]; total: number; unfilteredTotal?: number; facets?: TaskPage['facets']; error: boolean }

const layouts = [{ value: 'board', label: 'Board' }, { value: 'list', label: 'List' }, { value: 'person', label: 'By person' }] as const
type Layout = typeof layouts[number]['value']
const layoutKey = 'tedx-committee-tasks-layout'
function savedLayout(): Layout {
  const kept = safeStorage.get(layoutKey)
  return layouts.some(l => l.value === kept) ? kept as Layout : window.matchMedia('(max-width: 60rem)').matches ? 'list' : 'board'
}

/**
 * /tasks is everyone's My tasks, with chips for shared, overdue and created. `committee` is the
 * Committee tasks page: every task of the committee as a board, a list or by person.
 */
export function TasksPage({ api, files, exportCsv, committee = false }: { api: TasksApi; files?: FilesApi; exportCsv?: OperationalExport; committee?: boolean }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const view: TaskView = committee ? 'unit' : taskViews.some(([v]) => v === params.get('view') && v !== 'unit') ? params.get('view') as TaskView : 'assigned'
  const [layout, setLayout] = useState<Layout>(savedLayout)
  const parsed = Number(params.get('page') ?? 1)
  const page = Number.isInteger(parsed) && parsed >= 1 && parsed <= 10000 ? parsed : 1
  const [reload, setReload] = useState(0)
  const [creating, setCreating] = useState(params.get('new') === '1' || params.get('compose') === '1')
  // Quick add hands off here as ?compose=1&title=&due=&committee=<unitId>; read once, then drop the params.
  const [prefill, setPrefill] = useState(() => params.get('compose') === '1' ? { title: (params.get('title') ?? '').slice(0, 240), dueOn: /^\d{4}-\d{2}-\d{2}$/.test(params.get('due') ?? '') ? params.get('due')! : '', leadUnitId: params.get('committee') ?? '' } : undefined)
  useEffect(() => {
    if (params.get('compose') !== '1') return
    // "Add" is on every page, this one included: open the form here too, and leave one that is already open alone.
    if (!creating) { setPrefill(params.get('compose') === '1' ? { title: (params.get('title') ?? '').slice(0, 240), dueOn: /^\d{4}-\d{2}-\d{2}$/.test(params.get('due') ?? '') ? params.get('due')! : '', leadUnitId: params.get('committee') ?? '' } : undefined); setCreating(true) }
    window.scrollTo({ top: 0 })
    const next = new URLSearchParams(params)
    for (const k of ['compose', 'title', 'due', 'committee']) next.delete(k)
    setParams(next, { replace: true })
  }, [params, setParams, creating])
  // Search, committee and status narrow every view on the server. "Committee tasks" is already a view here.
  const myUnits = useMyUnits(api.list ? api.myUnits : undefined, context.termId)
  // In the Committee view a new task is for the committee you head, not a personal one (UX proposal 2026-12).
  // Heads mostly create tasks for their members, so New task starts on the committee they head in every view.
  const headOf = myUnits.units.find(u => u.head)?.id
  const committeeDefault = headOf ? { leadUnitId: headOf } : undefined
  const filter = useServerFilters({ storageKey: 'tasks:' + context.termId, keys: filterKeys })
  const unitIds = resolveUnits(filter.values.unit, myUnits.units)
  const filters: ServerFilters = { q: filter.query, units: unitIds, states: filter.values.state ? [filter.values.state] : undefined }
  const filterSignature = JSON.stringify(filters)
  // Only core members can create tasks (create_task needs a core membership); guests only see theirs.
  const member = 'memberId' in context
  const canCreate = !!api.execute && member
  const key = refreshKey(context.termId + ':' + (member ? context.memberId : context.guestAccessId) + ':' + page + ':' + view + ':' + filterSignature, reload)
  // Coming back to the list shows what it showed last time straight away; the reads below refresh it quietly.
  const [state, setState] = useState<Loaded | null>(() => {
    const last = api.list ? peekRead<Omit<Loaded, 'key' | 'error'>>('task.list', [context.termId, page, view, compactFilters(filters)]) : undefined
    return last ? { key, ...last, error: false } as Loaded : null
  })
  const [counts, setCounts] = useState<Partial<Record<TaskView, number>>>(() => Object.fromEntries(taskViews.flatMap(([v]) => {
    const last = peekRead<{ total: number }>('task.list', [context.termId, 1, v, compactFilters(filters)])
    return last ? [[v, last.total]] : []
  })))
  useAutoRefresh(() => setReload(n => n + 1), { paused: creating })
  const waiting = filter.values.unit !== '' && !myUnits.ready
  useEffect(() => {
    if (waiting) return
    let active = true
    const f = JSON.parse(filterSignature) as ServerFilters
    void (api.list ? api.list(context.termId, page, view, f) : api.read(context.termId, page)).then(r => { if (active) setState({ key, ...r, error: false }) }).catch(() => { if (active) setState(prev => prev && !prev.error && prev.key.split('#')[0] === key.split('#')[0] ? prev : { key, items: [], total: 0, error: true }) })
    return () => { active = false }
  }, [api, context.termId, page, view, key, filterSignature, waiting])
  useEffect(() => {
    if (!api.list || waiting || committee) return
    let active = true
    const list = api.list
    const f = JSON.parse(filterSignature) as ServerFilters
    void Promise.all(taskViews.filter(([v]) => v !== 'unit').map(([v]) => list(context.termId, 1, v, f).then(r => [v, r.total] as const).catch(() => null))).then(rows => { if (active) setCounts(Object.fromEntries(rows.filter(r => r !== null))) })
    return () => { active = false }
  }, [api, context.termId, reload, filterSignature, waiting, committee])
  const current = settled(state, key)
  const move = useCallback((p: number) => setParams(prev => { const next = new URLSearchParams(prev); next.set('view', view); next.set('page', String(p)); return next }), [setParams, view])
  const showView = (v: TaskView) => setParams(prev => { const next = new URLSearchParams(prev); next.set('view', v); next.delete('page'); return next })
  const toolbar = toolbarState(filter, [committeeChips(current?.facets?.units, myUnits.units, filter.values.unit), stateChips(current?.facets?.states, taskStates, filter.values.state)])
  const views = taskViews.filter(([value]) => value !== 'unit' && (member || value !== 'created'))
  const cards = committee && layout !== 'list' && !!api.list

  return <div className="tl">
    <header className={`tl-head${committee ? ' tl-head--committee' : ''}`}>
      <h1>{committee ? 'Committee tasks' : member ? 'My tasks' : 'Tasks'}</h1>
      <ViewActions>{canCreate ? <Button variant={creating ? 'secondary' : 'primary'} className="covered-by-add" icon={<Plus aria-hidden="true" />} aria-expanded={creating} onClick={() => setCreating(c => !c)}>New task</Button> : null}
      {exportCsv ? <OverflowMenu><WorkCsvDownload api={exportCsv} context={context} kind="task" /></OverflowMenu> : null}</ViewActions>
      {committee ? null : <p>What you're working on, and what's shared with you.</p>}
    </header>
    {creating && canCreate ? <section className="tl-create" aria-label="New task"><h2>New task</h2>
      {/* Wait for the viewer's committees: the form reads its starting committee once, when it opens. */}
      {!myUnits.ready ? <SectionLoader rows={4} label="Opening the form" /> : <TaskEditor api={api} files={files} termId={context.termId} prefill={{ ...prefill, leadUnitId: prefill?.leadUnitId || committeeDefault?.leadUnitId }} onCancel={() => setCreating(false)} onSavedAnother={() => setReload(n => n + 1)} onSaved={id => void navigate('/tasks/' + id)} />}</section> : null}
    {api.list && !committee ? <div className="tl-chips" role="group" aria-label="Which tasks">
      {views.map(([value, label]) => <button key={value} type="button" className="tl-chip" aria-pressed={view === value} onClick={() => showView(value)}>
        {label}{typeof counts[value] === 'number' ? <span className="tl-chip__n" aria-label={`, ${counts[value]}`}>{counts[value]}</span> : null}
      </button>)}
    </div> : null}
    {api.list ? <ListToolbar filter={toolbar} label="Search tasks" placeholder="Search by title or person" noun={['task', 'tasks']}
      actions={committee ? <div className="tl-layout"><SegmentedTabs as="radio" size="sm" label="Show tasks as" value={layout} onChange={value => { setLayout(value); safeStorage.set(layoutKey, value) }} options={layouts.map(l => ({ value: l.value, label: l.label }))} /></div> : undefined}
      count={!cards && !current ? 'hidden' : cards ? 'hidden' : current && !current.error ? { shown: current.total, total: current.unfilteredTotal ?? current.total } : undefined} /> : null}
    {cards ? waiting ? <SectionLoader rows={5} label="Loading your committee's tasks" /> : <CommitteeBoard layout={layout === 'person' ? 'person' : 'board'} api={api} termId={context.termId} filters={filters} epoch={reload} onChanged={() => setReload(n => n + 1)} />
      : !current ? <LoadingState title="Loading tasks" rows={4} />
      : current.error ? <ErrorState title="Couldn't load tasks" description="Check your connection and try again." action={<Button variant="secondary" onClick={() => setReload(n => n + 1)}>Try again</Button>} />
      : <>
        {current.items.length ? <RowList plain label="Tasks">{current.items.map(t => <TaskRow key={t.id} mine={!committee && view === 'assigned'} task={t} api={api} termId={context.termId} onChanged={() => setReload(n => n + 1)} />)}</RowList>
          : current.total ? <EmptyState illustration={<EmptySearch />} title="Nothing on this page" description="The list changed while you were browsing." action={<Button variant="secondary" onClick={() => move(1)}>Go to the first page</Button>} />
          : filter.active ? <EmptyResults query={filter.query} noun="tasks" onClear={() => filter.clear()} />
          : <EmptyState illustration={view === 'overdue' ? <AllDone /> : view === 'watching' ? <NothingShared /> : <EmptyTasks />} title={emptyTitle(view)} description={emptyText(view, !member)}
            action={canCreate && !creating && view !== 'overdue' ? <Button variant="secondary" icon={<Plus aria-hidden="true" />} onClick={() => setCreating(true)}>Create a task</Button> : undefined} />}
        <Pager label="Task pages" page={page} total={current.total} onMove={move} />
      </>}
    {member && !committee ? <MyDeliverables termId={context.termId} memberId={context.memberId} /> : null}
  </div>
}

function TaskRow({ task: t, api, termId, onChanged, mine = false }: { mine?: boolean; task: TaskPage['items'][number] | OwnedTask; api: TasksApi; termId: string; onChanged: () => void }) {
  const state = 'state' in t ? t.state : 'category' in t ? t.category : 'todo'
  const closed = ['done', 'cancelled', 'completed', 'approved'].includes(state)
  const due = t.dueAt ?? t.dueOn
  const dueText = due ? closed ? 'Due ' + formatDay(due) : formatDue(due) : 'No due date'
  const who = 'assigneeName' in t ? t.assigneeName ?? 'No one yet' : null
  const late = t.overdue && !closed
  // The status sits in the meta line, not trailing, so long titles keep their width on small phones.
  const menu = !closed && api.detail && api.execute
  return <Row to={'/tasks/' + t.id} chevron={!menu} title={t.title} label={`Open ${t.title}, ${dueText}, ${stateLabel(state)}`}
    actions={menu ? <TaskQuickMenu id={t.id} title={t.title} api={api} termId={termId} onChanged={onChanged} /> : undefined}
    meta={<span className="tl-meta"><StatusPill state={state} /><span className={late ? 'tl-row-due--late' : undefined}>{dueText}</span>{who && !mine ? <span>{who}</span> : null}{t.reference?.value ? <span>{t.reference.value}</span> : null}</span>} />
}

/** Members can't find their deliverables elsewhere, so the Tasks tab lists the ones they own. */
function MyDeliverables({ termId, memberId }: { termId: string; memberId: string }) {
  const api = useShellServices().gateway?.deliverables
  const [items, setItems] = useState<{ list: Deliverable[]; total: number } | null>(null)
  useEffect(() => {
    if (!api) return
    return followRead('deliverables.owned', [termId, memberId], () => api.list(termId, { ...parseFilters('owner=' + memberId) }), r => setItems({ list: r.items.slice(0, 3), total: r.total }), () => setItems(null))
  }, [api, termId, memberId])
  if (!api || !items) return null
  const all = '/deliverables?owner=' + memberId
  return <RowList title="My deliverables" count={items.total} action={items.total > 3 ? <Link to={all}>See all</Link> : undefined}>
    {items.list.length ? items.list.map(d => <Row key={d.id} to={'/deliverables/' + d.id} icon={<Package />} title={d.title}
      meta={[d.dueAt || d.dueOn ? formatDue(d.dueAt ?? d.dueOn) : 'No due date', d.leadUnit?.name].filter(Boolean).join(' · ')}
      value={<StatusPill {...stateWords(d)} />} />)
      : <Row title="Nothing yet" meta="You don't own any open deliverables." icon={<Package />} />}
  </RowList>
}

function emptyTitle(view: TaskView) { return view === 'assigned' ? 'Nothing assigned to you yet' : view === 'overdue' ? 'Nothing overdue' : view === 'created' ? 'You haven\'t created any tasks' : view === 'watching' ? 'Nothing shared with you yet' : 'No committee tasks yet' }
function emptyText(view: TaskView, guest = false) { return view === 'assigned' ? (guest ? 'The organizer who invited you assigns tasks here.' : 'Your committee head assigns tasks, but you can also create one yourself.') : view === 'overdue' ? 'You\'re all caught up.' : view === 'created' ? 'None of the tasks you created are open.' : view === 'watching' ? 'You aren\'t helping on any open tasks.' : 'The committees you manage have no open tasks.' }
