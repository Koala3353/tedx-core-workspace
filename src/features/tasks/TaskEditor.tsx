import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useRouteLoaderData } from 'react-router'
import { AlertTriangle, CalendarClock, ChevronLeft, Plus, Trash2, UserRoundCog, Users } from 'lucide-react'
import { ScheduleEditor } from '../timeline/ScheduleEditor'
import type { TimelineApi } from '../timeline/api'
import { PersonPicker, SearchSelect, personOptions, type PickerPerson, type SearchOption } from '../../components/list'
import { Button, Checkbox, Disclosure, SaveBar, SelectField, TextAreaField, TextField, confirmSheet, focusFirstInvalid, toast } from '../../components/stage'
import { celebrate, submitterOf } from '../../components/celebrate'
import { LoadingState } from '../../components/FeedbackState'
import type { WorkspaceContext } from '../auth/gateway'
import { labelPeople, usePeopleOptions } from '../people/peopleOptions'
import { AwayHint } from '../free-time/AwayHint'
import type { BoardId } from '../event-boards/api'
import { BoardSwitches, saveItemBoards, useBoardsApi, useItemBoards } from './BoardField'
import type { TasksApi, TaskItem, TaskOptions, TaskInput } from './api'
import type { FilesApi } from '../files/api'
import { LINK_ACCESS_DEFAULT, checkLink, linkKind } from '../files/links'
import './tasks.css'

// Value of the "Entire core team" choice; never a real committee id.
const coreTeam = 'core-team'
type Check = TaskItem['checklist'][number]

const finishOptions = <>
  <option value="ordinary">The person doing it marks it done</option>
  <option value="review_required">A head checks it first (a PM if a head is doing it)</option>
  <option value="governed">It needs a Budget or Publicity sign-off</option>
</>
const visibilityOptions = <>
  <option value="restricted">Only the people on this task</option>
  <option value="ordinary">Everyone in the committee</option>
</>
const visibilityHint = 'People on the task are the person doing it, helpers, and whoever set it. Heads can always see their committee\'s tasks, and PMs can see every task.'

/**
 * Three editors in one:
 * - personal: a title and a button (Today and the overview use it);
 * - create (no item): the New task form on the Tasks page;
 * - edit (item): the Edit task view on a task, saved from the sticky save bar.
 */
export function TaskEditor(props: {
  prefill?: { title?: string; dueOn?: string; leadUnitId?: string }; personal?: boolean; api: TasksApi; termId: string; item?: TaskItem
  onSaved: (id: string) => void; timeline?: TimelineApi; onPendingChange?: (pending: boolean) => void; onCancel?: () => void
  /** Edit view: open "Assign or reassign" (from the needs-reassignment banner). */
  openAssign?: boolean
  /** Edit view: load the latest copy (after someone else changed it). */
  onReload?: () => void
  /** New task: the form stays open for the next one, for heads who hand out several. */
  onSavedAnother?: () => void
  /** New task: lets the form take a link to the work and save it on the new task. */
  files?: FilesApi
}) {
  const { api, termId, item } = props
  const [options, setOptions] = useState<TaskOptions | null>()
  const [loadError, setLoadError] = useState('')
  useEffect(() => {
    let active = true
    void api.options?.(termId).then(o => { if (active) setOptions(o) }).catch(() => { if (active) setLoadError('Couldn\'t load the task form. Refresh the page to try again.') })
    return () => { active = false }
  }, [api, termId])
  if (!api.execute || options === null || item && !item.canEdit) return null
  if (!options) return loadError ? <p role="alert" className="field-error">{loadError}</p> : <LoadingState title="Loading task options" />
  if (item) return <EditTask {...props} item={item} options={options} />
  if (props.personal) return <PersonalTask {...props} options={options} />
  return <CreateTask {...props} options={options} />
}

type Common = Parameters<typeof TaskEditor>[0] & { options: TaskOptions }

/** Idempotent sends: a retryable failure keeps the same key for "Try again". */
function useSend(api: TasksApi) {
  const pending = useRef<{ input: TaskInput; key: string } | null>(null)
  const [busy, setBusy] = useState(false)
  async function send(input: TaskInput) {
    if (!api.execute) return null
    const same = pending.current && JSON.stringify(pending.current.input) === JSON.stringify(input)
    const request = same ? pending.current! : { input, key: crypto.randomUUID() }
    pending.current = request
    setBusy(true)
    const result = await api.execute(request.input, request.key)
    setBusy(false)
    if (!result.ok && result.error.retryable) return result
    pending.current = null
    return result
  }
  return { send, busy }
}

