import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, CalendarClock, ChevronLeft } from 'lucide-react'
import { ScheduleEditor } from '../timeline/ScheduleEditor'
import type { TimelineApi } from '../timeline/api'
import type { ProcessApi } from '../admin/process/api'
import { PersonPicker, personOptions } from '../../components/list'
import { LoadingState } from '../../components/FeedbackState'
import { Button, Checkbox, Disclosure, SaveBar, SelectField, Sheet, SheetActions, TextAreaField, TextField, confirmSheet, focusFirstInvalid, toast } from '../../components/stage'
import { celebrate, submitterOf } from '../../components/celebrate'
import { BoardSwitches, saveItemBoards, useBoardsApi, useItemBoards } from '../tasks/BoardField'
import type { BoardId } from '../event-boards/api'
import type { AuthoringCommand, AuthoringContext, DeliverableAction, DeliverableCommands, DeliverableData } from './commands'
import { useShellServices } from '../../app/shellServices'
import '../tasks/tasks.css'
import './deliverables.css'

export const actionLabels: Record<DeliverableAction, string> = { approve_proposal: 'Approve it', start: 'Start the work', submit: 'Send for checking', accept: 'Accept it', revise: 'Send back to draft', cancel: 'Cancel deliverable' }
const actionDone: Record<DeliverableAction, string> = { approve_proposal: 'Proposal approved.', start: 'Started.', submit: 'Sent for checking.', accept: 'Accepted.', revise: 'Sent back to draft.', cancel: 'Deliverable cancelled.' }
const actionSuccess: Record<DeliverableAction, string> = { approve_proposal: 'Approved', start: 'Started', submit: 'Sent', accept: 'Accepted', revise: 'Sent back', cancel: 'Cancelled' }

/** One idempotent command at a time; a retryable failure keeps its key for "Try again". */
export function useRun(api: DeliverableCommands | undefined) {
  const pending = useRef<{ input: AuthoringCommand; key: string } | null>(null)
  const [busy, setBusy] = useState(false)
  async function run(input: AuthoringCommand) {
    if (!api) return { ok: false as const, error: { kind: 'unavailable' as const, message: 'This isn\'t available right now. Please try again later.', retryable: false } }
    const same = pending.current && JSON.stringify(pending.current.input) === JSON.stringify(input)
    const request = same ? pending.current! : { input, key: crypto.randomUUID() }
    pending.current = request
    setBusy(true)
    const result = await api.execute(request.input, request.key)
    setBusy(false)
    if (result.ok || !result.error.retryable) pending.current = null
    return result
  }
  return { run, busy }
}

/**
 * Moves a deliverable forward (approve, start, ask for acceptance, accept, send back, cancel).
 * A short sheet asks for the note the server needs, and what was delivered when it matters.
 */
