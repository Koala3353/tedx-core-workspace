import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate } from 'react-router'
import { ArrowDown, CheckCircle2, CircleDot, Copy, Eye, Flag, Hourglass, PlayCircle, RotateCcw, UserPlus, Waypoints } from 'lucide-react'
import { Button, ProgressBar, Sheet, SheetActions, TextField, announce, confirmSheet, toast } from '../../components/stage'
import { InlineError, Skeleton } from '../../components/stage/states'
import { formatDateTime, formatDay, formatDue } from '../shared/dates'
import { firstName } from '../who-to-ask/askPerson'
import { movesFor, type TaskPeople } from './TaskDock'
import type { TaskHistoryEntry, TaskItem, TaskState, TasksApi } from './api'

/** Where a "What to do next" link takes you on the page. */
export type TaskSpot = 'checklist' | 'updates' | 'files' | 'together' | 'needs'

const cap = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const stateWords: Record<TaskState, string> = { todo: 'To do', in_progress: 'In progress', blocked: 'Stuck', ready_for_review: 'Waiting for review', done: 'Done', cancelled: 'Cancelled' }

type Step = { tone: 'neutral' | 'warn' | 'info' | 'ok'; icon: ReactNode; title: string; body: ReactNode; go?: { label: string; to: TaskSpot } | { label: string; run: () => void } }

/**
 * "What to do next": one plain sentence about where the task stands and what this person does now.
 * Never a red button: the one spotlight action stays in the dock (bottom on phones, rail on wide screens).
 */
export function NextStep({ item, me, people, done, total, onGo, onAssign }: {
  item: TaskItem; me: string | null; people: TaskPeople; done: number; total: number
  onGo: (to: TaskSpot) => void; onAssign: () => void
}) {
  const step = stepFor(item, me, people, done, total, onAssign)
  const go = step.go
  return <section className="td-next" data-tone={step.tone} aria-labelledby={'next-' + item.id}>
    <span className="td-next__icon" aria-hidden="true">{step.icon}</span>
    <div className="td-next__txt">
      <p className="td-next__eyebrow">What to do next</p>
      <h2 id={'next-' + item.id} className="td-next__title" aria-live="polite">{step.title}</h2>
      <div className="td-next__body">{step.body}</div>
      {go ? <Button variant="quiet" size="sm" className="td-next__go" icon={'to' in go ? <ArrowDown aria-hidden="true" /> : <UserPlus aria-hidden="true" />}
        onClick={() => { if ('to' in go) onGo(go.to); else go.run() }}>{go.label}</Button> : null}
    </div>
  </section>
}

