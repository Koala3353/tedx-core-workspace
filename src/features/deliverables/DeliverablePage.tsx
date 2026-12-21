import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useLocation, useParams, useRouteLoaderData } from 'react-router'
import { AlertTriangle, CalendarDays, ClipboardCheck, Clock3, FileText, Info, ListChecks, NotebookText, Pencil, ShieldCheck, User, Users } from 'lucide-react'
import { Button, CopyButton, Disclosure, StatusPill, toast, announce } from '../../components/stage'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { NoAccess } from '../../components/illustrations'
import { celebrate } from '../../components/celebrate'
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
import { formatDay, formatDue, isManilaToday } from '../shared/dates'
import { BoardField, boardSummary, useBoardsApi, useItemBoards } from '../tasks/BoardField'
import { ReadinessPanel, readinessLabel } from './Readiness'
import type { ReadinessApi } from './readiness-api'
import { filterSearch, parseFilters, type Deliverable, type DeliverablesApi, type DeliverableDetail } from './api'
import { dateLabel, DeliverableFacts } from './DeliverableFacts'
import { DeliverableActionSheet, DeliverableEditor, actionDone, actionLabels } from './DeliverableEditor'
import type { AuthoringContext, DeliverableAction, DeliverableCommands } from './commands'
import '../tasks/tasks.css'
import './deliverables.css'

const gateLine = (kind: 'finance' | 'publicity', v: Deliverable['gates']['finance']) => {
  const name = kind === 'finance' ? 'Budget' : 'Publicity', desk = kind === 'finance' ? 'FIN' : 'MCD'
  return v === 'not_required' ? null : v === 'verified' ? { name, text: `approved by ${desk}`, state: 'approved' } : v === 'pending' ? { name, text: `waiting on ${desk}`, state: 'pending' } : { name, text: `${desk} is checking if it's needed`, state: 'in_review' }
}
/** "Publicity: waiting on MCD". Sign-offs that aren't required don't show. */
export function SignOffLines({ item }: { item: Deliverable }) {
  const lines = [gateLine('finance', item.gates.finance), gateLine('publicity', item.gates.publicity)].filter((l): l is NonNullable<typeof l> => !!l)
  return <ul className="dv-lines">
    {lines.map(l => <li key={l.name}><span><b>{l.name}:</b> {l.text}</span><StatusPill state={l.state} label={l.state === 'approved' ? 'Approved' : 'Waiting'} /></li>)}
    <li><span><b>Acceptance:</b> {item.gates.acceptance === 'pending_definition' ? 'what counts as done isn\'t set yet' : readinessLabel(item.gates.acceptance).toLowerCase()}</span></li>
    {item.tasksComplete !== undefined ? <li><span><b>Tasks:</b> {item.tasksComplete ? 'all done' : 'some still open'}</span></li> : null}
  </ul>
}