/* ── Personal task (Today, overview) ──────────────────────── */

function PersonalTask({ api, termId, onSaved, options }: Common) {
  const { send, busy } = useSend(api)
  const [error, setError] = useState('')
  const form = useRef<HTMLFormElement>(null)
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const button = submitterOf(event)
    const title = String(new FormData(event.currentTarget).get('title') ?? '').trim()
    if (!title) { setError('Add a title so you know what this is.'); focusFirstInvalid(event.currentTarget); return }
    const result = await send({ command: 'create', termId, data: { title, summary: '', body: '', leadUnitId: null, dueOn: null, dueAt: null, classification: 'restricted', taskType: 'ordinary', assigneeId: options.actorId, assignedUnitId: null, collaborators: [], checklist: [], reason: 'Created' } })
    if (!result) return
    if (!result.ok) { setError(result.error.message); toast(result.error.message, { tone: 'error' }); return }
    void celebrate(button, 'create')
    form.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
    onSaved(result.value.workItemId)
  }
  return <form ref={form} data-edit-form className="te-form te-form--inline" onSubmit={submit} noValidate>
    <TextField placeholder="Example: Book the sound check" id="personal-task-title" name="title" label="Task title" autoFocus required maxLength={240} error={error || undefined} onChange={() => setError('')} />
    <div className="te-actions"><Button type="submit" pending={busy} pendingLabel="Creating…">Create personal task</Button></div>
  </form>
}

/** Saves the link typed into New task on the task that was just created. The server needs the task's current version. */
async function saveFirstLink(api: TasksApi, files: FilesApi, id: string, url: string) {
  try {
    const task = await api.detail?.(id)
    if (!task) return false
    const result = await files.execute({ kind: 'link', workId: id, assetId: null, version: task.version, url, name: linkKind(url), notes: LINK_ACCESS_DEFAULT, label: 'Working copy' }, crypto.randomUUID())
    return result.ok
  } catch { return false }
}

/* ── New task ─────────────────────────────────────────────── */

