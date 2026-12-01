import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { ArrowRight, Flag, Hand, RotateCcw } from 'lucide-react'
import { Link } from 'react-router'
import { Button, RadioGroup, Sheet, SheetActions, StatusPill, TextAreaField, announce, toast } from '../../components/stage'
import { celebrate } from '../../components/celebrate'
import type { CommandError } from '../../lib/commands'
import type { TaskItem, TaskState, TasksApi, TaskInput } from './api'

/*
 * The task's one spotlight action. It follows the state: Start work, then Mark done (simple tasks the
 * assignee can close) or "I'm done, send for review", then Accept for the head who reviews it.
 * "I'm stuck" is the quiet secondary. On phones the dock sits above the bottom bar; on wide screens it
 * is the status rail beside the page.
 */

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

export function TaskDock({ item, api, termId, done, total, ownerName, guest, conflict, onReload, onChanged, onConflict, onShowChecklist, nextReview }: {
  item: TaskItem; api: TasksApi; termId: string
  /** Checklist ticks as shown (they save on their own). */
  done: number; total: number
  ownerName: string
  guest: boolean
  /** Someone else saved a change: show "Load the latest" in place of the action. */
  conflict: boolean
  onReload: () => void
  /** A move saved. `from` is the state it left, for Undo. */
  onChanged: (from: TaskState, message: string) => void
  onConflict: () => void
  onShowChecklist: () => void
  /** After accepting a review: the next item waiting for this person's OK. */
  nextReview?: { href: string; count: number } | null
}) {
  const moves = movesFor(item)
  const spot = spotFor(item, moves)
  const canStuck = moves.includes('blocked') && item.state !== 'blocked' && !item.archivedAt
  const sendBack = item.state === 'ready_for_review' && moves.includes('in_progress')
  const reopen = (item.state === 'done' || item.state === 'cancelled') && (moves.includes('in_progress') || moves.includes('todo'))
  const left = Math.max(0, total - done)
  const gated = !!spot && (spot.kind === 'finish' || spot.kind === 'review') && left > 0
  const first = ownerName.split(/\s+/)[0] || 'the owner'

  const [hint, setHint] = useState('')
  const [stuckOpen, setStuckOpen] = useState(false)
  const [reviewOpen, setReviewOpen] = useState(false)
  const [reason, setReason] = useState<Reason | null>(null)
  const [stuckNote, setStuckNote] = useState('')
  const [reviewNote, setReviewNote] = useState(item.evidence ?? '')
  const [reviewError, setReviewError] = useState('')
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
    : item.state === 'todo' ? (spot ? `Starting tells ${first} you're on it.` : 'Not started yet.')
    : item.state === 'in_progress' ? (gated ? `Tick ${left} more to finish.` : spot?.kind === 'finish' ? (total ? 'All ticked. You can finish it yourself.' : 'You can finish it yourself.') : spot?.kind === 'review' ? `A head checks it before it counts as done.` : 'In progress.')
    : item.state === 'blocked' ? `Stuck. ${first} can see what's in the way.`
    : item.state === 'ready_for_review' ? (spot?.kind === 'accept' ? 'Check the work, then accept it or send it back.' : 'Waiting for a head to check it.')
    : item.state === 'done' ? 'Done.'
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
    if (spot.to === 'done' && dock.current) void celebrate(dock.current.querySelector('.td-dock__spot'), 'complete')
    announce(spot.done)
    // Let the button land on its success state before the page swaps to the new state.
    window.setTimeout(() => onChanged(from, spot.done), 1000)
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
    return runSpot()
  }

  async function sendForReview() {
    if (!reviewNote.trim()) { setReviewError('Add a short note so the reviewer knows what you did.'); return false }
    const from = item.state
    const result = await move('ready_for_review', { reason: 'Sent for review', evidence: reviewNote.trim() })
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setReviewOpen(false); onConflict() } else setReviewError(result.error.message); return false }
    window.setTimeout(() => { setReviewOpen(false); onChanged(from, `Sent to ${first} for review.`) }, 700)
    return true
  }

  async function tellStuck() {
    const why = reason ?? 'Something else'
    const from = item.state
    const result = await move('blocked', { reason: stuckNote.trim() ? `${why}: ${stuckNote.trim()}` : why })
    if (!result.ok) { if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { setStuckOpen(false); onConflict() } else toast(result.error.message, { tone: 'error' }); return false }
    window.setTimeout(() => { setStuckOpen(false); setStuckNote(''); setReason(null); onChanged(from, `${first} can see you're stuck.`) }, 700)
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
      successLabel={spot.kind === 'review' ? undefined : spot.success}>{gated ? <>{spot.label}<span className="td-dock__left">{left} left</span></> : spot.label}</Button> : null}
    {showNext ? <Link className="button button--primary button--block td-dock__spot" to={nextReview!.href}>Next to review ({nextReview!.count})<ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" /></Link> : null}
    {gated ? hintEl : null}
    <div className="td-dock__more" hidden={conflict || undefined}>
      {sendBack ? <Button variant="secondary" block icon={<RotateCcw aria-hidden="true" />} pendingLabel="Sending back…" successLabel="Sent back"
        onClick={() => secondary('in_progress', 'Sent back. It is in progress again.')}>Send back for changes</Button> : null}
      {canStuck ? <Button variant="quiet" icon={<Flag aria-hidden="true" />} onClick={() => setStuckOpen(true)}>I'm stuck</Button> : null}
      {reopen ? <Button variant="quiet" icon={<RotateCcw aria-hidden="true" />} pendingLabel="Reopening…" successLabel="Reopened"
        onClick={() => secondary(moves.includes('in_progress') ? 'in_progress' : 'todo', 'Reopened. It is back on the list.')}>Reopen task</Button> : null}
    </div>

    <Sheet open={stuckOpen} onClose={() => setStuckOpen(false)} title="What's in the way?"
      description={`${first} gets a note right away. You can keep working on the parts you can do.`}
      footer={<SheetActions>
        <Button block icon={<Hand aria-hidden="true" />} pendingLabel="Sending…" successLabel={`${first} knows`} onClick={() => tellStuck()}>Tell {first}</Button>
        <Button block variant="quiet" onClick={() => setStuckOpen(false)}>Cancel</Button>
      </SheetActions>}>
      <RadioGroup label="Reason" value={reason} onChange={setReason} options={reasons.map(r => ({ value: r.value, label: r.label }))} />
      <TextAreaField id={`stuck-${item.id}`} label={<>Anything {first} should know? <span className="muted">Optional</span></>} maxLength={1500} value={stuckNote} onChange={e => setStuckNote(e.target.value)} />
    </Sheet>

    <Sheet open={reviewOpen} onClose={() => setReviewOpen(false)} title="Send for review"
      description={`${first} or another head checks it. You'll get a note when it's accepted.`}
      footer={<SheetActions>
        <Button block pendingLabel="Sending…" successLabel="Sent for review" onClick={() => sendForReview()}>Send for review</Button>
        <Button block variant="quiet" onClick={() => setReviewOpen(false)}>Cancel</Button>
      </SheetActions>}>
      <TextAreaField id={`review-${item.id}`} label="What did you do?" hint="Add links to the work if you have them." required maxLength={4000}
        value={reviewNote} error={reviewError || undefined} onChange={e => { setReviewNote(e.target.value); setReviewError('') }} />
    </Sheet>
  </div>
}