export function DeliverableActionSheet({ api, id, context, action, open, onClose, onDone, onConflict }: {
  api: DeliverableCommands; id: string; context: AuthoringContext; action: DeliverableAction | null; open: boolean
  onClose: () => void; onDone: (action: DeliverableAction) => void; onConflict: () => void
}) {
  const fid = useId()
  const { run } = useRun(api)
  const [note, setNote] = useState(''), [evidence, setEvidence] = useState(''), [ack, setAck] = useState(false), [error, setError] = useState('')
  useEffect(() => { if (open) { setError(''); setAck(false) } }, [open])
  if (!action) return null
  const needsEvidence = action === 'submit' || action === 'accept'
  async function go() {
    if (!action || context.version === null) return false
    if (!note.trim()) { setError('Add a short note.'); return false }
    if (action === 'submit' && !evidence.trim()) { setError('Say what was delivered, with links if you have them.'); return false }
    if (action === 'accept' && !ack) { setError('Tick the box to confirm you checked the work.'); return false }
    const result = await run({ command: 'transition', id, action, reason: note.trim(), evidence: evidence.trim() || null, version: context.version, criteriaRevision: action === 'accept' ? context.criteriaRevision ?? undefined : undefined })
    if (!result.ok) {
      if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { onClose(); onConflict(); return false }
      setError(result.error.message); return false
    }
    window.setTimeout(() => { setNote(''); setEvidence(''); onDone(action) }, 700)
    return true
  }
  return <Sheet open={open} onClose={onClose} title={actionLabels[action]}
    description={action === 'submit' ? 'A head of the lead committee checks it against what counts as done.' : action === 'accept' ? 'Accepting closes it. Check the work against every "what counts as done" item first.' : action === 'cancel' ? 'It leaves every list, but the record stays.' : undefined}
    footer={<SheetActions>
      <Button block variant={action === 'cancel' ? 'danger' : 'primary'} pendingLabel="Saving…" successLabel={actionSuccess[action]} onClick={() => go()}>{actionLabels[action]}</Button>
      <Button block variant="quiet" onClick={onClose}>Back</Button>
    </SheetActions>}>
    <div className="dv-sheet">
      <TextField placeholder="Example: Please check the last two pages" id={fid + '-note'} label="Note" hint="This shows in the history so others can follow." maxLength={2000} value={note} onChange={e => { setNote(e.target.value); setError('') }} />
      {needsEvidence ? <TextAreaField placeholder="Example: The final floor plan, with the stage and seat numbers" id={fid + '-evidence'} label="What was delivered" hint="Add links, with a line about each one." maxLength={4000} value={evidence} onChange={e => { setEvidence(e.target.value); setError('') }} /> : null}
      {action === 'accept' ? <Checkbox checked={ack} onChange={e => { setAck(e.target.checked); setError('') }} label="I checked the final work against every &quot;what counts as done&quot; item." /> : null}
      {error ? <p className="field-error" role="alert"><AlertTriangle aria-hidden="true" />{error}</p> : null}
    </div>
  </Sheet>
}

/** New deliverable (id absent) or the Edit deliverable view (id present, saved from the sticky save bar). */
export function DeliverableEditor({ api, termId, id, onSaved, onReload, timeline, onPendingChange, onCancel }: {
  onCancel?: () => void; timeline?: TimelineApi; onPendingChange?: (pending: boolean) => void; api: DeliverableCommands; termId: string; id?: string; onSaved: (id: string) => void; onReload?: () => void
}) {
  const [context, setContext] = useState<AuthoringContext | null | undefined>(undefined)
  const [loadError, setLoadError] = useState('')
  const [epoch, setEpoch] = useState(0)
  useEffect(() => {
    let active = true
    void api.read(termId, id).then(c => { if (active) { setContext(c); setLoadError('') } }).catch(() => { if (active) { setLoadError('Couldn\'t load the deliverable form. Refresh the page to try again.'); setContext(undefined) } })
    return () => { active = false }
  }, [api, termId, id, epoch])
  if (context === null) return null
  if (!context) return loadError ? <p className="field-error" role="alert">{loadError}</p> : <LoadingState title="Loading the form" rows={4} />
  return <Form key={epoch + ':' + context.version} api={api} termId={termId} id={id} context={context} onSaved={onSaved} onCancel={onCancel} timeline={timeline}
    onPendingChange={onPendingChange} onReload={() => { setContext(undefined); setEpoch(n => n + 1); onReload?.() }} />
}