function CreateTask({ api, termId, onSaved, onCancel, prefill, options, files, onSavedAnother }: Common & { files?: FilesApi; onSavedAnother?: () => void }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  // Only PMs and full admins can send one task to every core member.
  const canSendToCore = !!api.createForCoreTeam && !!context && ['admin.configure', 'roles.manage'].every(c => context.capabilities.includes(c))
  const people = usePeopleOptions(termId).people
  const members = labelPeople(options.members, people, 'memberId')
  const { send, busy } = useSend(api)
  const [audience, setAudience] = useState(prefill?.leadUnitId ?? '')
  const [who, setWho] = useState(options.actorId), [dueOn, setDueOn] = useState(prefill?.dueOn ?? '')
  const [checks, setChecks] = useState<Check[]>([])
  const [error, setError] = useState('')
  const [titleError, setTitleError] = useState('')
  const [linkError, setLinkError] = useState('')
  const [coreBusy, setCoreBusy] = useState(false)
  const [coreSent, setCoreSent] = useState<number | null>(null)
  const coreKey = useRef<string | null>(null)
  const formRef = useRef<HTMLFormElement>(null)

  async function sendToCore(data: Record<string, unknown>, button: HTMLElement | null) {
    if (!api.createForCoreTeam) return
    const ok = await confirmSheet({ title: `Send this task to all ${options.members.length || ''} core members?`.replace('  ', ' '), body: 'Each person gets their own copy in My tasks. You can\'t unsend it in one step.', confirmLabel: 'Send to everyone', cancelLabel: 'Back' })
    if (!ok) return
    const key = coreKey.current ?? crypto.randomUUID(); coreKey.current = key
    setCoreBusy(true); setError('')
    const result = await api.createForCoreTeam(termId, data, key)
    setCoreBusy(false)
    if (!result.ok) { setError(result.message); toast(result.message, { tone: 'error' }); if (!result.retryable) coreKey.current = null; return }
    coreKey.current = null
    void celebrate(button, 'send')
    toast(`Sent to ${result.created} core ${result.created === 1 ? 'member' : 'members'}.`)
    setCoreSent(result.created)
    formRef.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const button = submitterOf(event)
    const form = new FormData(event.currentTarget)
    const value = (k: string) => String(form.get(k) ?? '')
    if (!value('title').trim()) { setTitleError('Add a title so people know what this is.'); focusFirstInvalid(event.currentTarget); return }
    // A link is optional, but a broken one is caught before the task is created.
    let link: string | null = null
    if (files && value('link').trim()) {
      try { link = checkLink(value('link')) } catch (e) { setLinkError(e instanceof Error ? e.message : 'Check the link.'); focusFirstInvalid(event.currentTarget); return }
    }
    const list = checks.filter(c => c.text.trim())
    const shared = { title: value('title'), summary: value('summary'), body: value('body'), parentId: value('parentId') || null, dueOn: value('dueOn') || null, dueAt: null,
      classification: value('classification') || 'restricted', taskType: value('taskType') || 'ordinary', checklist: list }
    if (value('leadUnitId') === coreTeam) { void sendToCore({ ...shared, leadUnitId: null, assigneeId: null, assignedUnitId: null, collaborators: [], reason: 'Created' }, button); return }
    const result = await send({ command: 'create', termId, data: { ...shared, leadUnitId: value('leadUnitId') || null, assigneeId: value('assigneeId') || options.actorId,
      assignedUnitId: value('leadUnitId') || null, collaborators: extraPeople(form, value('assigneeId') || options.actorId), reason: 'Created' } })
    if (!result) return
    if (!result.ok) { setError(result.error.message); toast(result.error.message, { tone: 'error' }); return }
    const id = result.value.workItemId
    if (link && files) {
      const saved = await saveFirstLink(api, files, id, link)
      if (!saved) toast('The task is created, but its link wasn\'t saved. Add it again on the task page.', { tone: 'error' })
    }
    if (onSavedAnother && button?.dataset.another !== undefined) {
      // The committee, person and date stay, so a head can hand out several tasks in a row.
      for (const name of ['title', 'link', 'summary', 'body']) { const field = formRef.current?.elements.namedItem(name); if (field instanceof HTMLInputElement || field instanceof HTMLTextAreaElement) field.value = '' }
      setChecks([])
      toast('Task created. You can add the next one now.')
      // After the fields are switched back on, or the browser ignores it.
      window.setTimeout(() => formRef.current?.querySelector<HTMLInputElement>('#task-title')?.focus(), 60)
      onSavedAnother()
      return
    }
    void celebrate(button, 'create')
    formRef.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
    onSaved(id)
  }

  if (coreSent !== null) return <div className="te-done" role="status">
    <p>Sent to {coreSent} core {coreSent === 1 ? 'member' : 'members'}. Each person sees it in My tasks.</p>
    <div className="te-actions">
      <Button variant="secondary" onClick={() => { setCoreSent(null); setAudience('') }}>Add another task</Button>
      {onCancel ? <Button variant="quiet" onClick={onCancel}>Done</Button> : null}
    </div>
  </div>

  const manages = options.units.some(u => u.id === audience && u.canManage)
  const assigneeHelp = manages ? 'Pick anyone in the committee, and it shows up on their Today.' : audience ? 'Only that committee\'s head or a PM can give it to someone else.' : 'This task is just for you. To give it to someone, pick their committee first.'
  return <form ref={formRef} data-edit-form data-pending-command={busy || coreBusy} className="te-form" onSubmit={submit} noValidate>
    <fieldset disabled={busy || coreBusy}>
      <TextField placeholder="Example: Book the sound check" id="task-title" name="title" label="What needs doing?" required maxLength={240} autoFocus defaultValue={prefill?.title || undefined}
        error={titleError || undefined} onChange={() => setTitleError('')} />
      <SelectField id="task-lead" name="leadUnitId" label="Who is this for?" value={audience === coreTeam && canSendToCore || options.units.some(u => u.id === audience) ? audience : ''}
        onChange={e => { setAudience(e.target.value); setError('') }} hint={audience === coreTeam ? 'Each core member gets their own copy in My tasks.' : undefined}>
        <option value="">Just me (personal task)</option>
        {canSendToCore ? <option value={coreTeam}>Entire core team</option> : null}
        {options.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
      </SelectField>
      {audience !== coreTeam ? <div className="form-field"><label htmlFor="task-assignee">Who's doing it?</label><p className="field-hint">{assigneeHelp}</p>
        <PersonPicker key={audience} id="task-assignee" name="assigneeId" defaultValue={options.actorId} onChange={setWho} options={personOptions(members, { selfId: options.actorId, firstGroup: options.units.find(u => u.id === audience)?.name })} /></div> : null}
      {options.units.some(u => u.id === audience && u.canManage) ? <CollaboratorPicker members={members} actorId={options.actorId} /> : null}
      <TextField id="task-date" name="dueOn" type="date" label="Aim to finish by" hint="Any time that day counts, up to 11:59 PM Manila time." defaultValue={prefill?.dueOn || undefined} onChange={e => setDueOn(e.target.value)} />
      {manages ? <AwayHint termId={termId} memberId={who} date={dueOn} /> : null}
      {files ? <TextField placeholder="https://drive.google.com/..." id="task-link" name="link" type="url" inputMode="url" maxLength={2048} label="Link to the work (optional)"
        hint="Paste a link to a Drive folder or file, a Google Doc, Sheet or Form, or a Canva design, and it shows on the task. You can add more links later."
        error={linkError || undefined} onChange={() => setLinkError('')} /> : null}
      <div className="te-more">
        <Disclosure title="More options" flush>
          <div className="te-stack">
            <TextField placeholder="Example: Reserve two hours on the Friday before the event" id="task-summary" name="summary" label="Short description" hint="This shows under the title for everyone who can see the task." maxLength={2000} />
            <TextAreaField placeholder="Example: Ask for the technician's name and number" id="task-body" name="body" label="Notes" maxLength={20000} />
            <div className="form-field"><label htmlFor="task-parent">Part of a deliverable?</label>
              <SearchSelect id="task-parent" name="parentId" placeholder="Type a deliverable" options={parentOptions(options.parents, 'Not part of one')} /></div>
            <SelectField id="task-type" name="taskType" label="How does it get finished?">{finishOptions}</SelectField>
            <SelectField id="task-visibility" name="classification" label="Who can see it?" hint={visibilityHint}>{visibilityOptions}</SelectField>
            <ChecklistEditor checks={checks} onChange={setChecks} />
          </div>
        </Disclosure>
      </div>
      {error ? <p className="field-error" role="alert"><AlertTriangle aria-hidden="true" />{error}</p> : null}
      <div className="te-actions">
        <Button type="submit" pending={busy || coreBusy} pendingLabel={audience === coreTeam ? 'Sending…' : 'Creating…'}>{audience === coreTeam ? 'Send to everyone' : 'Create task'}</Button>
        {onSavedAnother && audience !== coreTeam ? <Button type="submit" variant="secondary" data-another="" pending={busy}>Create and add another</Button> : null}
        {onCancel ? <Button variant="quiet" onClick={onCancel}>Cancel</Button> : null}
      </div>
    </fieldset>
  </form>
}

/* ── Edit task ────────────────────────────────────────────── */

function EditTask({ api, termId, item, options, onSaved, onCancel, onReload, timeline, openAssign, onPendingChange }: Common & { item: TaskItem }) {
  const [assignOnly, setAssignOnly] = useState(!!openAssign)
  const formId = useId().replace(/:/g, '') + '-task-form'
  const formRef = useRef<HTMLFormElement>(null)
  const people = usePeopleOptions(termId).people
  const members = labelPeople(options.members, people, 'memberId')
  const { send, busy } = useSend(api)
  const manager = item.canManage && !item.contributionId
  // A task outside a deliverable can be put into one (one-way; the server refuses moving out or between).
  const canMoveIn = manager && !item.parentId && !!options?.parents?.length
  const terminal = item.state === 'done' || item.state === 'cancelled'
  const locked = item.state === 'ready_for_review'
  const frozen = terminal || !!item.archivedAt
  const [checks, setChecks] = useState<Check[]>(item.checklist)
  const [dirty, setDirty] = useState(false)
  const [titleError, setTitleError] = useState('')
  const [message, setMessage] = useState<string | undefined>()
  const [conflict, setConflict] = useState(false)
  const [schedulePending, setSchedulePending] = useState(false)
  const boardsApi = useBoardsApi()
  const boards = useItemBoards(boardsApi, item.id)
  const [boardValue, setBoardValue] = useState<BoardId[] | null>(null)
  const boardKey = useRef<string | null>(null)
  useEffect(() => { if (boards) setBoardValue(boards.boards) }, [boards])
  useEffect(() => { onPendingChange?.(schedulePending) }, [schedulePending, onPendingChange])
  const conflictRef = useRef<HTMLDivElement>(null)
  useEffect(() => { if (conflict) { conflictRef.current?.scrollIntoView({ block: 'center' }); conflictRef.current?.focus({ preventScroll: true }) } }, [conflict])

  const boardsChanged = !!boards && !!boardValue && JSON.stringify([...boardValue].sort()) !== JSON.stringify([...boards.boards].sort())
  function recompute(nextChecks = checks, nextBoards = boardValue) {
    const form = formRef.current
    if (!form) return
    const f = new FormData(form)
    const v = (k: string, fallback: string) => f.has(k) ? String(f.get(k) ?? '') : fallback
    const fields = v('title', item.title) !== item.title || v('summary', item.summary) !== item.summary || v('body', item.body) !== item.body
      || !item.dueAt && v('dueOn', item.dueOn ?? '') !== (item.dueOn ?? '') || !!v('reason', '').trim() || !!v('parentId', '')
    const listChanged = JSON.stringify(nextChecks) !== JSON.stringify(item.checklist)
    const boardChange = !!boards && !!nextBoards && JSON.stringify([...nextBoards].sort()) !== JSON.stringify([...boards.boards].sort())
    setDirty(fields || listChanged || boardChange)
    if (message && !conflict) setMessage(undefined)
  }
  function discard() {
    formRef.current?.reset()
    setChecks(item.checklist); setBoardValue(boards?.boards ?? null); setTitleError(''); setMessage(undefined); setDirty(false)
    formRef.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const form = new FormData(event.currentTarget)
    const value = (k: string, fallback: string) => form.has(k) ? String(form.get(k) ?? '') : fallback
    const title = value('title', item.title)
    if (!title.trim()) { setTitleError('Add a title so people know what this is.'); setMessage('1 field needs a look'); focusFirstInvalid(event.currentTarget); return }
    const list = checks.filter(c => c.text.trim())
    const taskChanged = title !== item.title || value('summary', item.summary) !== item.summary || value('body', item.body) !== item.body
      || !item.dueAt && value('dueOn', item.dueOn ?? '') !== (item.dueOn ?? '') || JSON.stringify(list) !== JSON.stringify(item.checklist)
      || !!value('parentId', '')
    if (taskChanged) {
      const data = { title, summary: value('summary', item.summary), body: value('body', item.body), leadUnitId: item.leadUnitId, dueOn: item.dueAt ? null : value('dueOn', item.dueOn ?? '') || null,
        dueAt: item.dueAt, classification: item.classification, taskType: item.taskType, assigneeId: item.assigneeId, assignedUnitId: item.assignedUnitId,
        collaborators: item.collaborators, checklist: list, reason: value('reason', '').trim() || 'Edited',
        ...(value('parentId', '') ? { parentId: value('parentId', '') } : {}) }
      const result = await send({ command: 'update', termId, id: item.id, version: item.version, data })
      if (!result) return
      if (!result.ok) {
        if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setConflict(true); setMessage('Changed by someone else') }
        else { setMessage(result.error.retryable ? 'Not saved yet. Try again.' : 'Not saved'); toast(result.error.message, { tone: 'error' }) }
        return
      }
    }
    if (boardsChanged && boardsApi && boards && boardValue) {
      boardKey.current ??= crypto.randomUUID()
      try { await saveItemBoards(boardsApi, item.id, boardValue, boards.version, boardKey.current); boardKey.current = null }
      catch (e) {
        boardKey.current = null
        setMessage('Board not saved')
        toast((taskChanged ? 'Saved the task, but not the board. ' : '') + (e instanceof Error ? e.message : 'Try again.'), { tone: 'error' })
        if (taskChanged) { formRef.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true })); onSaved(item.id) }
        return
      }
    }
    formRef.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
    toast('Task saved.')
    onSaved(item.id)
  }

  // Change or Reassign opens just the assignment, so a head doesn't have to scroll past the whole form.
  if (assignOnly && manager && !frozen && !locked && !item.contributionId) return <div className="te">
    <div className="te-bar">
      <button type="button" className="te-back" onClick={() => onCancel?.()}><ChevronLeft aria-hidden="true" />Task</button>
    </div>
    <h1 className="te-heading">Who's doing it?</h1>
    <p className="te-sub">{item.title}</p>
    <div className="card te-assign">
      <AssignForm api={api} termId={termId} item={item} options={options} members={members} disabled={false} dirty={false} primary
        onSaved={() => onSaved(item.id)} onConflict={() => { toast('Someone just changed this task. Here is the latest version.', { tone: 'info' }); onReload?.() }} />
    </div>
    <div className="te-actions"><Button variant="quiet" onClick={() => setAssignOnly(false)}>Edit the rest of the task instead</Button></div>
  </div>

  return <div className="te">
    <div className="te-bar">
      <button type="button" className="te-back" data-discard-edits onClick={() => onCancel?.()}><ChevronLeft aria-hidden="true" />Task</button>
    </div>
    <h1 className="te-heading">Edit task</h1>
    <p className="te-sub">{item.title}</p>
    {conflict ? <div className="td-banner" role="alert" tabIndex={-1} ref={conflictRef}>
      <AlertTriangle aria-hidden="true" />
      <div><p><b>Someone else changed this task while you were editing.</b> What you typed is still here. Copy anything you want to keep, then load the latest version and add it again.</p>
        <span data-discard-edits><Button variant="secondary" size="sm" onClick={() => onReload?.()}>Load the latest</Button></span></div>
    </div> : null}
    {locked ? <p className="td-note"><AlertTriangle aria-hidden="true" />It can't be changed while it's being reviewed. Ask the reviewer to send it back first.</p> : null}
    {frozen && !locked ? <p className="td-note"><AlertTriangle aria-hidden="true" />{item.archivedAt ? 'This task is archived and can\'t be changed.' : 'This task is finished. Reopen it to make changes.'}</p> : null}
    {item.contributionId ? <p className="td-note">This task is part of an agreement with another committee. To change what's delivered, who does it or the date, ask the committee heads.</p> : null}

    <form id={formId} ref={formRef} data-edit-form data-pending-command={busy} className="te-form" onSubmit={submit} noValidate
      onInput={() => recompute()} onChange={() => recompute()}>
      <fieldset disabled={busy || frozen || locked}>
        <TextField placeholder="Example: Book the sound check" id="task-title" name="title" label="Title" required maxLength={240} defaultValue={item.title} disabled={!manager}
          error={titleError || undefined} onChange={() => setTitleError('')} hint={!manager ? 'Only a head of this committee can change the title.' : undefined} />
        <TextField placeholder="Example: Reserve two hours on the Friday before the event" id="task-summary" name="summary" label="Short description" hint="This shows under the title for everyone who can see the task." maxLength={2000} defaultValue={item.summary} disabled={!manager} />
        <TextAreaField placeholder="Example: Ask for the technician's name and number" id="task-body" name="body" label="Notes" maxLength={20000} defaultValue={item.body} />
        <TextField id="task-date" name="dueOn" type="date" label="Aim to finish by" defaultValue={item.dueOn ?? ''} disabled={!manager || !!item.dueAt}
          hint={item.dueAt ? 'This task has an exact due time, which stays as it is.' : 'Any time that day counts, up to 11:59 PM Manila time.'} />
        {canMoveIn ? <div className="form-field"><label htmlFor="task-parent">Put it in a deliverable?</label>
          <SearchSelect id="task-parent" name="parentId" placeholder="Type a deliverable" onChange={() => window.setTimeout(() => recompute())}
            hint="A deliverable is the bigger piece of work this task is a step in. Once it's in, it stays there, takes on the deliverable's sign-offs, and can ask other committees for help."
            options={parentOptions(options?.parents, 'Leave it on its own')} /></div> : null}
        {manager ? <ChecklistEditor checks={checks} onChange={next => { setChecks(next); recompute(next) }} /> : null}
        {boards && boards.available.length && boardValue ? <div className="form-field"><p className="te-label" id={formId + '-boards'}>Show on board</p>
          <p className="field-hint">This puts the task on an event board with its date and status.</p>
          <BoardSwitches idPrefix={formId + '-board'} value={boardValue} available={boards.available} disabled={!boards.canEdit || busy}
            onChange={next => { setBoardValue(next); recompute(checks, next) }} /></div> : null}
        <TextField placeholder="Example: The date moved" id="task-reason" name="reason" label="Why the change?" hint="This is optional, but it helps others follow what changed." maxLength={2000} />
      </fieldset>
    </form>

    {manager && !frozen ? <div className="card card--flush te-sections">
      <Disclosure title="Assign or reassign" icon={<UserRoundCog aria-hidden="true" />} defaultOpen={openAssign} meta={item.assigneeName ?? 'No one'}>
        <AssignForm api={api} termId={termId} item={item} options={options} members={members} disabled={busy} dirty={dirty} onSaved={() => onSaved(item.id)} onConflict={() => setConflict(true)} />
      </Disclosure>
      {timeline ? <Disclosure title="Start date" icon={<CalendarClock aria-hidden="true" />}>
        <ScheduleEditor key={item.id} api={timeline} id={item.id} disabled={busy} onPendingChange={setSchedulePending} />
      </Disclosure> : null}
    </div> : timeline && !frozen ? <div className="card card--flush te-sections"><Disclosure title="Start date" icon={<CalendarClock aria-hidden="true" />}>
      <ScheduleEditor key={item.id} api={timeline} id={item.id} disabled={busy} onPendingChange={setSchedulePending} />
    </Disclosure></div> : null}

    <OtherActions api={api} termId={termId} item={item} dirty={dirty} onSaved={() => onSaved(item.id)} onConflict={() => setConflict(true)} />
    <SaveBar dirty={dirty} saving={busy} form={formId} onDiscard={discard} message={message} saveLabel="Save changes" />
  </div>
}

