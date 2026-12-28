import { useCallback, useEffect, useState } from 'react'
import { followRead } from '../../lib/readCache'
import { Link, useLocation, useParams, useRouteLoaderData } from 'react-router'
import { CalendarDays, ClipboardCheck, FileText, Info, ListChecks, Pencil, ShieldCheck, User, Users } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { Button, CopyButton, Disclosure, StatusPill } from '../../components/stage'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { NoAccess } from '../../components/illustrations'
import { appPath } from '../../lib/basePath'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { PublishedStatus } from '../admin/process/ProcessPage'
import type { ProcessApi } from '../admin/process/api'
import { WorkReference } from '../work-references/WorkReference'
import { PublicityGate } from '../publicity/Publicity'
import type { PublicityApi } from '../publicity/api'
import { FinanceGate } from '../finance/FinanceDesk'
import type { FinanceApi } from '../finance/api'
import type { TimelineApi } from '../timeline/api'
import { ContributionsPanel } from '../synergies/ContributionsPanel'
import type { SynergiesApi } from '../synergies/api'
import { Files } from '../files/Files'
import type { FilesApi } from '../files/api'
import { Comments } from '../comments/Comments'
import type { CommentsApi } from '../comments/api'
import { RefreshButton } from '../shared/RefreshButton'
import { formatDay, formatDue } from '../shared/dates'
import { BoardField, boardSummary, useBoardsApi, useItemBoards } from '../tasks/BoardField'
import { ReadinessPanel } from './Readiness'
import type { Readiness, ReadinessApi } from './readiness-api'
import { filterSearch, parseFilters, type DeliverablesApi, type DeliverableDetail, type DeliverableTasks as DeliverableTasksRead } from './api'
import { dateLabel, DeliverableFacts } from './DeliverableFacts'
import { DeliverableEditor } from './DeliverableEditor'
import { DeliverableTasks } from './DeliverableTasks'
import { NextStep } from './NextStep'
import { flowOf, stateWords, stuckReason, type Place } from './flow'
import type { AuthoringContext, DeliverableCommands } from './commands'
import '../tasks/tasks.css'
import './deliverables.css'

type Part = Exclude<Place, 'tasks' | 'edit'>

