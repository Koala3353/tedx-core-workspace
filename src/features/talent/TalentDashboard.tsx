import { Suspense, useCallback, useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router'
import { BellRing, Check, Mic, Phone, Plus, Star } from 'lucide-react'
import { Button, Card, Row, RowList, StatusPill, toast } from '../../components/stage'
import { Skeleton } from '../../components/stage/states/Loading'
import { EmptyState, ErrorState } from '../../components/FeedbackState'
import { formatDay, formatDue } from '../shared/dates'
import { manilaToday } from '../../lib/format'
import { lazyExport } from '../../lib/appUpdate'
import { directCompletionInput, type TasksApi } from '../tasks/api'
import { TaskQuickMenu } from '../tasks/TaskQuickMenu'
import type { SpeakerPortalApi, SpeakerTracker, TalentDashboard, TalentTask } from '../speaker-portal/api'
import { AssigneeChip, assigneeColour } from '../speaker-portal/SpeakerTrackerPage'
import '../tasks/tasks.css'
import './talent.css'

// Only opened from "Add task", so it loads on demand.
const TaskEditor = lazyExport(() => import('../tasks/TaskEditor'), 'TaskEditor')

type Load = { state: 'loading' } | { state: 'error' } | { state: 'missing' }
  | { state: 'ready'; data: TalentDashboard; speakers: SpeakerTracker | null }

const closed = (t: TalentTask) => t.state === 'done' || t.state === 'cancelled'

/**
 * Work > Talent Management. Heads and PMs see every Talent Management task and can star the important
 * ones; members see their own tasks plus the starred ones. Everyone sees the speaker lineup, each speaker
 * coloured by the member assigned to them.
 */
export function TalentDashboardPage({ api, tasks, termId }: { api: SpeakerPortalApi; tasks: TasksApi; termId: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [revision, setRevision] = useState(0)
  const [creating, setCreating] = useState(false)
  const refresh = useCallback(() => setRevision(n => n + 1), [])
  useEffect(() => {
    let live = true
    void Promise.all([api.readDashboard(termId), api.readTracker(termId).catch(() => null)])
      .then(([data, speakers]) => { if (live) setLoad(data ? { state: 'ready', data, speakers } : { state: 'missing' }) })
      .catch(() => { if (live) setLoad({ state: 'error' }) })
    return () => { live = false }
  }, [api, termId, revision])

  const head = <header className="talent-head">
    <div><h2>Talent Management</h2><p>Your tasks, the speaker lineup, and what the committee is working on.</p></div>
    {load.state === 'ready' ? <div className="talent-head__actions">
      <Link className="button button--secondary" to="/event/speakers"><Mic className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Speakers</Link>
      {tasks.execute ? <Button icon={<Plus aria-hidden="true" />} aria-expanded={creating} onClick={() => setCreating(c => !c)}>Add task</Button> : null}
    </div> : null}
  </header>

  if (load.state === 'loading') return <div className="talent">{head}<Skeleton rows={5} label="Loading Talent Management" /></div>
  if (load.state === 'missing') return <div className="talent">{head}<EmptyState title="Not switched on yet" description="Refresh in a minute. If it still shows this, tell WebDev." /></div>
  if (load.state === 'error') return <div className="talent">{head}<ErrorState title="Couldn't load Talent Management"
    description="Only Talent Management members and PMs can open this. If you're one of them, check your connection and try again."
    action={<Button variant="secondary" onClick={refresh}>Try again</Button>} /></div>

  const { data, speakers } = load
  return <div className="talent">
    {head}
    {creating ? <section className="talent-create" aria-label="New Talent Management task">
      <h3>New task</h3>
      <Suspense fallback={<Skeleton rows={3} label="Loading the task form" />}>
        <TaskEditor api={tasks} termId={termId} prefill={data.unitId ? { leadUnitId: data.unitId } : undefined}
          onCancel={() => setCreating(false)} onSaved={() => { setCreating(false); refresh(); toast('Task added') }} />
      </Suspense>
    </section> : null}
    {!data.remindersOn ? <Card className="talent-nudge">
      <BellRing className="talent-nudge__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
      <div><h3>Get a reminder before your tasks are due</h3><p>Turn on email or Telegram reminders. It takes a minute, and you can turn them off any time.</p></div>
      <Link className="button button--secondary" to="/account#alerts">Turn on reminders</Link>
    </Card> : null}
    <MyTasks data={data} tasks={tasks} termId={termId} onChanged={refresh} />
    <Lineup speakers={speakers} canManage={data.canManage} />
    <CommitteeTasks data={data} tasks={tasks} api={api} termId={termId} onChanged={refresh} />
  </div>
}

function MyTasks({ data, tasks, termId, onChanged }: { data: TalentDashboard; tasks: TasksApi; termId: string; onChanged: () => void }) {
  const mine = data.tasks.filter(t => t.mine && !closed(t))
  const today = manilaToday()
  const weekEnd = useMemo(() => { const d = new Date(today + 'T00:00:00+08:00'); d.setUTCDate(d.getUTCDate() + 7); return d.toISOString().slice(0, 10) }, [today])
  const overdue = mine.filter(t => t.overdue).length
  const soon = mine.filter(t => !t.overdue && (t.dueOn ?? t.dueAt?.slice(0, 10) ?? '9999') <= weekEnd).length
  return <section className="talent-section" aria-labelledby="talent-mine">
    <h3 id="talent-mine">My tasks</h3>
    <ul className="talent-tiles">
      <li data-tone={overdue ? 'accent' : undefined}><strong className="tnum">{overdue}</strong><span>Overdue</span></li>
      <li data-tone={soon ? 'warn' : undefined}><strong className="tnum">{soon}</strong><span>Due in the next 7 days</span></li>
      <li><strong className="tnum">{mine.length}</strong><span>Open</span></li>
    </ul>
    {mine.length ? <RowList label="My Talent Management tasks">{mine.map(t => <TaskLine key={t.id} t={t} tasks={tasks} termId={termId} onChanged={onChanged} />)}</RowList>
      : <p className="talent-muted">Nothing assigned to you right now.</p>}
  </section>
}

function Lineup({ speakers, canManage }: { speakers: SpeakerTracker | null; canManage: boolean }) {
  const list = speakers?.speakers ?? []
  const people = [...new Map(list.filter(s => s.contact).map(s => [s.contact!.membershipId, s.contact!])).values()]
  return <section className="talent-section" aria-labelledby="talent-lineup">
    <div className="talent-section__head"><h3 id="talent-lineup">Speaker lineup</h3>
      {canManage ? <Link to="/event/speakers">{list.length ? 'Edit lineup' : 'Add speakers'}</Link> : null}</div>
    {people.length ? <ul className="talent-legend" aria-label="Who handles which speakers">
      {people.map(p => <li key={p.membershipId}><AssigneeChip contact={p} /><span className="talent-muted tnum">{list.filter(s => s.contact?.membershipId === p.membershipId).length}</span></li>)}
    </ul> : null}
    {!speakers ? <p className="talent-muted">The speaker list didn't load. Open Speakers to see it.</p>
      : list.length ? <ul className="talent-lineup">
        {list.map(s => <li key={s.id} className="talent-speaker" style={s.contact ? { borderLeftColor: assigneeColour(s.contact.membershipId) } : undefined}>
          <div className="talent-speaker__main"><strong>{s.name}</strong><span>{s.talkTitle ?? 'Topic not set yet'}</span></div>
          <div className="talent-speaker__meta">
            {s.phone ? <a href={'tel:' + s.phone.replace(/[^0-9+]/g, '')}><Phone size={14} strokeWidth={1.75} aria-hidden="true" />{s.phone}</a> : <span className="talent-muted">No number yet</span>}
            <AssigneeChip contact={s.contact} />
          </div>
        </li>)}
      </ul>
      : <p className="talent-muted">{canManage ? 'No final speakers yet. Add them on Speakers with their topic and contact number.' : 'No final speakers yet.'}</p>}
  </section>
}

function CommitteeTasks({ data, tasks, api, termId, onChanged }: { data: TalentDashboard; tasks: TasksApi; api: SpeakerPortalApi; termId: string; onChanged: () => void }) {
  const flag = async (t: TalentTask) => {
    const result = await api.setTaskFlag(termId, t.id, !t.flagged)
    if (result.ok) { onChanged(); toast(result.value.flagged ? 'Starred. Everyone in Talent Management sees it here.' : 'No longer starred') }
    else toast(result.error.message || 'Couldn\'t change that. Try again.', { tone: 'error' })
  }
  if (data.canManage) {
    const open = data.tasks.filter(t => !closed(t)), done = data.tasks.filter(t => t.state === 'done')
    return <section className="talent-section" aria-labelledby="talent-all">
      <h3 id="talent-all">All committee tasks</h3>
      <p className="talent-muted">Star a task to mark it important. Members see starred tasks here, along with their own.</p>
      {open.length ? <RowList label="Open Talent Management tasks">{open.map(t => <TaskLine key={t.id} t={t} tasks={tasks} termId={termId} onChanged={onChanged} onFlag={t.canManage ? () => void flag(t) : undefined} showWho />)}</RowList>
        : <p className="talent-muted">No open tasks. Add one with Add task.</p>}
      {done.length ? <details className="talent-done"><summary>Done in the last 2 weeks ({done.length})</summary>
        <RowList label="Recently done">{done.map(t => <TaskLine key={t.id} t={t} tasks={tasks} termId={termId} onChanged={onChanged} showWho />)}</RowList></details> : null}
    </section>
  }
  const flagged = data.tasks.filter(t => t.flagged && !t.mine && !closed(t))
  return <section className="talent-section" aria-labelledby="talent-flagged">
    <h3 id="talent-flagged">Important for the committee</h3>
    {flagged.length ? <RowList label="Important Talent Management tasks">{flagged.map(t => <TaskLine key={t.id} t={t} tasks={tasks} termId={termId} onChanged={onChanged} showWho />)}</RowList>
      : <p className="talent-muted">Nothing starred by your heads right now.</p>}
  </section>
}

function TaskLine({ t, tasks, termId, onChanged, onFlag, showWho }: { t: TalentTask; tasks: TasksApi; termId: string; onChanged: () => void; onFlag?: () => void; showWho?: boolean }) {
  const [busy, setBusy] = useState(false)
  const isClosed = closed(t)
  const due = t.dueAt ?? t.dueOn
  const dueText = due ? isClosed ? 'Due ' + formatDay(due) : formatDue(due) : 'No due date'
  const canTick = !isClosed && t.canCompleteDirectly === true && !!tasks.execute
  async function tick() {
    if (!tasks.execute) return
    setBusy(true)
    const result = await tasks.execute(directCompletionInput(termId, t), crypto.randomUUID())
    setBusy(false)
    if (result.ok) { toast('Done: ' + t.title); onChanged() } else toast(result.error.message || 'Couldn\'t mark it done. Open the task to finish it.', { tone: 'error' })
  }
  const actions = <span className="talent-actions">
    {canTick ? <button type="button" className="talent-tick press" disabled={busy} aria-label={`Mark ${t.title} done`} onClick={() => void tick()}><Check size={16} strokeWidth={2} aria-hidden="true" /></button> : null}
    {onFlag ? <button type="button" className="talent-flag press" aria-pressed={t.flagged} aria-label={t.flagged ? `Unstar ${t.title}` : `Star ${t.title} as important`} onClick={onFlag}>
      <Star size={16} strokeWidth={1.75} fill={t.flagged ? 'currentColor' : 'none'} aria-hidden="true" /></button> : null}
    {!isClosed && tasks.detail && tasks.execute ? <TaskQuickMenu id={t.id} title={t.title} api={tasks} termId={termId} onChanged={onChanged} /> : null}
  </span>
  return <Row to={'/tasks/' + t.id} title={t.title} label={`Open ${t.title}, ${dueText}`} actions={actions}
    meta={<span className="tl-meta"><StatusPill state={t.state} /><span className={t.overdue && !isClosed ? 'tl-row-due--late' : undefined}>{dueText}</span>
      {showWho ? <span>{t.assigneeName ?? 'No one yet'}</span> : null}{t.flagged ? <span className="talent-important">Important</span> : null}</span>} />
}