function AssignForm({ api, termId, item, options, members, disabled, dirty, onSaved, onConflict, primary = false }: {
  api: TasksApi; termId: string; item: TaskItem; options: TaskOptions; members: PickerPerson[]; disabled: boolean; dirty: boolean; onSaved: () => void; onConflict: () => void; primary?: boolean
}) {
  const { send, busy } = useSend(api)
  const form = useRef<HTMLFormElement>(null)
  async function save() {
    if (dirty) { toast('Save or discard your other changes first, then reassign.', { tone: 'info' }); return false }
    if (!form.current) return false
    const f = new FormData(form.current)
    const result = await send({ command: 'assign', termId, id: item.id, version: item.version, data: {
      assigneeId: String(f.get('assigneeId') ?? ''), assignedUnitId: String(f.get('assignedUnitId') ?? '') || null,
      collaborators: extraPeople(f, String(f.get('assigneeId') ?? '')), reason: 'Assignment updated' } })
    if (!result) return false
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') onConflict(); else toast(result.error.message, { tone: 'error' }); return false }
    window.setTimeout(() => { toast('Assignment saved.'); onSaved() }, 600)
    return true
  }
  return <form ref={form} className="te-stack" onSubmit={e => e.preventDefault()}>
    <p className="field-hint">Giving it to someone new moves it back to To do and clears the checklist ticks. If you give it to another committee, that committee's head has to accept it.</p>
    <div className="form-field"><label htmlFor="task-assignee">Who's doing it?</label>
      <PersonPicker id="task-assignee" name="assigneeId" defaultValue={item.assigneeId ?? options.actorId} options={personOptions(members, { selfId: options.actorId, firstGroup: options.units.find(u => u.id === (item.assignedUnitId ?? item.leadUnitId))?.name,
        leadingOptions: item.assigneeId && !options.members.some(m => m.id === item.assigneeId) ? [{ value: item.assigneeId, label: 'Current person (no longer on the team)' }] : [] })} /></div>
    <SelectField id="task-unit" name="assignedUnitId" label="Committee doing it" defaultValue={item.assignedUnitId ?? ''}>
      <option value="">Just me (personal task)</option>
      {options.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}
    </SelectField>
    <CollaboratorPicker members={members} actorId={options.actorId} selected={item.collaborators} />
    <div className="te-actions"><Button variant={primary ? 'primary' : 'secondary'} disabled={disabled} pending={busy} pendingLabel="Saving…" successLabel="Saved" onClick={() => save()}>Save assignment</Button></div>
  </form>
}

