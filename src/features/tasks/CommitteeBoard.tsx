import { useEffect, useState } from 'react'
import { Link } from 'react-router'
import { Avatar, StatusPill } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { formatDue } from '../shared/dates'
import { followRead } from '../../lib/readCache'
import type { ServerFilters } from '../shared/serverList'
import { TaskQuickMenu } from './TaskQuickMenu'
import type { TaskSummary, TasksApi } from './api'
import './committeeBoard.css'

const openStates = ['todo', 'in_progress', 'blocked', 'ready_for_review']
const lanes = [
  { id: 'todo', title: 'To do', states: ['todo'] },
  { id: 'doing', title: 'Doing', states: ['in_progress', 'blocked'] },
  { id: 'checked', title: 'Being checked', states: ['ready_for_review'] },
] as const
const pageSize = 20, maxPages = 6

/** Every open committee task, up to 120, so the board and the people view are not cut off at one page. */
async function readOpen(list: NonNullable<TasksApi['list']>, termId: string, filters: ServerFilters) {
  const read = (page: number) => list(termId, page, 'unit', { ...filters, states: filters.states?.length ? filters.states : openStates })
  // Most committees fit in two pages, so the second is asked for along with the first.
  const [first, second] = await Promise.all([read(1), read(2)])
  const pages = Math.min(maxPages, Math.ceil(first.total / pageSize))
  const rest = [second, ...await Promise.all(Array.from({ length: Math.max(0, pages - 2) }, (_, i) => read(i + 3)))]
  const seen = new Map<string, TaskSummary>()
  for (const page of [first, ...rest]) for (const task of page.items) seen.set(task.id, task)
  return { items: [...seen.values()], total: first.total }
}

type Props = { api: TasksApi; termId: string; filters: ServerFilters; epoch: number; onChanged: () => void }

function Card({ task, api, termId, onChanged, showWho }: { task: TaskSummary; showWho: boolean } & Pick<Props, 'api' | 'termId' | 'onChanged'>) {
  const due = task.dueAt ?? task.dueOn
  return <li className="cb-card">
    <Link className="cb-card__link" to={'/tasks/' + task.id}>{task.title}</Link>
    <TaskQuickMenu id={task.id} title={task.title} api={api} termId={termId} onChanged={onChanged} />
    <p className="cb-card__meta">
      {showWho ? task.assigneeName ? <span className="cb-card__who"><Avatar name={task.assigneeName} size="sm" />{task.assigneeName}</span> : <span className="cb-warn">No one yet</span> : <StatusPill state={task.state} />}
      <span className={task.overdue ? 'cb-late' : due ? undefined : 'cb-warn'}>{due ? formatDue(due) : 'No due date'}</span>
      {showWho && task.state === 'blocked' ? <StatusPill state="blocked" /> : null}
    </p>
  </li>
}

/** Committee tasks as a board (To do, Doing, Being checked) or grouped by the person doing them. */
export function CommitteeBoard({ layout, api, termId, filters, epoch, onChanged }: Props & { layout: 'board' | 'person' }) {
  const signature = JSON.stringify(filters)
  const [state, setState] = useState<{ items: TaskSummary[]; total: number } | 'error' | null>(null)
  const list = api.list!
  useEffect(() => {
    return followRead('task.open', [termId, signature], () => readOpen(list, termId, JSON.parse(signature) as ServerFilters), setState, () => setState(old => old && old !== 'error' ? old : 'error'), epoch)
  }, [list, termId, signature, epoch])
  if (!state) return <SectionLoader rows={5} label="Loading your committee's tasks" />
  if (state === 'error') return <InlineError title="Couldn't load your committee's tasks" description="Check your connection, then try again." onRetry={onChanged} />
  const { items, total } = state
  if (!items.length) return <StageEmptyState framed art="nothingAssigned" title="No open tasks here" description="Your committee has nothing open right now." />
  const more = total > items.length ? <p className="cb-more">This shows the first {items.length} of {total} open tasks. Switch to List to see the rest.</p> : null

  if (layout === 'person') {
    const people = new Map<string, TaskSummary[]>()
    for (const task of items) people.set(task.assigneeName ?? '', [...(people.get(task.assigneeName ?? '') ?? []), task])
    return <div className="cb-people">
      {[...people].sort(([a], [b]) => !a ? -1 : !b ? 1 : a.localeCompare(b)).map(([name, tasks]) => <section key={name} aria-label={name || 'No one yet'}>
        <h2 className="cb-lane__title">{name ? <Avatar name={name} size="sm" /> : null}{name || 'No one yet'}<span className="tnum">{tasks.length}</span></h2>
        <ul className="cb-cards">{tasks.map(task => <Card key={task.id} task={task} api={api} termId={termId} onChanged={onChanged} showWho={false} />)}</ul>
      </section>)}
      {more}
    </div>
  }
  return <>
    <div className="cb">{lanes.map(lane => {
      const tasks = items.filter(task => (lane.states as readonly string[]).includes(task.state))
      return <section key={lane.id} className="cb-lane" aria-label={lane.title}>
        <h2 className="cb-lane__title">{lane.title}<span className="tnum">{tasks.length}</span></h2>
        {tasks.length ? <ul className="cb-cards">{tasks.map(task => <Card key={task.id} task={task} api={api} termId={termId} onChanged={onChanged} showWho />)}</ul> : <p className="cb-none">Nothing here right now.</p>}
      </section>
    })}</div>
    {more}
  </>
}
