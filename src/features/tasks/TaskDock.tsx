import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Flag, Hand, RotateCcw } from 'lucide-react'
import { Link } from 'react-router'
import { Button, RadioGroup, Sheet, SheetActions, StatusPill, TextAreaField, announce, toast } from '../../components/stage'
import { SlideConfirm } from '../../components/stage/SlideConfirm'
import { SlideSheet } from '../../components/stage/SlideSheet'
import type { CommandError } from '../../lib/commands'
import type { TaskItem, TaskState, TasksApi, TaskInput } from './api'

/*
 * The task's one spotlight action. It follows the state: Start work, then Mark done (simple tasks the
 * assignee can close) or "I'm done, send for review", then Accept for the head who reviews it.
 * "I'm stuck" is the quiet secondary. On phones the dock sits above the bottom bar; on wide screens it
 * is the status rail beside the page.
 */

/**
 * The people a task names, worked out once in TaskDetail (taskPeople): who hears when you start or get
 * stuck, who checks it, and why (a head never checks their own work). `short` is a first name or a
 * phrase ("a head"); `long` is the full sentence subject ("Kai Mercado, a project manager").
 */
export type TaskPeople = { tell: { short: string; many: boolean }; reviewer: { short: string; long: string }; reviewNote: string | null }

const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

type Spot = { to: TaskState; label: string; pending: string; success: string; done: string; kind: 'start' | 'finish' | 'review' | 'accept' | 'resume' }

/** progressActions from the server, or a best guess for older backends (the server still decides). */
export function movesFor(item: TaskItem): TaskState[] {
  if (item.progressActions) return item.progressActions
  if (item.state === 'done' || item.state === 'cancelled' || !item.canEdit) return []
  if (item.state === 'todo') return ['in_progress', 'blocked']
  if (item.state === 'in_progress') return ['blocked', item.taskType === 'ordinary' ? 'done' : 'ready_for_review']
  if (item.state === 'blocked') return ['in_progress']
  return item.canManage ? ['done', 'in_progress'] : []
}

function spotFor(item: TaskItem, moves: TaskState[]): Spot | null {
  const has = (s: TaskState) => moves.includes(s)
  if (item.archivedAt) return null
  if (item.state === 'todo' && has('in_progress')) return { to: 'in_progress', label: 'Start work', pending: 'Starting…', success: 'Started', done: 'Started.', kind: 'start' }
  if (item.state === 'blocked' && has('in_progress')) return { to: 'in_progress', label: 'Back to work', pending: 'Saving…', success: 'Back on it', done: 'Back in progress.', kind: 'resume' }
  if (item.state === 'in_progress' && has('done')) return { to: 'done', label: 'Mark done', pending: 'Saving…', success: 'Done', done: 'Marked done. Nice work.', kind: 'finish' }
  if (item.state === 'in_progress' && has('ready_for_review')) return { to: 'ready_for_review', label: 'I\'m done, send for review', pending: 'Sending…', success: 'Sent for review', done: 'Sent for review.', kind: 'review' }
  if (item.state === 'ready_for_review' && has('done')) return { to: 'done', label: item.taskType === 'review_required' ? 'Accept task' : 'Mark done', pending: 'Saving…', success: 'Accepted', done: 'Accepted. It counts as done.', kind: 'accept' }
  return null
}

const reasons = [
  { value: 'Waiting on someone', label: 'Waiting on someone' },
  { value: 'Not sure how to do it', label: 'Not sure how' },
  { value: 'No time this week', label: 'No time this week' },
  { value: 'Something else', label: 'Something else' },
] as const
type Reason = typeof reasons[number]['value']

export type DockResult = { ok: true; version: number } | { ok: false; error: CommandError }

