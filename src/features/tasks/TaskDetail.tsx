import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Link, useParams, useRouteLoaderData } from 'react-router'
import { AlertTriangle, CalendarDays, Clock3, FileText, Info, Layers, Link2, ListChecks, Pencil, ShieldCheck, User, UserRoundX, Users, Waypoints } from 'lucide-react'
import { Button, Checklist, CopyButton, Disclosure, StatusPill, toast } from '../../components/stage'
import { ErrorState, EmptyState, LoadingState } from '../../components/FeedbackState'
import { NoAccess } from '../../components/illustrations'
import { appPath } from '../../lib/basePath'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { PublishedStatus } from '../admin/process/ProcessPage'
import type { ProcessApi } from '../admin/process/api'
import { PublicityGate } from '../publicity/Publicity'
import type { PublicityApi } from '../publicity/api'
import { FinanceGate } from '../finance/FinanceDesk'
import type { FinanceApi } from '../finance/api'
import { TaskHandoffs } from '../handoffs/HandoffScreens'
import type { HandoffsApi } from '../handoffs/api'
import type { TimelineApi } from '../timeline/api'
import { ContributionTerms } from '../synergies/ContributionTerms'
import type { SynergiesApi } from '../synergies/api'
import { Files } from '../files/Files'
import type { FilesApi } from '../files/api'
import { Comments } from '../comments/Comments'
import type { CommentsApi } from '../comments/api'
import { WorkReference } from '../work-references/WorkReference'
import { RefreshButton } from '../shared/RefreshButton'
import { formatDay, formatDue, isManilaToday } from '../shared/dates'
import { refreshKey, settled } from '../shared/settled'
import { dateLabel } from '../deliverables/DeliverableFacts'
import { Dependencies } from './Dependencies'
import type { DependenciesApi } from './dependenciesApi'
import { TaskEditor } from './TaskEditor'
import { TaskDock, movesFor } from './TaskDock'
import { BoardField, boardSummary, useBoardsApi, useItemBoards } from './BoardField'
import type { TaskItem, TaskOptions, TaskState, TasksApi, TaskInput } from './api'
import { useShellServices } from '../../app/shellServices'
import { fromOverview } from '../today/model'
import './tasks.css'

type Check = TaskItem['checklist'][number]