function OtherActions({ api, termId, item, dirty, onSaved, onConflict }: { api: TasksApi; termId: string; item: TaskItem; dirty: boolean; onSaved: () => void; onConflict: () => void }) {
  const { send } = useSend(api)
  const moves = item.progressActions ?? []
  if (!moves.includes('todo') && !moves.includes('cancelled')) return null
  async function to(state: 'todo' | 'cancelled') {
    if (dirty) { toast('Save or discard your changes first.', { tone: 'info' }); return false }
    const result = await send({ command: 'transition', termId, id: item.id, version: item.version, data: { state, reason: state === 'cancelled' ? 'Cancelled' : 'Moved back to To do', evidence: item.evidence ?? '' } })
    if (!result) return false
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') onConflict(); else toast(result.error.message, { tone: 'error' }); return false }
    toast(state === 'cancelled' ? 'Task cancelled.' : 'Moved back to To do.')
    onSaved()
    return true
  }
  return <section className="te-other" aria-label="Other actions">
    {moves.includes('todo') ? <Button variant="secondary" pendingLabel="Saving…" onClick={() => to('todo')}>Move back to To do</Button> : null}
    {moves.includes('cancelled') ? <Button variant="danger" icon={<Trash2 aria-hidden="true" />} onClick={() => { void (async () => {
      const ok = await confirmSheet({ title: 'Cancel this task?', body: 'It leaves everyone\'s list. The record stays, and a head can reopen it later.', confirmLabel: 'Cancel task', cancelLabel: 'Keep it', tone: 'danger' })
      if (ok) await to('cancelled')
    })() }}>Cancel task</Button> : null}
  </section>
}

