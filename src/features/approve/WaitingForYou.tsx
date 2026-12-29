import { useEffect, useState } from 'react'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { ArrowLeft, CalendarClock, Check, Eye, FileCheck2, Package, RotateCcw } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { Avatar, Button, TextAreaField, toast } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { onPageReturn } from '../../lib/pageReturn'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { formatDue } from '../shared/dates'
import { SlideSheet } from '../../components/stage/SlideSheet'
import type { TaskItem, TasksApi } from '../tasks/api'
import { moreTimeRead, type MoreTimeRequest } from '../tasks/moreTime'
import { buildSections } from '../today/model'
import { okDeliverablesRead, overviewRead, usePageRead } from '../today/reads'
import './approve.css'

/** One thing waiting: a task sent for review, a request, or a deliverable. `taskId` can be answered right here. */
type Waiting = { key: string; title: string; who: string; meta: string; late: boolean; href: string; kind: 'task' | 'request' | 'deliverable' | 'publicity' | 'date'; taskId?: string; ask?: MoreTimeRequest }

const kindWords: Record<Waiting['kind'], string> = { task: 'Task sent for review', request: 'Request', deliverable: 'Deliverable', publicity: 'Publicity check', date: 'Asking for more time' }

/** To approve > Waiting for you: the list on the left, the picked item with its answer on the right. */
export function WaitingForYou() {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  return <Body key={context.termId} termId={context.termId} />
}

function Body({ termId }: { termId: string }) {
  const { gateway } = useShellServices()
  const [params, setParams] = useSearchParams()
  const [epoch, setEpoch] = useState(0)
  const [answered, setAnswered] = useState<ReadonlySet<string>>(new Set())
  useEffect(() => onPageReturn(() => setEpoch(n => n + 1)), [])
  const work = usePageRead(gateway?.overview ? overviewRead(gateway.overview, termId) : null, epoch)
  const extra = usePageRead(gateway?.deliverables ? okDeliverablesRead(gateway.deliverables, termId) : null, epoch)
  const dates = usePageRead(gateway?.tasks?.moreTime ? moreTimeRead(gateway.tasks, termId) : null, epoch)
  if (!work.value) return work.error ? <InlineError title="Couldn't load what is waiting for you" description="Check your connection, then try again." onRetry={() => setEpoch(n => n + 1)} />
    : <SectionLoader rows={5} label="Loading what is waiting for you" />

  const items: Waiting[] = [
    ...buildSections(work.value.items, [], []).reviews.map(item => ({
      key: item.key, title: item.title, who: item.person || item.committee || item.title, late: item.late, href: item.href,
      meta: [item.kind === 'review' ? item.committee : item.person, item.when].filter(Boolean).join(', '),
      kind: item.kind === 'task' ? 'task' as const : 'request' as const, taskId: item.kind === 'task' ? item.key.slice('task:'.length) : undefined,
    })),
    ...(extra.value ?? []).map(row => ({ key: row.key, title: row.title, who: row.title, meta: row.meta, late: false, href: row.href, kind: row.kind === 'publicity' ? 'publicity' as const : 'deliverable' as const })),
    ...(dates.value ?? []).map(ask => ({ key: 'date:' + ask.id, title: ask.title, who: ask.requester, meta: `${ask.requester} asks for ${formatDue(ask.proposedDue).replace(/^Due /, '')}`, late: false, href: '/tasks/' + ask.workItemId, kind: 'date' as const, ask })),
  ].filter(item => !answered.has(item.key))

  if (!items.length) return <StageEmptyState framed art="allDone" title="Nothing is waiting for you"
    description={extra.error ? 'Your tasks and requests are clear, but the deliverables couldn\'t be checked. Try again in a moment.' : 'You\'ll be asked here when someone sends work for your OK or another committee needs something.'} />

  const picked = items.find(item => item.key === params.get('item'))
  const shown = picked ?? items[0]
  const pick = (key: string | null) => setParams(previous => {
    const next = new URLSearchParams(previous)
    if (key) next.set('item', key); else next.delete('item')
    return next
  }, { preventScrollReset: true })

  const done = (key: string) => { setAnswered(old => new Set(old).add(key)); pick(null); setEpoch(n => n + 1) }

  return <div className="approve" data-picked={picked ? '' : undefined}>
    <ul className="approve__list" aria-label={`${items.length} waiting for you`}>{items.map(item => <li key={item.key}>
      <button type="button" className="approve__row" aria-current={item.key === shown.key ? 'true' : undefined} onClick={() => pick(item.key)}>
        {item.kind === 'task' || item.kind === 'date' ? <Avatar name={item.who} size="sm" /> : <span className="approve__tile" aria-hidden="true">{item.kind === 'request' ? <Eye size={17} /> : item.kind === 'publicity' ? <FileCheck2 size={17} /> : <Package size={17} />}</span>}
        <span className="approve__txt"><b>{item.title}</b><span>{item.meta || kindWords[item.kind]}</span></span>
        {item.late ? <span className="approve__late">Late</span> : null}
      </button>
    </li>)}</ul>
    <section className="approve__detail" aria-label={shown.title}>
      <button type="button" className="approve__back" onClick={() => pick(null)}><ArrowLeft size={18} aria-hidden="true" />Back to the list</button>
      {shown.ask && gateway?.tasks?.moreTime ? <DateAnswer key={shown.key} ask={shown.ask} api={gateway.tasks.moreTime} onAnswered={() => done(shown.key)} />
        : shown.taskId && gateway?.tasks?.detail && gateway.tasks.execute
        ? <TaskAnswer key={shown.key} id={shown.taskId} api={gateway.tasks} termId={termId} onAnswered={() => done(shown.key)} />
        : <>
          <p className="approve__kind">{kindWords[shown.kind]}</p>
          <h2>{shown.title}</h2>
          <p className="approve__lead">{shown.meta}</p>
          <p className="approve__lead">{shown.kind === 'request' ? 'Requests have their own form and history. Open it to read the answers and decide.' : 'Open it to see the files and the checklist before you answer.'}</p>
          <div className="approve__acts"><Link className="button" to={shown.href}>{shown.kind === 'request' ? 'Open the request' : 'Open the deliverable'}</Link></div>
        </>}
    </section>
  </div>
}