export function TaskDetail({ process, api, comments, files, synergies, dependencies, timeline, handoffs, finance, publicity }: {
  process?: ProcessApi; publicity?: PublicityApi; finance?: FinanceApi; handoffs?: HandoffsApi; timeline?: TimelineApi; api: TasksApi
  comments?: CommentsApi; files?: FilesApi; synergies?: SynergiesApi; dependencies?: DependenciesApi
}) {
  const { taskId = '' } = useParams()
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  const guest = isGuest(context)
  const me = 'memberId' in context ? context.memberId : context.guestAccessId
  const [reload, setReload] = useState(0)
  const [mode, setMode] = useState<{ edit: boolean; assign?: boolean }>({ edit: false })
  const [handoffPending, setHandoffPending] = useState(false)
  const [dependencyPending, setDependencyPending] = useState(false)
  const [dependencyEpoch, setDependencyEpoch] = useState(0)
  const [conflict, setConflict] = useState(false)
  const key = refreshKey(taskId + ':' + me, reload)
  const [state, setState] = useState<{ key: string; item: TaskItem | null; error: boolean } | null>(null)
  const [refreshFailed, setRefreshFailed] = useState<string | null>(null)
  const [options, setOptions] = useState<TaskOptions | null>(null)
  const boardsApi = useBoardsApi()
  const [boardEpoch, setBoardEpoch] = useState(0)
  const boards = useItemBoards(guest ? undefined : boardsApi, taskId, boardEpoch)

  useEffect(() => {
    let active = true
    void Promise.resolve(api.detail?.(taskId) ?? null).then(item => { if (active) { setState({ key, item, error: false }); setRefreshFailed(null) } }).catch(() => {
      if (!active) return
      // A failed refresh keeps the last good copy on screen and says so in a toast.
      setRefreshFailed(key); setState(prev => settled(prev, key)?.item ? prev : { key, item: null, error: true })
    })
    return () => { active = false }
  }, [api, taskId, key])
  useEffect(() => {
    if (guest || !api.options) return
    let live = true
    void api.options(context.termId).then(o => { if (live) setOptions(o) }).catch(() => { /* Names are a nicety; the page works without them. */ })
    return () => { live = false }
  }, [api, context.termId, guest])

  const current = settled(state, key)
  const item = current?.item ?? null
  const shown = current?.key ?? key
  const failedRefresh = refreshFailed === key && !!current && current.key !== key
  const refresh = useCallback(() => setReload(n => n + 1), [])
  useEffect(() => {
    if (!failedRefresh) return
    toast('Couldn\'t refresh. Showing what you last saw.', { tone: 'error', action: { label: 'Try again', run: refresh } })
  }, [failedRefresh, refresh])

  // Undo: once the fresh copy lands, offer to go back when the server allows that move.
  const undo = useRef<{ from: TaskState; message: string; id: string } | null>(null)
  // After accepting one review, offer the next item still waiting for this person's OK.
  const overview = useShellServices().gateway?.overview
  const [nextReview, setNextReview] = useState<{ forId: string; href: string; count: number } | null>(null)
  const findNextReview = useCallback((doneId: string) => {
    if (!overview) return
    void overview.read(context.termId).then(result => {
      const now = new Date()
      const left = result.items.filter(row => row.lane !== 'waiting').map(row => fromOverview(row, now)).filter(row => row.review && !row.href.includes(doneId))
      setNextReview(left.length ? { forId: doneId, href: left[0].href, count: left.length } : null)
    }, () => setNextReview(null))
  }, [overview, context.termId])
  useEffect(() => {
    const u = undo.current
    if (!item || !u || u.id !== item.id) return
    undo.current = null
    const back = movesFor(item).includes(u.from) && u.from !== 'blocked'
    if (!back || !api.execute) { toast(u.message); return }
    const version = item.version, exec = api.execute
    toast(u.message, { action: { label: 'Undo', run: async () => {
      const input: TaskInput = { command: 'transition', termId: context.termId, id: item.id, version, data: { state: u.from, reason: 'Undone', evidence: item.evidence ?? '' } }
      const result = await exec(input, crypto.randomUUID())
      if (result.ok) { toast('Undone.'); refresh() } else toast(result.error.message, { tone: 'error' })
    } } })
  }, [item, api, context.termId, refresh])

  if (!current) return <LoadingState title="Loading task" />
  if (current.error) return <ErrorState title="Couldn't load this task" description="Check your connection and try again." action={<Button variant="secondary" onClick={refresh}>Try again</Button>} />
  if (!item) return <EmptyState illustration={<NoAccess />} title="Task cannot be shown" description="The address is unavailable or your access changed. No private details are shown."
    action={<Link className="button button--secondary" to={guest ? '/shared' : '/tasks'}>{guest ? 'Shared with me' : 'My tasks'}</Link>} />

  if (mode.edit && !guest && item.canEdit) return <div className="td td--edit">
    <TaskEditor key={shown + ':' + item.version} api={api} termId={context.termId} item={item} timeline={timeline} openAssign={mode.assign}
      onCancel={() => setMode({ edit: false })} onSaved={() => { setMode({ edit: false }); refresh() }} onReload={refresh} />
  </div>

  return <TaskView key={item.id} item={item} shown={shown} options={options} api={api} context={context} guest={guest} conflict={conflict}
    onConflict={() => setConflict(true)} onReload={() => { setConflict(false); refresh() }} onEdit={assign => setMode({ edit: true, assign })}
    onChanged={(from, message) => { undo.current = { from, message, id: item.id }; if (from === 'ready_for_review') findNextReview(item.id); else setNextReview(null); refresh() }}
    nextReview={nextReview?.forId === item.id && item.state === 'done' ? nextReview : null}
    more={<>
      <Disclosure title="Details" icon={<Info aria-hidden="true" />}>
        <TaskFacts item={item} options={options} />
        <PublishedStatus api={process} kind="task" state={item.state} />
        <WorkReference reference={item.reference} id={item.id} kind="task" />
      </Disclosure>
      {dependencies ? <Disclosure title="Needs first" icon={<Waypoints aria-hidden="true" />} meta={item.dependencyBlocked ? 'Waiting' : undefined}>
        <div inert={handoffPending || undefined}><Dependencies key={shown} api={dependencies} id={taskId} onPendingChange={setDependencyPending} onSaved={() => { setDependencyEpoch(n => n + 1); refresh() }} /></div>
      </Disclosure> : null}
      {handoffs && !guest ? <Disclosure title="Requests to other committees" icon={<Users aria-hidden="true" />}>
        <TaskHandoffs api={handoffs} termId={context.termId} id={taskId} canStart={item.state === 'done' && item.ownerId === me} onPendingChange={setHandoffPending} />
      </Disclosure> : null}
      {synergies && item.contributionId ? <Disclosure title="Agreement with another committee" icon={<Layers aria-hidden="true" />}>
        <ContributionTerms key={shown + dependencyEpoch} api={synergies} id={item.contributionId} />
      </Disclosure> : null}
      {files ? <Disclosure title="Files and links" icon={<FileText aria-hidden="true" />}><Files api={files} workId={taskId} allowDrive bare /></Disclosure> : null}
      <SignOffs item={item} publicity={publicity} finance={finance} termId={context.termId} />
      {!guest && boards && boards.available.length ? <Disclosure title="Show on board" icon={<CalendarDays aria-hidden="true" />} meta={boardSummary(boards)}>
        <BoardField id={item.id} loaded={boards} onReload={() => setBoardEpoch(n => n + 1)} onSaved={() => setBoardEpoch(n => n + 1)} idPrefix={'task-boards-' + item.id} />
      </Disclosure> : null}
      <div className="td-more__foot"><span className="muted">Updated {dateLabel(item.updatedAt, null)}</span>
        <span data-discard-edits><RefreshButton disabled={dependencyPending || handoffPending} onRefresh={refresh} /></span></div>
    </>}
    comments={comments} onTicked={refresh} />
}