const order: DeliverableAction[] = ['accept', 'submit', 'start', 'approve_proposal']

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
    let active = true
    void api.read(deliverableId).then(data => { if (active) setState({ key, data, error: false }) }).catch(() => { if (active) setState(prev => prev?.data ? prev : { key, data: null, error: true }) })
    return () => { active = false }
  }, [api, deliverableId, key])
  useEffect(() => {
    if (!commands || !member || !context) return
    let live = true
    void commands.read(context.termId, deliverableId).then(c => { if (live) setAuthoring(c) }).catch(() => { if (live) setAuthoring(null) })
    return () => { live = false }
  }, [commands, member, context, deliverableId, reload])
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
  const dueTone = item.overdue ? 'danger' : due && isManilaToday(due) ? 'warn' : 'neutral'
  const me = context && 'memberId' in context ? context.memberId : null
  const link = new URL(appPath('/deliverables/' + item.id), window.location.origin).href
  const requiredGates = item.gates.finance !== 'not_required' || item.gates.publicity !== 'not_required'

  return <div className="td dv">
    <div className="td-grid">
      <div className="td-main">
        <header className="td-hero">
          <div className="td-hero__top">
            <div className="td-chips">
              <StatusPill state={item.workflowState ?? item.readiness} label={item.workflowState ? undefined : readinessLabel(item.readiness)} />
              {due ? <StatusPill state={item.overdue ? 'overdue' : 'due'} tone={dueTone} icon={Clock3} label={formatDue(due)} /> : null}
              {item.leadUnit ? <span className="status status--line">{item.leadUnit.name}</span> : null}
            </div>
            <div className="td-hero__tools">
              {authoring?.editable && !item.archivedAt ? <button type="button" className="icon-button td-icon" aria-label="Edit deliverable" onClick={() => setEditing(true)}><Pencil aria-hidden="true" /></button> : null}
              <CopyButton value={link} label="Link" ariaLabel="Copy deliverable link" />
            </div>
          </div>
          <h1 className="td-title">{item.title}</h1>
          <p className="td-meta">
            <span><User aria-hidden="true" />{item.owner.id === me ? 'You' : item.owner.name}{!item.owner.active ? ' (needs a new owner)' : ''}</span>
            {due ? <span><CalendarDays aria-hidden="true" />{formatDay(due)}</span> : null}
            {item.phase ? <span><ListChecks aria-hidden="true" />{item.phase}</span> : null}
          </p>
          {item.summary ? <p className="td-desc record-text">{item.summary}</p> : null}
        </header>
        {item.blocked ? <div className="td-note td-note--warn"><AlertTriangle aria-hidden="true" /><p><b>Stuck:</b> {item.blocker ?? 'Ask the owner what is in the way.'}</p></div> : null}
        {item.archivedAt ? <p className="td-note"><Info aria-hidden="true" />This deliverable is archived.</p> : null}

        <section className="td-block" aria-labelledby={'done-' + item.id}>
          <div className="td-block__head"><h2 id={'done-' + item.id}><ClipboardCheck aria-hidden="true" />What counts as done</h2></div>
          <div className="dv-block">
            {item.details ? <p className="record-text">{item.details.acceptanceCriteria ?? 'This isn\'t set yet. The owner adds it before asking for acceptance.'}</p> : <p className="muted">You can see the summary only.</p>}
            <SignOffLines item={item} />
          </div>
        </section>

        {comments ? <Comments api={comments} workId={deliverableId} /> : null}

        <section className="td-more" aria-label="More about this deliverable">
          <h2 className="td-more__h">More</h2>
          <div className="card card--flush td-more__list">
            <Disclosure title="Details" icon={<Info aria-hidden="true" />}>
              <DeliverableFacts item={item} />
              <p className="muted">First planned for {dateLabel(item.originalDueAt, item.originalDueOn)}. Supporting committees help plan, and any work they agreed to do is under Help from other committees.</p>
              <PublishedStatus api={process} kind="deliverable" state={item.workflowState ?? item.readiness} />
              <WorkReference reference={item.reference} id={item.id} kind="deliverable" />
            </Disclosure>
            {item.details ? <Disclosure title="Outcome and working notes" icon={<NotebookText aria-hidden="true" />}>
              <h3 className="dv-h">Outcome</h3><p className="record-text">{item.details.outcome ?? 'Not recorded'}</p>
              <h3 className="dv-h">Working notes</h3><p className="record-text">{item.details.body || 'None yet'}</p>
            </Disclosure> : null}
            {readiness ? <Disclosure title="Acceptance checklist" icon={<ListChecks aria-hidden="true" />} meta={readinessLabel(item.readiness)}>
              <ReadinessPanel key={key} api={readiness} files={files} id={deliverableId} onChanged={refresh} />
            </Disclosure> : null}
            {synergies && context && !guest ? <Disclosure title="Help from other committees" icon={<Users aria-hidden="true" />}>
              <div inert={negotiationPending || undefined} className="dv-embed"><ContributionsPanel key={context.termId + deliverableId} api={synergies} termId={context.termId} parentId={deliverableId} onPendingChange={setNegotiationPending} /></div>
            </Disclosure> : null}
            {files ? <Disclosure title="Files and links" icon={<FileText aria-hidden="true" />}><Files api={files} workId={deliverableId} allowDrive bare /></Disclosure> : null}
            {requiredGates && context && (publicity || finance) ? <Disclosure title="Sign-offs" icon={<ShieldCheck aria-hidden="true" />}>
              <div className="td-gates">
                {publicity && item.gates.publicity !== 'not_required' ? <PublicityGate api={publicity} term={context.termId} id={deliverableId} applicability={item.gates.publicity} /> : null}
                {finance && item.gates.finance !== 'not_required' ? <FinanceGate api={finance} term={context.termId} id={deliverableId} applicability={item.gates.finance} /> : null}
                <p className="muted td-gates__note">Finishing its tasks doesn't approve it, because each sign-off is separate.</p>
              </div>
            </Disclosure> : null}
            {!guest && boards && boards.available.length ? <Disclosure title="Show on board" icon={<CalendarDays aria-hidden="true" />} meta={boardSummary(boards)}>
              <BoardField id={item.id} loaded={boards} onReload={() => setBoardEpoch(n => n + 1)} onSaved={() => setBoardEpoch(n => n + 1)} idPrefix={'deliv-boards-' + item.id} />
            </Disclosure> : null}
            <div className="td-more__foot"><span className="muted">Updated {dateLabel(item.updatedAt, null)}</span>
              <span data-discard-edits><RefreshButton disabled={negotiationPending} onRefresh={refresh} /></span></div>
          </div>
        </section>
      </div>
      <aside className="td-rail" aria-label="Deliverable status and next step">
        <DeliverableDock key={item.id + ':' + item.version + ':' + (authoring?.version ?? '')} item={item} authoring={authoring} commands={commands} conflict={conflict}
          onConflict={() => setConflict(true)} onReload={refresh} onDone={refresh} />
      </aside>
    </div>
  </div>
}