export function TaskDock({ item, api, termId, done, total, people, guest, conflict, onReload, onChanged, onConflict, onShowChecklist, nextReview, nextTask }: {
  item: TaskItem; api: TasksApi; termId: string
  /** Checklist ticks as shown (they save on their own). */
  done: number; total: number
  /** Who this person deals with on this task (see taskPeople in TaskDetail). */
  people: TaskPeople
  guest: boolean
  /** Someone else saved a change: show "Load the latest" in place of the action. */
  conflict: boolean
  onReload: () => void
  /** A move saved. `from` is the state it left, for Undo; `to` is where it went. */
  onChanged: (from: TaskState, message: string, to?: TaskState) => void
  onConflict: () => void
  onShowChecklist: () => void
  /** After accepting a review: the next item waiting for this person's OK. */
  nextReview?: { href: string; count: number } | null
  /**
   * Right after this person marked it done: their next open task, or null for none (then "Back to Today").
   * Undefined while it loads, or when the task wasn't just finished here.
   */
  nextTask?: { href: string; title: string; when: string } | null
}) {
  const moves = movesFor(item)
  const spot = spotFor(item, moves)
  const canStuck = moves.includes('blocked') && item.state !== 'blocked' && !item.archivedAt
  const sendBack = item.state === 'ready_for_review' && moves.includes('in_progress')
  const reopen = (item.state === 'done' || item.state === 'cancelled') && (moves.includes('in_progress') || moves.includes('todo'))
  const left = Math.max(0, total - done)
  const gated = !!spot && (spot.kind === 'finish' || spot.kind === 'review') && left > 0
  const { tell, reviewer, reviewNote } = people

  const [hint, setHint] = useState('')
  const [stuckOpen, setStuckOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  // Ordinary tasks that aren't simple (linked to a deliverable, or someone else's): the server needs a short note to close them.
  const [finishOpen, setFinishOpen] = useState(false)
  // Finishing and accepting are final, so the button opens a pop-up with the slider.
  const [slideOpen, setSlideOpen] = useState(false)
  const needsNote = !!spot && spot.kind === 'finish' && item.canCompleteDirectly === false
  const [reason, setReason] = useState<Reason | null>(null)
  const [stuckNote, setStuckNote] = useState('')
  const [reviewNote_, setReviewNote] = useState(item.evidence ?? '')
  const [reviewError, setReviewError] = useState('')
  const finished = useRef<TaskState>(item.state)
  const pending = useRef<{ input: TaskInput; key: string } | null>(null)
  const dock = useRef<HTMLDivElement>(null)
  const hintRef = useRef<HTMLParagraphElement>(null)
  // Large text or a short screen: the floating dock, a toast and the tab bar took ~40% of the
  // screen. Compact puts "I'm stuck" beside the main button and shrinks the hint.
  const [compact, setCompact] = useState(false)

  // On phones the dock floats above the bottom bar: lift toasts above it while it shows.
  useLayoutEffect(() => {
    const el = dock.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const wide = window.matchMedia('(min-width: 60rem)')
    const root = document.documentElement
    const rem = () => parseFloat(getComputedStyle(root).fontSize) || 16
    const set = () => {
      setCompact(!wide.matches && (rem() > 17 || window.innerHeight < 700))
      if (wide.matches) root.style.removeProperty('--dock-h'); else root.style.setProperty('--dock-h', Math.max(0, el.offsetHeight - 16) + 'px')
    }
    window.addEventListener('resize', set)
    const ro = new ResizeObserver(set)
    ro.observe(el); set()
    wide.addEventListener?.('change', set)
    return () => { ro.disconnect(); window.removeEventListener('resize', set); wide.removeEventListener?.('change', set); root.style.removeProperty('--dock-h') }
  }, [])

  useEffect(() => { setHint('') }, [item.state, item.version])

  const baseHint = item.archivedAt ? 'This task is archived.'
    : item.state === 'todo' ? (spot ? `Starting tells ${tell.short} you're on it.` : 'Not started yet.')
    : item.state === 'in_progress' ? (gated ? `Tick ${left} more to finish.` : spot?.kind === 'finish' ? (needsNote ? 'Add a short note when you mark it done.' : `${total ? 'Everything is ticked. ' : ''}Done tasks can't be reopened, so check it first.`) : spot?.kind === 'review' ? (reviewNote ?? `${sentence(reviewer.short)} checks it before it counts as done.`) : 'In progress.')
    : item.state === 'blocked' ? `It's stuck for now, and ${tell.short} can see what's in the way.`
    : item.state === 'ready_for_review' ? (spot?.kind === 'accept' ? 'Check the work, then accept it or send it back.' : `Waiting for ${reviewer.short} to check it.`)
    : item.state === 'done' ? (nextTask ? 'Done. Up next for you:' : nextTask === null ? 'Done, and you have no other open tasks.' : 'Done.')
    : 'Cancelled.'

  async function move(to: TaskState, extra: { reason?: string; evidence?: string } = {}): Promise<DockResult> {
    if (!api.execute) return { ok: false, error: { kind: 'unavailable', message: 'You can\'t change this task here.', retryable: false } }
    const input: TaskInput = { command: 'transition', termId, id: item.id, version: item.version,
      data: { state: to, reason: extra.reason ?? (to === 'done' ? 'Marked done' : 'Status updated'), evidence: extra.evidence ?? item.evidence ?? '' } }
    const same = pending.current && JSON.stringify(pending.current.input) === JSON.stringify(input)
    const request = same ? pending.current! : { input, key: crypto.randomUUID() }
    pending.current = request
    const result = await api.execute(request.input, request.key)
    if (!result.ok) {
      if (!result.error.retryable) pending.current = null
      return { ok: false, error: result.error }
    }
    pending.current = null
    return { ok: true, version: result.value.version }
  }

  function failed(error: CommandError) {
    if (error.kind === 'stale_version' || error.kind === 'conflict') { onConflict(); announce('This task changed while you had it open. Load the latest, then try again.'); return }
    setHint(error.retryable ? 'Couldn\'t confirm that. Try again; it won\'t happen twice.' : error.message)
    toast(error.retryable ? 'Couldn\'t confirm that. Try again.' : error.message, { tone: 'error' })
  }

  async function runSpot() {
    if (!spot) return false
    const from = item.state
    const result = await move(spot.to)
    if (!result.ok) { failed(result.error); return false }
    announce(spot.done)
    // Let the button land on its success state before the page swaps to the new state.
    window.setTimeout(() => onChanged(from, spot.done, spot.to), 1000)
    return true
  }

  const slides = !!spot && !gated && !needsNote && (spot.kind === 'finish' || spot.kind === 'accept')
  async function slideSpot() {
    if (!spot) return false
    const result = await move(spot.to)
    if (!result.ok) { failed(result.error); return false }
    return true
  }

  function onSpot() {
    if (!spot) return
    if (gated) {
      setHint(`Tick ${left} more to finish.`)
      hintRef.current?.animate?.([{ transform: 'translateX(0)' }, { transform: 'translateX(-4px)' }, { transform: 'translateX(4px)' }, { transform: 'none' }], { duration: 260, easing: 'ease-out' })
      onShowChecklist()
      return
    }
    if (spot.kind === 'review') { setReviewError(''); setReviewOpen(true); return }
    if (needsNote) { setReviewError(''); setFinishOpen(true); return }
    if (slides) { setSlideOpen(true); return }
    return runSpot()
  }

  async function sendForReview() {
    if (!reviewNote_.trim()) { setReviewError('Add a short note so the reviewer knows what you did.'); return false }
    const from = item.state
    const result = await move('ready_for_review', { reason: 'Sent for review', evidence: reviewNote_.trim() })
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setReviewOpen(false); onConflict() } else setReviewError(result.error.message); return false }
    window.setTimeout(() => { setReviewOpen(false); onChanged(from, `Sent to ${reviewer.short} for review.`) }, 700)
    return true
  }

  async function finishWithNote() {
    if (!reviewNote_.trim()) { setReviewError('Add a short note about what you did.'); return false }
    const from = item.state
    const result = await move('done', { reason: 'Marked done', evidence: reviewNote_.trim() })
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setFinishOpen(false); onConflict() } else setReviewError(result.error.message); return false }
    finished.current = from
    return true
  }

  async function tellStuck() {
    const why = reason ?? 'Something else'
    const from = item.state
    const result = await move('blocked', { reason: stuckNote.trim() ? `${why}: ${stuckNote.trim()}` : why })
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setStuckOpen(false); onConflict() } else toast(result.error.message, { tone: 'error' }); return false }
    window.setTimeout(() => { setStuckOpen(false); setStuckNote(''); setReason(null); onChanged(from, `${sentence(tell.short)} can see you're stuck.`) }, 700)
    return true
  }

  async function secondary(to: TaskState, message: string) {
    const from = item.state
    const result = await move(to, { reason: to === 'in_progress' && item.state === 'ready_for_review' ? 'Sent back for changes' : 'Reopened' })
    if (!result.ok) { failed(result.error); return false }
    window.setTimeout(() => onChanged(from, message), 1000)
    return true
  }

  if (guest && !spot && !canStuck) return null
  const showNext = !!nextReview && item.state === 'done' && !conflict
  const showNextTask = !showNext && nextTask !== undefined && item.state === 'done' && !conflict
  const hintText = showNext ? `Accepted. ${nextReview!.count} more ${nextReview!.count === 1 ? 'is' : 'are'} waiting for your OK.` : hint || baseHint
  const hintEl = !conflict ? <p ref={hintRef} className={`td-dock__hint${gated ? ' td-dock__hint--gate' : ''}`} id={`dock-hint-${item.id}`} aria-live="polite">{hintText}</p> : null
  return <div ref={dock} className="td-dock" data-state={item.state} data-compact={compact || undefined} data-gated={gated || undefined}>
    <div className="td-dock__status"><span className="td-dock__label">Status</span><StatusPill state={item.state} /></div>
    {/* The hint sits under the button while it is gated, so it explains the button without covering the checklist. */}
    {gated ? null : hintEl}
    {conflict ? <div className="td-dock__conflict" role="alert"><p><b>This task changed while you had it open.</b> Load the latest, then try again. Nothing you typed is lost.</p>
      <Button block variant="inverse" onClick={onReload}>Load the latest</Button></div> : null}
    {spot && !conflict ? <Button block variant={gated ? 'secondary' : 'primary'} className="button td-dock__spot" data-gated={gated || undefined} onClick={onSpot} pendingLabel={spot.pending}
      aria-describedby={gated ? `dock-hint-${item.id}` : undefined}
      successLabel={spot.kind === 'review' || slides ? undefined : spot.success}>{gated ? <>{spot.label}<span className="td-dock__left">{left} left</span></> : spot.label}</Button> : null}
    {showNextTask ? (nextTask
      ? <Link className="button button--primary button--block td-dock__spot td-dock__next" to={nextTask.href}>
        <span className="td-dock__next-text"><span>Next task</span><span className="td-dock__next-title">{nextTask.title}{nextTask.when ? ` · ${nextTask.when}` : ''}</span></span>
        <ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" /></Link>
      : <Link className="button button--secondary button--block td-dock__spot" to="/">Back to Today<ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" /></Link>) : null}
    {showNext ? <Link className="button button--primary button--block td-dock__spot" to={nextReview!.href}>Next to review ({nextReview!.count})<ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" /></Link> : null}
    {gated ? hintEl : null}
    <div className="td-dock__more" hidden={conflict || undefined}>
      {sendBack ? <Button variant="secondary" block icon={<RotateCcw aria-hidden="true" />} pendingLabel="Sending back…" successLabel="Sent back"
        onClick={() => secondary('in_progress', 'Sent back. It\'s in progress again.')}>Send back for changes</Button> : null}
      {canStuck ? <Button variant="quiet" icon={<Flag aria-hidden="true" />} onClick={() => setStuckOpen(true)}>I'm stuck</Button> : null}
      {reopen ? <Button variant="quiet" icon={<RotateCcw aria-hidden="true" />} pendingLabel="Reopening…" successLabel="Reopened"
        onClick={() => secondary(moves.includes('in_progress') ? 'in_progress' : 'todo', 'Reopened. It\'s back on the list.')}>Reopen task</Button> : null}
    </div>

    <Sheet open={stuckOpen} onClose={() => setStuckOpen(false)} title="What's in the way?"
      description={`${sentence(tell.short)} ${tell.many ? 'get' : 'gets'} a note right away. You can keep working on the parts you can do.`}
      footer={<SheetActions>
        <Button block icon={<Hand aria-hidden="true" />} pendingLabel="Sending…" successLabel={tell.many ? 'Sent' : `${sentence(tell.short)} knows`} onClick={() => tellStuck()}>Tell {tell.short}</Button>
        <Button block variant="quiet" onClick={() => setStuckOpen(false)}>Cancel</Button>
      </SheetActions>}>
      <RadioGroup label="Reason" value={reason} onChange={setReason} options={reasons.map(r => ({ value: r.value, label: r.label }))} />
      <TextAreaField placeholder="Example: The files are in our shared folder" id={`stuck-${item.id}`} label={<>Anything {tell.short} should know? <span className="muted">Optional</span></>} maxLength={1500} value={stuckNote} onChange={e => setStuckNote(e.target.value)} />
    </Sheet>

    <Sheet open={reviewOpen} onClose={() => setReviewOpen(false)} title="Send for review"
      description={`${reviewNote ?? `${sentence(reviewer.long)} checks it.`} You'll get a note when it's accepted.`}
      footer={<SheetActions>
        <Button block pendingLabel="Sending…" successLabel="Sent for review" onClick={() => sendForReview()}>Send for review</Button>
        <Button block variant="quiet" onClick={() => setReviewOpen(false)}>Cancel</Button>
      </SheetActions>}>
      <TextAreaField placeholder="Example: Booked the room and saved the receipt in our folder" id={`review-${item.id}`} label="What did you do?" hint="Add links to the work if you have them." required maxLength={4000}
        value={reviewNote_} error={reviewError || undefined} onChange={e => { setReviewNote(e.target.value); setReviewError('') }} />
    </Sheet>

    {spot && slides && !conflict ? <SlideSheet open={slideOpen} onClose={() => setSlideOpen(false)} title={spot.kind === 'accept' ? 'Accept this work?' : 'Mark this done?'}
      description={spot.kind === 'accept' ? 'It counts as done once you accept it, and it can\'t be reopened after that.' : 'It counts as done right away, and it can\'t be reopened after that.'}
      action={spot.kind === 'accept' ? 'accept' : 'mark done'} doneLabel={spot.success} onConfirm={slideSpot} onDone={() => onChanged(item.state, spot.done, spot.to)} /> : null}

    <Sheet open={finishOpen} onClose={() => setFinishOpen(false)} title="Mark done"
      description="A short note goes with this task because it's part of bigger work. It counts as done right away and can't be reopened."
      footer={<SheetActions>
        <SlideConfirm action="mark done" onConfirm={finishWithNote} onDone={() => { setFinishOpen(false); onChanged(finished.current, 'Marked done. Nice work.', 'done') }} />
        <Button block variant="quiet" onClick={() => setFinishOpen(false)}>Cancel</Button>
      </SheetActions>}>
      <TextAreaField placeholder="Example: Booked the room and saved the receipt in our folder" id={`finish-${item.id}`} label="What did you do?" hint="Add links to the work if you have them." required maxLength={4000}
        value={reviewNote_} error={reviewError || undefined} onChange={e => { setReviewNote(e.target.value); setReviewError('') }} />
    </Sheet>
  </div>
}