/** Someone asked for a later due date. Agreeing moves the date; the server checks who may decide. */
function DateAnswer({ ask, api, onAnswered }: { ask: MoreTimeRequest; api: NonNullable<TasksApi['moreTime']>; onAnswered: () => void }) {
  async function answer(agree: boolean) {
    const result = await api.decide(ask.id, agree, crypto.randomUUID())
    if (!result.ok) { toast(result.message, { tone: 'error' }); return false }
    toast(result.result === 'changed' ? 'Nothing was moved, because this task changed after they asked.' : agree ? `The new due date is ${formatDue(ask.proposedDue).replace(/^Due /, '')}.` : 'The old date stays, and they have been told.')
    window.setTimeout(onAnswered, 500)
    return true
  }
  return <>
    <p className="approve__kind">{kindWords.date}</p>
    <h2>{ask.title}</h2>
    <dl className="approve__facts">
      <div><dt>Asked by</dt><dd>{ask.requester}</dd></div>
      <div><dt>Due now</dt><dd>{formatDue(ask.currentDue).replace(/^Due /, '')}</dd></div>
      <div><dt>New date</dt><dd>{formatDue(ask.proposedDue).replace(/^Due /, '')}</dd></div>
      {ask.note ? <div><dt>Why</dt><dd>{ask.note}</dd></div> : null}
    </dl>
    <div className="approve__acts">
      <Button icon={<CalendarClock aria-hidden="true" />} pendingLabel="Saving…" successLabel="Moved" onClick={() => answer(true)}>Agree to the new date</Button>
      <Button variant="secondary" pendingLabel="Saving…" successLabel="Saved" onClick={() => answer(false)}>Keep the old date</Button>
      <Link className="button button--quiet" to={'/tasks/' + ask.workItemId}>Open the task</Link>
    </div>
  </>
}