function Form({ api, termId, id, context, onSaved, onCancel, timeline, onPendingChange, onReload }: {
  api: DeliverableCommands; termId: string; id?: string; context: AuthoringContext; onSaved: (id: string) => void; onCancel?: () => void
  timeline?: TimelineApi; onPendingChange?: (pending: boolean) => void; onReload: () => void
}) {
  const formId = useId().replace(/:/g, '') + '-deliverable-form'
  const form = useRef<HTMLFormElement>(null)
  const { run, busy } = useRun(api)
  const d = context.data
  const [lead, setLead] = useState(d?.leadUnitId ?? context.units[0]?.id ?? '')
  const [propose, setPropose] = useState(!context.units[0]?.canManage)
  const gateway = useShellServices().gateway
  // A new deliverable starts on the person's own committee (the one they head first), not the
  // first committee alphabetically. A choice they already made is kept.
  const leadTouched = useRef(!!id)
  const loadMyUnits = gateway?.deliverables?.myUnits
  useEffect(() => {
    if (id || !loadMyUnits) return
    let live = true
    loadMyUnits(termId).then(mine => {
      if (!live || leadTouched.current) return
      const own = [...mine].sort((a, b) => Number(b.head) - Number(a.head)).find(u => context.units.some(x => x.id === u.id))
      if (own) { setLead(own.id); setPropose(!context.units.find(x => x.id === own.id)?.canManage) }
    }).catch(() => { /* Keep the first committee. */ })
    return () => { live = false }
  }, [id, loadMyUnits, termId, context.units])
  const phases = usePhases(gateway?.process, termId)
  const [dirty, setDirty] = useState(false)
  const [message, setMessage] = useState<string | undefined>()
  const [conflict, setConflict] = useState(false)
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [schedulePending, setSchedulePending] = useState(false)
  const [other, setOther] = useState<DeliverableAction | null>(null)
  useEffect(() => { onPendingChange?.(schedulePending) }, [schedulePending, onPendingChange])
  const boardsApi = useBoardsApi()
  const boards = useItemBoards(id ? boardsApi : undefined, id)
  const [boardValue, setBoardValue] = useState<BoardId[] | null>(null)
  useEffect(() => { if (boards) setBoardValue(boards.boards) }, [boards])
  const canManage = context.units.find(u => u.id === lead)?.canManage
  const editable = !id || context.editable

  function recompute(nextBoards = boardValue) {
    if (!id || !form.current || !d) return
    const f = new FormData(form.current)
    const v = (k: string, fallback: string) => f.has(k) ? String(f.get(k) ?? '') : fallback
    const changed = (['title', 'summary', 'body', 'phase', 'outcome', 'criteria'] as const).some(k => v(k, d[k]) !== d[k])
      || v('dueOn', d.dueOn ?? '') !== (d.dueOn ?? '') || v('ownerId', d.ownerId) !== d.ownerId || lead !== d.leadUnitId
      || !!boards && !!nextBoards && JSON.stringify([...nextBoards].sort()) !== JSON.stringify([...boards.boards].sort())
    setDirty(changed)
  }
  useEffect(() => { recompute() }, [lead])
  function discard() {
    form.current?.reset(); setLead(d?.leadUnitId ?? lead); setBoardValue(boards?.boards ?? null); setErrors({}); setMessage(undefined); setDirty(false)
    form.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
  }
  function check(fields: FormData) {
    const next: Record<string, string> = {}
    if (!String(fields.get('title') ?? '').trim()) next.title = 'Add a title.'
    if (!String(fields.get('phase') ?? '').trim()) next.phase = 'Say which phase this is in.'
    if (!d?.dueAt && !String(fields.get('dueOn') ?? '')) next.dueOn = 'Pick a date.'
    if (!String(fields.get('outcome') ?? '').trim()) next.outcome = 'Say what this is for.'
    if (!String(fields.get('criteria') ?? '').trim()) next.criteria = 'Say what counts as done.'
    if (id && dirtyTask(fields) && !String(fields.get('reason') ?? '').trim()) next.reason = 'Say why you are changing it.'
    return next
  }
  function dirtyTask(fields: FormData) {
    if (!d) return true
    const v = (k: string, fallback: string) => fields.has(k) ? String(fields.get(k) ?? '') : fallback
    return (['title', 'summary', 'body', 'phase', 'outcome', 'criteria'] as const).some(k => v(k, d[k]) !== d[k]) || v('dueOn', d.dueOn ?? '') !== (d.dueOn ?? '') || v('ownerId', d.ownerId) !== d.ownerId || lead !== d.leadUnitId
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const button = submitterOf(event)
    const fields = new FormData(event.currentTarget)
    const found = check(fields)
    setErrors(found)
    if (Object.keys(found).length) { const n = Object.keys(found).length; setMessage(`${n} ${n === 1 ? 'field needs' : 'fields need'} a look`); const el = event.currentTarget; window.setTimeout(() => focusFirstInvalid(el)); return }
    const text = (k: string) => String(fields.get(k) ?? '')
    const proposal = !context.units.find(u => u.id === lead)?.canManage || propose
    const values: DeliverableData = { title: text('title'), summary: text('summary'), body: text('body'), ownerId: id ? text('ownerId') || d?.ownerId || context.memberId : proposal ? context.memberId : text('ownerId'), leadUnitId: lead,
      phase: text('phase'), outcome: text('outcome'), criteria: text('criteria'), dueOn: text('dueOn') || d?.dueOn || null, dueAt: d?.dueAt ?? null,
      classification: (d?.classification ?? text('classification')) as DeliverableData['classification'], reason: text('reason') }
    let savedId = id
    if (!id || dirtyTask(fields)) {
      const result = await run(id ? { command: 'update', id, data: values, version: context.version! } : { command: 'create', termId, data: values, propose: proposal })
      if (!result.ok) {
        if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setConflict(true); setMessage('Changed by someone else') }
        else { setMessage('Not saved'); toast(result.error.message, { tone: 'error' }) }
        return
      }
      savedId = result.value.workItemId
    }
    if (id && boardsApi && boards && boardValue && JSON.stringify([...boardValue].sort()) !== JSON.stringify([...boards.boards].sort())) {
      try { await saveItemBoards(boardsApi, id, boardValue, boards.version, crypto.randomUUID()) }
      catch (e) { setMessage('Board not saved'); toast(e instanceof Error ? e.message : 'Couldn\'t update the board.', { tone: 'error' }); return }
    }
    if (!id) void celebrate(button, 'create')
    form.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
    toast(id ? 'Deliverable saved.' : proposal ? 'Proposal sent, and your committee head will review it.' : 'Deliverable created.')
    onSaved(savedId!)
  }

  const others = context.actions.filter(a => a === 'revise' || a === 'cancel')
  const phaseField = phases === null ? <TextField id="deliverable-phase" label="Phase" required disabled value="" placeholder="Loading phases" onChange={() => undefined} />
      : phases.list.length ? <SelectField id="deliverable-phase" name="phase" label="Phase" required defaultValue={d?.phase || phases.current || phases.list[0]} error={errors.phase}>
        {d?.phase && !phases.list.includes(d.phase) ? <option value={d.phase}>{d.phase}</option> : null}
        {phases.list.map(p => <option key={p} value={p}>{p}{p === phases.current ? ' (current)' : ''}</option>)}
      </SelectField>
      : <TextField placeholder="Example: Pre-event" id="deliverable-phase" name="phase" label="Phase" required maxLength={80} defaultValue={d?.phase} error={errors.phase} hint="For example: Pre-production, Event week." />
  const fields = <fieldset disabled={busy || !editable || schedulePending}>
    {context.queue.length ? <div className="td-note"><AlertTriangle aria-hidden="true" /><div><p><b>These need a new owner:</b></p>
      <ul className="dv-queue">{context.queue.map(q => <li key={q.id}><Link to={'/deliverables/' + q.id}>{q.title}</Link></li>)}</ul></div></div> : null}
    <TextField placeholder="Example: Venue floor plan" id="deliverable-title" name="title" label="Title" required maxLength={240} defaultValue={d?.title} error={errors.title} />
    <TextAreaField placeholder="Example: Approved by the venue and saved in our folder" id="deliverable-criteria" name="criteria" label="What counts as done" required maxLength={8000} defaultValue={d?.criteria} error={errors.criteria} hint="Write one item per line. The head checks the finished work against this list." />
    <TextAreaField placeholder="Example: The stage crew will use it to plan the setup" id="deliverable-outcome" name="outcome" label="What is it for?" required maxLength={4000} defaultValue={d?.outcome} error={errors.outcome} hint="Say what the event gets when this is finished." />
    <TextField id="deliverable-due" name="dueOn" type="date" label="Due date" required={!d?.dueAt} disabled={!!d?.dueAt} defaultValue={d?.dueOn ?? ''} error={errors.dueOn}
      hint={d?.dueAt ? 'This deliverable has an exact due time, which stays as it is.' : 'Any time that day counts, up to 11:59 PM Manila time.'} />
    <SelectField id="deliverable-lead" name="leadUnitId" label="Lead committee" required value={lead} disabled={!!id && !context.manager} onChange={e => { leadTouched.current = true; setLead(e.target.value) }}>
      {context.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
    </SelectField>
    {!id && (!canManage || propose) ? <p className="field-hint">This goes to the {context.units.find(u => u.id === lead)?.name ?? 'committee'} head to approve.</p> : null}
    {!id && canManage ? <Checkbox checked={propose} onChange={e => setPropose(e.target.checked)} label="Send it as my proposal" hint="Tick this if you want a head or PM to approve it first." /> : null}
    <div className="form-field"><label htmlFor="deliverable-owner">Owner (required)</label>
      <PersonPicker id="deliverable-owner" name="ownerId" required defaultValue={d?.ownerId ?? context.memberId} disabled={!!id && !context.manager || !id && (!canManage || propose)}
        options={personOptions(context.owners, { selfId: context.memberId, leadingOptions: d && !context.owners.some(o => o.id === d.ownerId) ? [{ value: d.ownerId, label: 'Current owner (no longer active)' }] : [] })} /></div>
    {id && !context.manager ? <input type="hidden" name="ownerId" value={d?.ownerId} /> : null}
    {id ? <>
    {phaseField}
    <TextField placeholder="Example: Floor plan for the main hall" id="deliverable-summary" name="summary" label="Short description" maxLength={2000} defaultValue={d?.summary} hint="This is shown to everyone who can see this deliverable." />
    <TextAreaField placeholder="Example: Waiting for the exact stage size from the venue" id="deliverable-body" name="body" label="Working notes" maxLength={20000} defaultValue={d?.body} />
    {!id ? <SelectField id="deliverable-visibility" name="classification" label="Who can see it" defaultValue="restricted" hint="Heads and PMs can always see it.">
      <option value="restricted">Only the people working on it</option><option value="ordinary">All core members</option>
    </SelectField> : <p className="muted dv-vis">Who can see it: {d?.classification === 'ordinary' ? 'All core members' : 'Only the people working on it'}</p>}
    {id && boards && boards.available.length && boardValue ? <div className="form-field"><p className="te-label">Show on board</p><p className="field-hint">This puts it on an event board with its date and status.</p>
      <BoardSwitches idPrefix={formId + '-board'} value={boardValue} available={boards.available} disabled={!boards.canEdit || busy} onChange={next => { setBoardValue(next); recompute(next) }} /></div> : null}
    </> : <>
      {/* The phase starts on the current one, so it only needs a look when it is wrong. */}
      {phases?.list.length ? null : phaseField}
      <div className="te-more"><Disclosure title="More options" flush><div className="te-stack">
        {phases?.list.length ? phaseField : null}
    <TextField placeholder="Example: Floor plan for the main hall" id="deliverable-summary" name="summary" label="Short description" maxLength={2000} defaultValue={d?.summary} hint="This is shown to everyone who can see this deliverable." />
    <TextAreaField placeholder="Example: Waiting for the exact stage size from the venue" id="deliverable-body" name="body" label="Working notes" maxLength={20000} defaultValue={d?.body} />
    {!id ? <SelectField id="deliverable-visibility" name="classification" label="Who can see it" defaultValue="restricted" hint="Heads and PMs can always see it.">
      <option value="restricted">Only the people working on it</option><option value="ordinary">All core members</option>
    </SelectField> : <p className="muted dv-vis">Who can see it: {d?.classification === 'ordinary' ? 'All core members' : 'Only the people working on it'}</p>}
      </div></Disclosure></div>
    </>}
    {id ? <TextField placeholder="Example: The venue changed the hall" id="deliverable-reason" name="reason" label="Why are you changing it?" maxLength={2000} error={errors.reason} hint="Add a reason when you change the date, the owner or what counts as done. The others see it in the history." /> : null}
  </fieldset>

  if (!id) return <section className="tl-create dv-create" aria-label="New deliverable"><h2>New deliverable</h2>
    <form ref={form} data-edit-form data-pending-command={busy} className="te-form" onSubmit={save} noValidate>
      {fields}
      <div className="te-actions">
        <Button type="submit" pending={busy} pendingLabel="Saving…">{canManage && !propose ? 'Create deliverable' : 'Propose deliverable'}</Button>
        {onCancel ? <Button variant="quiet" onClick={onCancel}>Cancel</Button> : null}
      </div>
    </form>
  </section>

  return <div className="te">
    <div className="te-bar"><button type="button" className="te-back" data-discard-edits onClick={() => onCancel?.()}><ChevronLeft aria-hidden="true" />Deliverable</button></div>
    <h1 className="te-heading">Edit deliverable</h1>
    <p className="te-sub">{d?.title}</p>
    {conflict ? <div className="td-banner" role="alert">
      <AlertTriangle aria-hidden="true" />
      <div><p><b>Someone else changed this deliverable while you were editing.</b> What you typed is still here. Copy anything you want to keep, then load the latest version.</p>
        <span data-discard-edits><Button variant="secondary" size="sm" onClick={onReload}>Load the latest</Button></span></div>
    </div> : null}
    {!editable ? <p className="td-note"><AlertTriangle aria-hidden="true" />You can't change the details at this stage.</p> : null}
    <form id={formId} ref={form} data-edit-form data-pending-command={busy} className="te-form" onSubmit={save} noValidate onInput={() => recompute()} onChange={() => recompute()}>{fields}</form>
    {timeline ? <div className="card card--flush te-sections"><Disclosure title="Start date" icon={<CalendarClock aria-hidden="true" />}>
      <ScheduleEditor key={id} api={timeline} id={id} disabled={busy} onPendingChange={setSchedulePending} />
    </Disclosure></div> : null}
    {others.length ? <section className="te-other" aria-label="Other actions">
      {others.map(a => <Button key={a} variant={a === 'cancel' ? 'danger' : 'secondary'} onClick={() => { void (async () => {
        if (dirty) { toast('Save or discard your changes first.', { tone: 'info' }); return }
        if (a === 'cancel' && !await confirmSheet({ title: 'Cancel this deliverable?', body: 'It leaves every list, but the record stays and a head can look it up later.', confirmLabel: 'Continue', cancelLabel: 'Keep it', tone: 'danger' })) return
        setOther(a)
      })() }}>{actionLabels[a]}</Button>)}
    </section> : null}
    <DeliverableActionSheet api={api} id={id} context={context} action={other} open={!!other} onClose={() => setOther(null)} onConflict={() => setConflict(true)}
      onDone={a => { setOther(null); toast(actionDone[a]); onSaved(id) }} />
    <SaveBar dirty={dirty} saving={busy} form={formId} onDiscard={discard} message={message} saveLabel="Save changes" />
  </div>
}

export { actionDone }

/** The configured event phases (in order) and the current one, for the Phase select. null while loading; an empty list falls back to a text box. */
function usePhases(process: ProcessApi | undefined, termId: string) {
  const [state, setState] = useState<{ termId: string; list: string[]; current: string | null } | null>(null)
  useEffect(() => {
    if (!process) return
    let live = true
    process.summary(termId).then(s => {
      if (!live) return
      const list = (s?.phases ?? (s?.phase ? [s.phase] : [])).map(p => p.title)
      setState({ termId, list: [...new Set(list)], current: s?.phase?.title ?? null })
    }).catch(() => { if (live) setState({ termId, list: [], current: null }) })
    return () => { live = false }
  }, [process, termId])
  if (!process) return { list: [] as string[], current: null }
  return state?.termId === termId ? state : null
}