export function DeliverablePage({ process, api, commands, comments, files, synergies, timeline, finance, publicity, readiness }: { process?: ProcessApi; readiness?: ReadinessApi; publicity?: PublicityApi; finance?: FinanceApi; timeline?: TimelineApi; api: DeliverablesApi; commands?: DeliverableCommands; comments?: CommentsApi; files?: FilesApi; synergies?: SynergiesApi }) {
  const { deliverableId = '' } = useParams(); const location = useLocation()
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const guest = !!context && isGuest(context)
  const member = !!context && 'memberId' in context
  const [negotiationPending, setNegotiationPending] = useState(false)
  const [reload, setReload] = useState(0)
  const [editing, setEditing] = useState(false)
  const [conflict, setConflict] = useState(false)
  const key = deliverableId + ':' + reload + ':' + (context && 'memberId' in context ? context.memberId : context && 'guestAccessId' in context ? context.guestAccessId : '')
  const [state, setState] = useState<{ key: string; data: DeliverableDetail | null; error: boolean } | null>(null)
  const [authoring, setAuthoring] = useState<AuthoringContext | null>(null)
  const boardsApi = useBoardsApi()
  const [boardEpoch, setBoardEpoch] = useState(0)
  const boards = useItemBoards(guest ? undefined : boardsApi, deliverableId, boardEpoch)
  useEffect(() => {
    return followRead('deliverables.detail', [deliverableId], () => api.read(deliverableId), data => setState({ key, data, error: false }), () => setState(prev => prev?.data ? prev : { key, data: null, error: true }), reload)
  }, [api, deliverableId, key, reload])
  useEffect(() => {
    if (!commands || !member || !context) return
    let live = true
    void commands.read(context.termId, deliverableId).then(c => { if (live) setAuthoring(c) }).catch(() => { if (live) setAuthoring(null) })
    return () => { live = false }
  }, [commands, member, context, deliverableId, reload])
  const services = useShellServices()
  const [parts, setParts] = useState<ReadonlySet<Part>>(new Set())
  const [inside, setInside] = useState<{ key: string; id: string; value: DeliverableTasksRead | null } | null>(null)
  const [insideFailed, setInsideFailed] = useState(false)
  const [check, setCheck] = useState<{ id: string; value: Readiness | null } | null>(null)
  useEffect(() => {
    if (!api.tasks) return
    let live = true
    void api.tasks(deliverableId).then(value => { if (live) { setInside({ key, id: deliverableId, value }); setInsideFailed(false) } }).catch(() => { if (live) setInsideFailed(true) })
    return () => { live = false }
  }, [api, deliverableId, key])
  useEffect(() => {
    if (!readiness) return
    let live = true
    void readiness.read(deliverableId).then(value => { if (live) setCheck({ id: deliverableId, value }) }).catch(() => { if (live) setCheck({ id: deliverableId, value: null }) })
    return () => { live = false }
  }, [readiness, deliverableId, key])
  const refresh = useCallback(() => { setConflict(false); setReload(n => n + 1) }, [])
  const from = location.state as { from?: unknown } | null
  const back = guest ? '/shared' : '/deliverables' + filterSearch(parseFilters(typeof from?.from === 'string' ? from.from : ''))
  const loaded = !!state && (state.key === key || state.data?.id === deliverableId)
  const item = loaded ? state!.data : null

  if (!loaded) return <LoadingState title="Loading deliverable" />
  if (state!.error) return <ErrorState title="Couldn't load this deliverable" description="Check your connection and try again." action={<Button variant="secondary" onClick={refresh}>Try again</Button>} />
  if (!item) return <EmptyState illustration={<NoAccess />} title="This deliverable can't be shown" description="It may have been removed, or you no longer have access." action={<Link className="button button--secondary" to={back}>Go back</Link>} />

  if (editing && commands && context && !guest) return <div className="td td--edit">
    <DeliverableEditor key={context.termId + deliverableId} timeline={timeline} api={commands} termId={context.termId} id={deliverableId}
      onCancel={() => setEditing(false)} onSaved={() => { setEditing(false); refresh() }} onReload={refresh} />
  </div>

  const due = item.dueAt ?? item.dueOn
  const me = context && 'memberId' in context ? context.memberId : null
  const link = new URL(appPath('/deliverables/' + item.id), window.location.origin).href
  const requiredGates = item.gates.finance !== 'not_required' || item.gates.publicity !== 'not_required'
  const tasks = inside?.key === key || inside?.id === deliverableId ? inside.value : undefined
  const checks = check?.id === deliverableId ? check.value : null
  const flow = flowOf({ item, authoring, readiness: checks, tasks: tasks ?? null, me })
  const finished = item.workflowState === 'accepted' || item.workflowState === 'cancelled'
  const words = stateWords(item)
  const partProps = (part: Part) => ({ open: parts.has(part), onOpenChange: (open: boolean) => setParts(prev => { const next = new Set(prev); if (open) next.add(part); else next.delete(part); return next }) })
  function go(place: Place) {
    if (place === 'edit') { setEditing(true); return }
    if (place !== 'tasks') setParts(prev => new Set(prev).add(place))
    window.setTimeout(() => {
      const target = document.getElementById('dv-' + place)
      target?.scrollIntoView({ block: 'start', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
      target?.focus({ preventScroll: true })
    }, 30)
  }

  return <div className="td dv">
    <header className="td-hero">
      <div className="td-hero__top">
        <h1 className="td-title">{item.title}</h1>
        <div className="td-hero__tools">
          {authoring?.editable && !item.archivedAt ? <Button variant="secondary" size="sm" icon={<Pencil size={16} aria-hidden="true" />} onClick={() => setEditing(true)}>Edit</Button> : null}
          <CopyButton value={link} label="Copy link" ariaLabel="Copy deliverable link" />
        </div>
      </div>
      <p className="td-meta">
        <StatusPill state={words.state} label={words.label} />
        {due ? <span className={item.overdue && !finished ? 'dv-late' : undefined}><CalendarDays aria-hidden="true" />{item.overdue && !finished ? `${formatDue(due)}, since ${formatDay(due)}` : `Due ${formatDay(due)}`}</span> : <span><CalendarDays aria-hidden="true" />No due date</span>}
        <span><User aria-hidden="true" />{item.owner.id === me ? 'You own this' : `${item.owner.name} owns this`}</span>
        {item.leadUnit ? <span><Users aria-hidden="true" />{item.leadUnit.name}</span> : null}
      </p>
      {item.summary ? <p className="td-desc record-text">{item.summary}</p> : null}
    </header>

    <NextStep key={item.id} flow={flow} item={item} authoring={authoring} commands={commands} readiness={checks} readinessApi={readiness} comments={comments} conflict={conflict}
      stuck={finished ? null : stuckReason(item)} onGo={go} onConflict={() => setConflict(true)} onReload={refresh} onDone={refresh} />

    <div className="dv-grid">
      <div className="dv-grid__tasks" id="dv-tasks" tabIndex={-1}>
        <DeliverableTasks item={item} tasks={tasks} failed={insideFailed} onRetry={refresh} me={me} api={services.gateway?.tasks} termId={context?.termId}
          canAdd={!guest && !!authoring && !finished && !item.archivedAt && item.workflowState !== 'submitted'} onAdded={refresh} />
      </div>
      <section className="td-block dv-grid__side" aria-labelledby={'done-' + item.id}>
        <div className="td-block__head"><h2 id={'done-' + item.id}><ClipboardCheck aria-hidden="true" />What counts as done</h2></div>
        <div className="dv-block">
          <p className="record-text">{item.details ? item.details.acceptanceCriteria ?? 'Nobody has written this yet. Add it before the work is sent for checking.' : 'You can see the summary only.'}</p>
        </div>
      </section>
      <div className="dv-grid__rest">
        {files ? <section className="td-block" aria-labelledby={'files-' + item.id}>
          <div className="td-block__head"><h2 id={'files-' + item.id}><FileText aria-hidden="true" />Files and links</h2></div>
          <div className="dv-block"><Files api={files} workId={deliverableId} allowDrive bare tuckAdd /></div>
        </section> : null}
        {comments ? <Comments key={'c' + reload} api={comments} workId={deliverableId} /> : null}
        <section className="td-more" aria-labelledby={'more-' + item.id}>
          <h2 className="td-more__h" id={'more-' + item.id}>More about this</h2>
          <div className="card card--flush td-more__list">
            <Disclosure title="Purpose, notes and details" icon={<Info aria-hidden="true" />}>
              <DeliverableFacts item={item} />
              <PublishedStatus api={process} kind="deliverable" state={item.workflowState ?? item.readiness} />
              <WorkReference reference={item.reference} id={item.id} kind="deliverable" />
            </Disclosure>
            {synergies && context && !guest ? <div id="dv-help" tabIndex={-1}><Disclosure title="Help from other committees" icon={<Users aria-hidden="true" />} {...partProps('help')}>
              <div inert={negotiationPending || undefined} className="dv-embed"><ContributionsPanel key={context.termId + deliverableId} api={synergies} termId={context.termId} parentId={deliverableId} onPendingChange={setNegotiationPending} /></div>
            </Disclosure></div> : null}
            {requiredGates && context && (publicity || finance) ? <div id="dv-approvals" tabIndex={-1}><Disclosure title="Budget and publicity approvals" icon={<ShieldCheck aria-hidden="true" />} {...partProps('approvals')}>
              <div className="td-gates">
                {publicity && item.gates.publicity !== 'not_required' ? <PublicityGate api={publicity} term={context.termId} id={deliverableId} applicability={item.gates.publicity} /> : null}
                {finance && item.gates.finance !== 'not_required' ? <FinanceGate api={finance} term={context.termId} id={deliverableId} applicability={item.gates.finance} /> : null}
                <p className="muted td-gates__note">Finishing the tasks doesn't approve these, because each approval is separate.</p>
              </div>
            </Disclosure></div> : null}
            {readiness ? <div id="dv-checks" tabIndex={-1}><Disclosure title="All the checks" icon={<ListChecks aria-hidden="true" />} {...partProps('checks')}>
              {parts.has('checks') ? <ReadinessPanel key={key} api={readiness} files={files} id={deliverableId} onChanged={refresh} /> : null}
            </Disclosure></div> : null}
            {!guest && boards && boards.available.length ? <Disclosure title="Show on board" icon={<CalendarDays aria-hidden="true" />} meta={boardSummary(boards)}>
              <BoardField id={item.id} loaded={boards} onReload={() => setBoardEpoch(n => n + 1)} onSaved={() => setBoardEpoch(n => n + 1)} idPrefix={'deliv-boards-' + item.id} />
            </Disclosure> : null}
            <div className="td-more__foot"><span className="muted">Updated {dateLabel(item.updatedAt, null)}</span>
              <span data-discard-edits><RefreshButton disabled={negotiationPending} onRefresh={refresh} /></span></div>
          </div>
        </section>
      </div>
    </div>
  </div>
}