/** Checklist items as text rows with a remove button, plus "Add an item". */
function ChecklistEditor({ checks, onChange }: { checks: Check[]; onChange: (next: Check[]) => void }) {
  const last = useRef<HTMLInputElement>(null)
  const [focusNew, setFocusNew] = useState(false)
  useEffect(() => { if (focusNew) { last.current?.focus(); setFocusNew(false) } }, [focusNew])
  return <fieldset className="te-checks">
    <legend>Checklist</legend>
    <p className="field-hint">The person doing it ticks these off as they go. Empty items are left out.</p>
    {checks.length ? <ol className="te-checks__list">{checks.map((c, index) => <li key={c.id} className="te-checks__row">
      <input ref={index === checks.length - 1 ? last : undefined} aria-label={`Checklist item ${index + 1}`} value={c.text} maxLength={400} placeholder="Describe one step"
        onChange={e => onChange(checks.map((x, i) => i === index ? { ...x, text: e.target.value } : x))} />
      <button type="button" className="icon-button" aria-label={`Remove item ${index + 1}${c.text ? ': ' + c.text : ''}`} onClick={() => onChange(checks.filter(x => x.id !== c.id))}><Trash2 aria-hidden="true" /></button>
    </li>)}</ol> : null}
    <Button variant="quiet" size="sm" icon={<Plus aria-hidden="true" />} disabled={checks.length >= 50}
      onClick={() => { onChange([...checks, { id: crypto.randomUUID(), text: '', done: false }]); setFocusNew(true) }}>Add an item</Button>
  </fieldset>
}