function DeliverableDock({ item, authoring, commands, conflict, onConflict, onReload, onDone }: {
  item: DeliverableDetail; authoring: AuthoringContext | null; commands?: DeliverableCommands; conflict: boolean; onConflict: () => void; onReload: () => void; onDone: () => void
}) {
  const action = authoring && !item.archivedAt ? order.find(a => authoring.actions.includes(a)) ?? null : null
  const [open, setOpen] = useState(false)
  const dock = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const el = dock.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const wide = window.matchMedia('(min-width: 60rem)'), root = document.documentElement
    const set = () => { if (wide.matches) root.style.removeProperty('--dock-h'); else root.style.setProperty('--dock-h', Math.max(0, el.offsetHeight - 28) + 'px') }
    const ro = new ResizeObserver(set); ro.observe(el); set()
    return () => { ro.disconnect(); root.style.removeProperty('--dock-h') }
  }, [])
  return <div ref={dock} className="td-dock">
    <div className="td-dock__status"><span className="td-dock__label">Status</span><StatusPill state={item.workflowState ?? item.readiness} label={item.workflowState ? undefined : readinessLabel(item.readiness)} /></div>
    {conflict ? <div className="td-dock__conflict" role="alert"><p><b>This deliverable changed while you had it open.</b> Load the latest, then try again.</p>
      <Button block variant="inverse" onClick={onReload}>Load the latest</Button></div>
      : <p className="td-dock__hint" aria-live="polite">{item.nextAction || 'Nothing for you to do here right now.'}</p>}
    {action && !conflict ? <Button block className="button td-dock__spot" variant="primary" onClick={() => setOpen(true)}>{actionLabels[action]}</Button> : null}
    {commands && authoring && action ? <DeliverableActionSheet api={commands} id={item.id} context={authoring} action={action} open={open} onClose={() => setOpen(false)} onConflict={onConflict}
      onDone={a => { setOpen(false); if (a === 'accept') void celebrate(dock.current?.querySelector('.td-dock__spot'), 'complete'); announce(actionDone[a]); toast(actionDone[a]); onDone() }} /> : null}
  </div>
}