/** A task sent for review, with its answer. The server checks the version and who may accept, as on the task page. */
function TaskAnswer({ id, api, termId, onAnswered }: { id: string; api: TasksApi; termId: string; onAnswered: () => void }) {
  const [state, setState] = useState<{ task: TaskItem | null; error: boolean } | null>(null)
  const [tick, setTick] = useState(0)
  const [returning, setReturning] = useState(false)
  const [approving, setApproving] = useState(false)
  const [note, setNote] = useState('')
  const detail = api.detail!, execute = api.execute!
  useEffect(() => {
    let live = true
    detail(id).then(task => { if (live) setState({ task, error: false }) }, () => { if (live) setState({ task: null, error: true }) })
    return () => { live = false }
  }, [detail, id, tick])
  if (!state) return <SectionLoader rows={4} label="Loading the task" />
  if (state.error) return <InlineError title="Couldn't load this task" description="Check your connection, then try again." onRetry={() => setTick(n => n + 1)} />
  const task = state.task
  if (!task) return <p className="approve__lead">This task can't be opened anymore. Refresh the page.</p>

  const moves = task.progressActions ?? []
  const canAccept = task.state === 'ready_for_review' && moves.includes('done')
  const canReturn = task.state === 'ready_for_review' && moves.includes('in_progress')
  const due = task.dueAt ?? task.dueOn
  const ticked = task.checklist.filter(entry => entry.done).length

  async function answer(to: 'done' | 'in_progress') {
    const reason = to === 'done' ? 'Accepted' : note.trim() ? `Sent back for changes: ${note.trim()}` : 'Sent back for changes'
    const result = await execute({ command: 'transition', termId, id, version: task!.version, data: { state: to, reason, evidence: task!.evidence ?? '' } }, crypto.randomUUID())
    if (!result.ok) {
      const stale = result.error.kind === 'stale_version' || result.error.kind === 'conflict'
      toast(stale ? 'Someone just changed this task. Check it again before you answer.' : result.error.message, { tone: 'error' })
      if (stale) setTick(n => n + 1)
      return false
    }
    // Approving moves on by itself once the check has formed (see the pop-up below).
    if (to === 'in_progress') { toast('Sent back. It\'s in progress again.'); window.setTimeout(onAnswered, 500) }
    return true
  }

  return <>
    <p className="approve__kind">Task sent for review</p>
    <h2>{task.title}</h2>
    {task.summary ? <p className="approve__lead">{task.summary}</p> : null}
    <dl className="approve__facts">
      <div><dt>Sent by</dt><dd>{task.assigneeName ?? 'No one is assigned'}</dd></div>
      <div><dt>Due</dt><dd>{due ? formatDue(due).replace(/^Due /, '') : 'No due date'}</dd></div>
      {task.checklist.length ? <div><dt>Checklist</dt><dd>{ticked} of {task.checklist.length} done</dd></div> : null}
      {task.evidence ? <div><dt>Their note</dt><dd>{task.evidence}</dd></div> : null}
    </dl>
    {returning ? <TextAreaField placeholder="Example: Please use the new logo and add the date" id="approve-note" label="What should change?" rows={3} maxLength={300} value={note} onChange={event => setNote(event.target.value)} hint="They see this in the task's history." /> : null}
    <div className="approve__acts">
      {returning ? <>
        <Button pendingLabel="Sending back…" successLabel="Sent back" onClick={() => answer('in_progress')}>Send back</Button>
        <Button variant="quiet" onClick={() => setReturning(false)}>Cancel</Button>
      </> : <>
        {canAccept ? <Button icon={<Check aria-hidden="true" />} onClick={() => setApproving(true)}>Approve</Button> : null}
        {canReturn ? <Button variant="secondary" icon={<RotateCcw aria-hidden="true" />} onClick={() => setReturning(true)}>Send back</Button> : null}
        <Link className="button button--quiet" to={'/tasks/' + id}>Open the task</Link>
      </>}
    </div>
    {canAccept ? <SlideSheet open={approving} onClose={() => setApproving(false)} title="Approve this task?" description="It counts as done once you approve it, and it can't be reopened after that."
      action="approve" doneLabel="Approved" onConfirm={() => answer('done')} onDone={() => { toast('Approved. It counts as done.'); onAnswered() }} /> : null}
    {!canAccept ? <p className="approve__lead">{task.state === 'ready_for_review' ? 'Some checks on this one aren\'t finished. Open the task to see what is left.' : 'This task has already been answered.'}</p> : null}
  </>
}