/** Review panels only when one applies. "Not required" never shows. */
function SignOffs({ item, publicity, finance, termId }: { item: TaskItem; publicity?: PublicityApi; finance?: FinanceApi; termId: string }) {
  const gates = item.reviewGates
  const needPublicity = !!publicity && !!gates && gates.publicity !== 'not_required'
  const needFinance = !!finance && !!gates && gates.finance !== 'not_required'
  if (!needPublicity && !needFinance) return null
  const waiting = [needPublicity && gates!.publicity !== 'verified' ? 'Publicity' : '', needFinance && gates!.finance !== 'verified' ? 'Budget' : ''].filter(Boolean)
  return <Disclosure title="Sign-offs" icon={<ShieldCheck aria-hidden="true" />} meta={waiting.length ? 'Waiting' : 'Approved'}>
    <div className="td-gates">
      {needPublicity ? <PublicityGate api={publicity!} term={termId} id={item.id} applicability={gates!.publicity} /> : null}
      {needFinance ? <FinanceGate api={finance!} term={termId} id={item.id} applicability={gates!.finance} /> : null}
      <p className="muted td-gates__note">Finishing the task doesn't approve it. The sign-off is separate.</p>
    </div>
  </Disclosure>
}

function TaskFacts({ item, options }: { item: TaskItem; options: TaskOptions | null }) {
  const unit = (id: string | null) => id ? options?.units.find(u => u.id === id)?.name ?? null : null
  const people = (ids: string[]) => ids.map(id => options?.members.find(m => m.id === id)?.name).filter(Boolean).join(', ')
  return <dl className="td-facts">
    <div><dt>Assigned to</dt><dd>{item.assigneeName ?? 'No one yet'}</dd></div>
    {item.collaborators.length ? <div><dt>Helping</dt><dd>{people(item.collaborators) || `${item.collaborators.length} people`}</dd></div> : null}
    <div><dt>Set by</dt><dd>{item.createdByName ?? item.ownerName}</dd></div>
    {unit(item.leadUnitId) ? <div><dt>Committee</dt><dd>{unit(item.leadUnitId)}</dd></div> : null}
    <div><dt>Aim to finish by</dt><dd>{dateLabel(item.dueAt, item.dueOn)}{item.overdue ? ' (late)' : ''}</dd></div>
    {(item.originalDueOn || item.originalDueAt) && (item.originalDueOn !== item.dueOn || item.originalDueAt !== item.dueAt) ? <div><dt>First planned for</dt><dd>{dateLabel(item.originalDueAt, item.originalDueOn)}</dd></div> : null}
    <div><dt>How it gets finished</dt><dd>{item.taskType === 'governed' ? 'After its Budget or Publicity sign-off is approved' : item.taskType === 'review_required' ? 'A head checks it, then it counts as done' : 'The person doing it marks it done'}</dd></div>
    <div><dt>Who can see it</dt><dd>{item.classification === 'restricted' ? 'Only the people on this task' : 'Everyone in the committee'}</dd></div>
    {item.body ? <div className="td-facts__wide"><dt>Notes</dt><dd className="record-text">{item.body}</dd></div> : null}
    {item.evidence ? <div className="td-facts__wide"><dt>Note for the reviewer</dt><dd className="record-text">{item.evidence}</dd></div> : null}
    {item.contributionId ? <div className="td-facts__wide"><dt>Agreement</dt><dd>Part of an agreement with another committee. <Link to="/working-together?view=contributions">Open requests</Link></dd></div> : null}
    {item.archivedAt ? <div><dt>Archived</dt><dd>{dateLabel(item.archivedAt, null)}</dd></div> : null}
    <div><dt>Saved version</dt><dd className="tnum">{item.version}</dd></div>
  </dl>
}