/** Most people a task can have besides the main person (4 in all); the server enforces it too. */
const maxExtraPeople = 3
/** The extra people picked, without the main person, sorted. */
function extraPeople(form: FormData, assigneeId: string) {
  return [...new Set(form.getAll('collaborators').map(String))].filter(id => id && id !== assigneeId).sort()
}

/** Extra people on the task as checkboxes, grouped like the person pickers, inside a disclosure (no scroll inside a scroll).
 * Everyone picked sees the task in My tasks and on Today, and can update and finish it. */
function CollaboratorPicker({ members, actorId, selected = [], disabled = false }: { members: PickerPerson[]; actorId: string; selected?: string[]; disabled?: boolean }) {
  const others = members.filter(m => m.id !== actorId || selected.includes(m.id))
  const groups: { label: string | undefined; people: PickerPerson[] }[] = []
  for (const o of personOptions(others)) { const p = others.find(m => m.id === o.value)!; const last = groups[groups.length - 1]; if (last && last.label === o.group) last.people.push(p); else groups.push({ label: o.group, people: [p] }) }
  const [picked, setPicked] = useState<Set<string>>(() => new Set(selected))
  const full = picked.size >= maxExtraPeople
  return <fieldset className="collaborator-picker te-helpers" disabled={disabled} onChange={e => {
    setPicked(new Set([...e.currentTarget.querySelectorAll<HTMLInputElement>('input[name="collaborators"]:checked')].map(i => i.value)))
  }}>
    <legend className="visually-hidden">Anyone else doing it?</legend>
    <Disclosure title="Anyone else doing it?" icon={<Users aria-hidden="true" />} meta={picked.size ? `${picked.size} more` : `Up to ${maxExtraPeople} more`}>
      <p className="field-hint">Everyone you add sees it in My tasks and can update and finish it. You can add up to {maxExtraPeople} more people, so 4 in all.</p>
      {others.length ? groups.map((g, i) => <div key={(g.label ?? 'all') + i} className="te-helpers__group" role="group" aria-label={g.label}>
        {g.label ? <p className="te-helpers__heading" aria-hidden="true">{g.label}</p> : null}
        {g.people.map(m => <Checkbox key={m.id} name="collaborators" value={m.id} defaultChecked={selected.includes(m.id)} label={m.name} hint={m.position || undefined}
          disabled={full && !picked.has(m.id)} />)}
      </div>) : <p className="muted">No one else to add yet.</p>}
      {full ? <p className="field-hint" role="status">That's the most you can add. Untick someone to pick a different person.</p> : null}
    </Disclosure>
  </fieldset>
}

// Deliverables to link a task to, searchable by name or reference, with the empty choice first.
function parentOptions(parents: { id: string; name: string; reference?: { value: string } | null }[] | undefined, none: string): SearchOption[] {
  return [{ value: '', label: none }, ...(parents ?? []).map(p => ({ value: p.id, label: p.name, meta: p.reference?.value }))]
}