function stepFor(item: TaskItem, me: string | null, people: TaskPeople, done: number, total: number, onAssign: () => void): Step {
  const mine = !!me && item.assigneeId === me
  const who = item.assigneeName ? firstName(item.assigneeName) : null
  const left = Math.max(0, total - done)
  const { tell, reviewer } = people
  const canAccept = item.state === 'ready_for_review' && movesFor(item).includes('done')
  // A review task back in progress with a note on it went to the reviewer and came back.
  const sentBack = item.state === 'in_progress' && item.taskType !== 'ordinary' && !!item.evidence
  if (item.archivedAt) return { tone: 'neutral', icon: <CircleDot />, title: 'Archived', body: <p>This task is archived, so there's nothing more to do here.</p> }
  if (item.state === 'cancelled') return { tone: 'neutral', icon: <CircleDot />, title: 'Cancelled', body: <p>No one needs to work on this any more.</p> }
  if (item.state === 'done') return item.ownerId === me
    ? { tone: 'ok', icon: <CheckCircle2 />, title: 'Done', body: <p>If another committee needs this next, you can hand it off to them below.</p>, go: { label: 'Hand it off', to: 'together' } }
    : { tone: 'ok', icon: <CheckCircle2 />, title: 'Done', body: <p>There's nothing more to do here.</p> }
  if (item.state === 'blocked') return mine
    ? { tone: 'warn', icon: <Flag />, title: 'You said you\'re stuck', body: <><p>{item.blockedReason ? <>What's in the way: <b>{item.blockedReason}</b>. </> : null}{cap(tell.short)} can see it.</p><p>{item.dependencyBlocked ? 'It also waits on another task to finish. ' : ''}When it's sorted, press <b>Back to work</b>.</p></>, go: item.dependencyBlocked ? { label: 'See what it waits on', to: 'needs' } : undefined }
    : { tone: 'warn', icon: <Flag />, title: `${who ?? 'The person on it'} is stuck`, body: <p>{item.blockedReason ? <>What's in the way: <b>{item.blockedReason}</b>. </> : null}{item.canManage ? 'Post an update to help, or reassign it.' : 'Post an update if you can help.'}</p>, go: { label: 'Post an update', to: 'updates' } }
  if (item.dependencyBlocked && item.state !== 'ready_for_review') return { tone: 'warn', icon: <Waypoints />, title: 'Waiting on another task first',
    body: <p>A task this one needs isn't finished yet. You can get ready, but you can't finish until it is.</p>, go: { label: 'See what it needs', to: 'needs' } }
  if (item.state === 'ready_for_review') {
    if (canAccept && !mine) return { tone: 'info', icon: <Eye />, title: 'Your turn to check it', body: <>{item.evidence ? <p className="td-next__quote record-text">"{item.evidence}"</p> : null}<p>Read {who ? `${who}'s` : 'their'} note, open the files, then accept it or send it back.</p></>, go: { label: 'Open files', to: 'files' } }
    return { tone: 'info', icon: <Hourglass />, title: mine ? `Waiting for ${reviewer.short} to check it` : 'Waiting for review', body: <p>{mine ? `You'll get a note when it's accepted.${total ? ' The checklist is locked until then.' : ''}` : `${cap(reviewer.short)} ${reviewer.short === 'you' ? 'check' : 'checks'} it next.`}</p> }
  }
  if (item.state === 'todo') {
    if (mine) return { tone: 'neutral', icon: <PlayCircle />, title: 'Start when you\'re ready', body: <p>Press <b>Start work</b> so {tell.short} {tell.many ? 'know' : 'knows'} you're on it.{total ? ` Then tick the ${total} checklist ${total === 1 ? 'item' : 'items'} as you go.` : ''}</p> }
    if (!item.assigneeId && item.canManage && item.canEdit) return { tone: 'warn', icon: <UserPlus />, title: 'No one is on this yet', body: <p>Assign someone so it shows up on their Today.</p>, go: { label: 'Assign someone', run: onAssign } }
    return { tone: 'neutral', icon: <CircleDot />, title: 'Not started yet', body: <p>{who ?? 'The person on it'} hasn't started yet. Once they do, updates show up below.</p> }
  }
  // In progress.
  if (!mine) return { tone: 'neutral', icon: <PlayCircle />, title: `${who ?? 'Someone'} is working on it`, body: <p>{total ? `${done} of ${total} checklist items done. ` : ''}Updates show up below.</p> }
  if (sentBack) return { tone: 'warn', icon: <RotateCcw />, title: 'Sent back for changes', body: <p>{cap(reviewer.short)} asked for changes. Read the latest update, fix what they asked, then send it for review again.</p>, go: { label: 'Read updates', to: 'updates' } }
  if (left > 0) return { tone: 'neutral', icon: <PlayCircle />, title: 'Keep going', body: <p>{left} of {total} checklist {total === 1 ? 'item' : 'items'} left. Tick each one as you finish it.</p>, go: { label: 'Go to the checklist', to: 'checklist' } }
  const how = item.taskType === 'review_required' ? <p>Press <b>I'm done, send for review</b>. {cap(reviewer.long)} {reviewer.long === 'you' ? 'check' : 'checks'} it before it counts as done.</p>
    : item.taskType === 'governed' ? <p>It counts as done once its Budget or Publicity sign-off is approved.</p>
    : <p>When it's all done, press <b>Mark done</b>. Done tasks can't be reopened.</p>
  // No checklist: right after Start work this is simply "working on it", not a nudge to finish.
  return total ? { tone: 'ok', icon: <CheckCircle2 />, title: 'Ready to finish?', body: how }
    : { tone: 'neutral', icon: <PlayCircle />, title: 'Working on it', body: how }
}

/** Who does it, who checks it, and the due date with a quick change for heads. */
export function TaskPeopleRow({ item, me, people, done, total, onChangeDue, onChangeAssignee }: { item: TaskItem; me: string | null; people: TaskPeople; done: number; total: number; onChangeDue?: () => void; onChangeAssignee?: () => void }) {
  const mine = !!me && item.assigneeId === me
  const due = item.dueAt ?? item.dueOn
  const [checkLabel, checks] = item.taskType === 'review_required' ? ['Checked by', cap(people.reviewer.long)]
    : item.taskType === 'governed' ? ['Approved by', 'Budget or Publicity sign-off']
    : ['Finished by', `${mine ? 'You' : item.assigneeName ? firstName(item.assigneeName) : 'The person on it'}, no review needed`]
  return <dl className="td-who">
    <div><dt>Doing it</dt><dd>{mine ? 'You' : item.assigneeName ?? 'No one yet'}
      {onChangeAssignee ? <button type="button" className="td-link td-who__change" onClick={onChangeAssignee}>{item.assigneeName ? 'Change' : 'Assign'}<span className="visually-hidden"> who is doing it</span></button> : null}</dd></div>
    <div><dt>{checkLabel}</dt><dd>{checks}</dd></div>
    <div><dt>Due</dt><dd className={item.overdue ? 'td-who__late' : undefined}>{due ? <>{formatDue(due)}{formatDue(due).includes(formatDay(due).split(' ').slice(0, 2).join(' ')) ? null : <span className="muted td-who__sub">{formatDay(due)}</span>}</> : 'No due date'}
      {onChangeDue ? <button type="button" className="td-link td-who__change" onClick={onChangeDue}>Change<span className="visually-hidden"> due date</span></button> : null}</dd></div>
    {item.ownerName && item.ownerId !== item.assigneeId ? <div><dt>Set by</dt><dd>{item.ownerId === me ? 'You' : item.ownerName}</dd></div> : null}
    {total ? <div className="td-who__wide"><dt>Progress</dt><dd className="td-who__progress"><span className="tnum">{done} of {total} done</span><ProgressBar value={done} max={total} label={`${done} of ${total} checklist items done`} tone={done === total ? 'ok' : 'ink'} /></dd></div> : null}
  </dl>
}

const isoDay = (value: string | null) => value ? value.slice(0, 10) : ''

/** The fields update_task needs, from the current copy. */
function updateData(item: TaskItem) {
  return { title: item.title, summary: item.summary, body: item.body, leadUnitId: item.leadUnitId, dueOn: item.dueAt ? null : item.dueOn, dueAt: item.dueAt,
    classification: item.classification, taskType: item.taskType, assigneeId: item.assigneeId, assignedUnitId: item.assignedUnitId, collaborators: item.collaborators, checklist: item.checklist }
}

/** Heads: move the due date without opening the editor. */
export function DueSheet({ open, item, api, termId, onClose, onSaved, onConflict }: {
  open: boolean; item: TaskItem; api: TasksApi; termId: string; onClose: () => void; onSaved: (message: string) => void; onConflict: () => void
}) {
  const [value, setValue] = useState(isoDay(item.dueOn ?? item.dueAt))
  const [error, setError] = useState('')
  useEffect(() => { if (open) { setValue(isoDay(item.dueOn ?? item.dueAt)); setError('') } }, [open, item.dueOn, item.dueAt])
  async function save() {
    if (!api.execute) return false
    if (!value) { setError('Pick a date.'); return false }
    const result = await api.execute({ command: 'update', termId, id: item.id, version: item.version, data: { ...updateData(item), dueOn: value, dueAt: null, reason: 'Due date changed' } }, crypto.randomUUID())
    if (!result.ok) {
      if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { onClose(); onConflict(); return false }
      setError(result.error.message); return false
    }
    announce('Due date changed.')
    window.setTimeout(() => onSaved(`Due date moved to ${formatDay(value)}.`), 600)
    return true
  }
  return <Sheet open={open} onClose={onClose} title="Change the due date"
    description={item.assigneeName ? `${firstName(item.assigneeName)} sees the new date on their Today.` : 'The new date shows on the task right away.'}
    footer={<SheetActions>
      <Button block pendingLabel="Saving…" successLabel="Saved" onClick={() => save()}>Save date</Button>
      <Button block variant="quiet" onClick={onClose}>Cancel</Button>
    </SheetActions>}>
    <TextField id={'due-' + item.id} type="date" label="Aim to finish by" hint="Any time that day counts, up to 11:59 PM Manila time." value={value} error={error || undefined}
      onChange={e => { setValue(e.target.value); setError('') }} />
  </Sheet>
}

/** Heads: a fresh copy of this task (checklist unticked), then open it. */
export function useDuplicate(item: TaskItem, api: TasksApi, termId: string) {
  const navigate = useNavigate()
  return async () => {
    if (!api.execute) return false
    if (!await confirmSheet({ title: 'Duplicate this task?', body: `You get a new task called "Copy of ${item.title}" with the same details and an unticked checklist. It goes to ${item.assigneeName ?? 'no one yet'}. You can edit it after.`, confirmLabel: 'Duplicate', cancelLabel: 'Cancel' })) return false
    const data = { title: ('Copy of ' + item.title).slice(0, 200), summary: item.summary, body: item.body, parentId: item.parentId, dueOn: item.dueAt ? isoDay(item.dueAt) : item.dueOn, dueAt: null,
      classification: item.classification, taskType: item.taskType, leadUnitId: item.leadUnitId, assigneeId: item.assigneeId, assignedUnitId: item.assignedUnitId, collaborators: item.collaborators,
      checklist: item.checklist.map(c => ({ id: crypto.randomUUID(), text: c.text, done: false })), reason: 'Duplicated' }
    const result = await api.execute({ command: 'create', termId, data }, crypto.randomUUID())
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return false }
    toast('Copy made. You\'re looking at it now.')
    void navigate('/tasks/' + result.value.workItemId)
    return true
  }
}

export function DuplicateButton({ item, api, termId }: { item: TaskItem; api: TasksApi; termId: string }) {
  const duplicate = useDuplicate(item, api, termId)
  return <Button variant="secondary" size="sm" icon={<Copy aria-hidden="true" />} pendingLabel="Copying…" onClick={() => duplicate()}>Duplicate</Button>
}

/** Who changed what, from the saved versions. Hidden when the backend has no history yet. */
export function TaskHistory({ api, id, epoch }: { api: TasksApi; id: string; epoch: number }) {
  const [rows, setRows] = useState<TaskHistoryEntry[] | null>()
  const [error, setError] = useState(false)
  const [reload, setReload] = useState(0)
  useEffect(() => {
    let live = true
    if (!api.history) return
    void api.history(id).then(r => { if (live) { setRows(r); setError(false) } }, () => { if (live) setError(true) })
    return () => { live = false }
  }, [api, id, epoch, reload])
  if (!api.history) return null
  if (error) return <InlineError title="Couldn't load the history" description="The rest of the task works. Try again." onRetry={() => setReload(n => n + 1)} noDeveloper />
  if (rows === undefined) return <Skeleton rows={2} variant="lines" label="Loading history" />
  if (!rows || !rows.length) return <p className="muted">No changes recorded yet.</p>
  return <ol className="td-history">{rows.map((row, i) => {
    const prev = rows[i + 1]
    return <li key={row.version}><p><b>{row.actorName ?? 'Someone'}</b> {describe(row, prev)}</p><p className="muted">{formatDateTime(row.recordedAt)}</p></li>
  })}</ol>
}

function describe(row: TaskHistoryEntry, prev?: TaskHistoryEntry): string {
  if (!prev) return 'created the task.'
  const parts: string[] = []
  if (row.state !== prev.state) parts.push(`moved it to ${stateWords[row.state]}`)
  if (row.assigneeName !== prev.assigneeName) parts.push(row.assigneeName ? `gave it to ${row.assigneeName}` : 'took it off the person on it')
  if ((row.dueOn ?? row.dueAt) !== (prev.dueOn ?? prev.dueAt)) parts.push(row.dueOn || row.dueAt ? `moved the due date to ${formatDay(row.dueOn ?? row.dueAt)}` : 'removed the due date')
  if (!parts.length) return row.reason === 'Checklist updated' ? 'ticked the checklist.' : 'edited the details.'
  return parts.join(', ') + '.'
}