function TaskView({ item, shown, options, api, context, guest, conflict, onConflict, onReload, onEdit, onChanged, more, comments, onTicked, nextReview }: {
  item: TaskItem; shown: string; options: TaskOptions | null; api: TasksApi; context: WorkspaceContext; guest: boolean; conflict: boolean
  onConflict: () => void; onReload: () => void; onEdit: (assign?: boolean) => void; onChanged: (from: TaskState, message: string) => void
  more: ReactNode; comments?: CommentsApi; onTicked: () => void
  nextReview?: { href: string; count: number } | null
}) {
  const me = 'memberId' in context ? context.memberId : null
  const terminal = item.state === 'done' || item.state === 'cancelled'
  const locked = item.state === 'ready_for_review'
  const canTick = !guest && item.canEdit && !terminal && !locked && !item.archivedAt && !!api.execute
  const [checks, setChecks] = useState<Check[]>(item.checklist)
  const saving = useRef(0)
  const version = useRef(item.version)
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const checklistRef = useRef<HTMLElement>(null)
  // Keep the shown ticks in step with the server copy whenever no tick is in flight.
  useEffect(() => { version.current = item.version; if (!saving.current) setChecks(item.checklist) }, [item.version, item.checklist])

  function tick(id: string, done: boolean) {
    const next = checks.map(c => c.id === id ? { ...c, done } : c)
    setChecks(next)
    if (!api.execute) return
    const exec = api.execute
    saving.current++
    queue.current = queue.current.then(async () => {
      const data = { title: item.title, summary: item.summary, body: item.body, leadUnitId: item.leadUnitId, dueOn: item.dueAt ? null : item.dueOn, dueAt: item.dueAt,
        classification: item.classification, taskType: item.taskType, assigneeId: item.assigneeId, assignedUnitId: item.assignedUnitId, collaborators: item.collaborators,
        checklist: next, reason: 'Checklist updated' }
      const result = await exec({ command: 'update', termId: context.termId, id: item.id, version: version.current, data }, crypto.randomUUID())
      if (result.ok) { version.current = result.value.version; return }
      setChecks(item.checklist)
      if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') onConflict()
      else toast('Couldn\'t save that tick. Try again.', { tone: 'error' })
    }).finally(() => { saving.current--; if (!saving.current) onTicked() })
  }

  const unit = item.leadUnitId ? options?.units.find(u => u.id === item.leadUnitId)?.name : null
  const parent = item.parentId ? options?.parents?.find(p => p.id === item.parentId) : null
  const due = item.dueAt ?? item.dueOn
  const dueTone = item.overdue ? 'danger' : due && isManilaToday(due) ? 'warn' : 'neutral'
  const mine = !!me && item.assigneeId === me
  const description = item.summary || item.body
  const [readMore, setReadMore] = useState(false)
  const long = description.length > 240
  const link = new URL(appPath('/tasks/' + item.id), window.location.origin).href
  const done = checks.filter(c => c.done).length

  return <div className="td">
    {item.needsReassignment && item.canManage ? <div className="td-banner" role="status">
      <UserRoundX aria-hidden="true" />
      <div><p><b>No one is on this task now.</b> The person it was assigned to left the team. Reassign it so it keeps moving.</p>
        <Button variant="secondary" size="sm" onClick={() => onEdit(true)}>Reassign</Button></div>
    </div> : null}

    <div className="td-grid">
      <div className="td-main">
        <header className="td-hero">
          <div className="td-hero__top">
            <div className="td-chips">
              <StatusPill state={item.state} />
              {due ? <StatusPill state={item.overdue ? 'overdue' : 'due'} tone={dueTone} icon={Clock3} label={formatDue(due)} /> : null}
              {unit ? <span className="status status--line">{unit}</span> : null}
            </div>
            <div className="td-hero__tools">
              {!guest && item.canEdit && !item.archivedAt ? <button type="button" className="icon-button td-icon" aria-label="Edit task" onClick={() => onEdit()}><Pencil aria-hidden="true" /></button> : null}
              <CopyButton value={link} label="Link" ariaLabel="Copy task link" />
            </div>
          </div>
          <h1 className="td-title">{item.title}</h1>
          <p className="td-meta">
            <span><User aria-hidden="true" />{mine ? 'You' : item.assigneeName ?? 'No one yet'}</span>
            {due ? <span><CalendarDays aria-hidden="true" />{formatDay(due)}</span> : null}
            {item.ownerName && item.ownerId !== item.assigneeId ? <span><Users aria-hidden="true" />Set by {item.ownerId === me ? 'you' : item.ownerName}</span> : null}
          </p>
          {description ? <>
            <p className="td-desc record-text" data-clamped={long && !readMore ? '' : undefined}>{description}</p>
            {long ? <button type="button" className="td-link" aria-expanded={readMore} onClick={() => setReadMore(!readMore)}>{readMore ? 'Show less' : 'Read more'}</button> : null}
          </> : null}
          {item.parentId ? <p className="td-part"><Link2 aria-hidden="true" /><Link to={'/deliverables/' + item.parentId}>Part of {parent ? parent.name : 'a deliverable'}</Link></p> : null}
        </header>

        {item.state === 'blocked' && item.blockedReason ? <div className="td-note td-note--warn"><AlertTriangle aria-hidden="true" /><p><b>What's in the way:</b> {item.blockedReason}</p></div>
          : item.dependencyBlocked ? <div className="td-note"><Waypoints aria-hidden="true" /><p>Another task has to finish first. Open <b>Needs first</b> below to see which.</p></div> : null}

        {checks.length ? <section className="td-block" ref={checklistRef} aria-labelledby={'cl-' + item.id} tabIndex={-1}>
          <div className="td-block__head"><h2 id={'cl-' + item.id}><ListChecks aria-hidden="true" />Checklist</h2></div>
          <Checklist label="Checklist" items={checks.map(c => ({ id: c.id, label: c.text || 'Untitled item', done: c.done, disabled: !canTick }))} onToggle={tick} />
          {!canTick && !terminal && locked ? <p className="muted td-block__note">The checklist is locked while it's being reviewed.</p> : null}
        </section> : null}

        {comments ? <Comments api={comments} workId={item.id} quickUpdate /> : null}

        <section className="td-more" aria-label="More about this task">
          <h2 className="td-more__h">More</h2>
          <div className="card card--flush td-more__list">{more}</div>
        </section>
      </div>
      <aside className="td-rail" aria-label="Task status and next step">
        <TaskDock key={shown + ':' + item.version} item={item} api={api} termId={context.termId} done={done} total={checks.length} guest={guest}
          ownerName={item.ownerId === me ? 'your head' : item.ownerName} conflict={conflict} onReload={onReload} onChanged={onChanged} onConflict={onConflict} nextReview={nextReview}
          onShowChecklist={() => { const el = checklistRef.current; if (!el) return; el.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' }); el.focus({ preventScroll: true }) }} />
      </aside>
    </div>
  </div>
}
