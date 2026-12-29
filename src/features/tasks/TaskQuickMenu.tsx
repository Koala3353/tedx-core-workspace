import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { MoreHorizontal } from 'lucide-react'
import { Button, confirmSheet, stateLabel, toast } from '../../components/stage'
import { SlideConfirm } from '../../components/stage/SlideConfirm'
import type { TaskItem, TaskState, TasksApi } from './api'
import '../shared/shared.css'

/** The one step that usually comes next: start it, finish it, or send it to be checked. Null when the task page is needed. */
export function nextMove(task: TaskItem): { to: TaskState; label: string; done: string } | null {
  const can = task.progressActions ?? []
  if (task.state === 'todo' && can.includes('in_progress')) return { to: 'in_progress', label: 'Start', done: 'You started this task.' }
  if (task.state !== 'in_progress' || !task.checklist.every(c => c.done)) return null
  if (can.includes('done')) return { to: 'done', label: 'Mark done', done: 'Marked done.' }
  return null
}

/** Move a task along from the "Next up" card on Today: one tap to start it, a slide to finish it. */
export function NextMoveButton({ task, api, termId, onChanged }: { task: TaskItem; api: TasksApi; termId: string; onChanged: () => void }) {
  const move = nextMove(task)
  if (!move || !api.execute) return null
  const { execute } = api
  async function run() {
    if (!move) return false
    const result = await execute({ command: 'transition', termId, id: task.id, version: task.version,
      data: { state: move.to, reason: move.to === 'done' ? 'Marked done' : 'Status updated', evidence: task.evidence ?? '' } }, crypto.randomUUID())
    if (!result.ok) { toast(result.error.kind === 'stale_version' || result.error.kind === 'conflict' ? 'Someone just changed this task. Please try again.' : result.error.message, { tone: 'error' }); onChanged(); return false }
    return true
  }
  const after = () => { toast(move.done); onChanged() }
  if (move.to === 'done') return <SlideConfirm action="mark done" aria-label={`${move.label}: ${task.title}`} onConfirm={run} onDone={after} />
  return <Button variant="secondary" pendingLabel="Saving…" aria-label={`${move.label}: ${task.title}`} onClick={async () => { if (!await run()) return false; after(); return true }}>{move.label}</Button>
}

type Loaded = { state: 'idle' } | { state: 'loading' } | { state: 'error' } | { state: 'none' } | { state: 'ready'; task: TaskItem }

/**
 * "..." on a Work list row: change a task's status or delete it without opening it (feature request
 * b08177c0). The list rows don't carry the version or the allowed moves, so the menu reads the task when
 * it opens and offers only what the server allows. Being stuck needs a reason and finishing with an
 * unticked checklist isn't allowed, so those open the task instead. The server re-checks every move.
 */
export function TaskQuickMenu({ id, title, api, termId, onChanged }: {
  id: string; title: string; api: TasksApi; termId: string; onChanged: () => void
}) {
  const ref = useRef<HTMLDetailsElement>(null)
  const [loaded, setLoaded] = useState<Loaded>({ state: 'idle' })
  const [busy, setBusy] = useState(false)

  // Close on a click elsewhere or Escape, like other menus.
  useEffect(() => {
    function away(event: Event) { if (ref.current?.open && !ref.current.contains(event.target as Node)) ref.current.open = false }
    function key(event: KeyboardEvent) { if (event.key === 'Escape' && ref.current?.open) { ref.current.open = false; ref.current.querySelector('summary')?.focus() } }
    document.addEventListener('pointerdown', away)
    document.addEventListener('keydown', key)
    return () => { document.removeEventListener('pointerdown', away); document.removeEventListener('keydown', key) }
  }, [])

  function opened() {
    const menu = ref.current
    if (!menu?.open || !api.detail) return
    // Open upward when there isn't room below (the last rows of a long list).
    menu.classList.toggle('overflow-menu--up', window.innerHeight - menu.getBoundingClientRect().bottom < 280)
    // Reopening shows what we already know straight away and refreshes it quietly.
    if (loaded.state !== 'ready') setLoaded({ state: 'loading' })
    api.detail(id).then(task => setLoaded(task ? { state: 'ready', task } : { state: 'none' }), () => setLoaded({ state: 'error' }))
  }

  async function move(task: TaskItem, to: TaskState) {
    if (!api.execute || busy) return
    if (to === 'cancelled') {
      const ok = await confirmSheet({ title: 'Delete this task?', body: 'It leaves everyone\'s list, but the history stays and a head can bring it back later.', confirmLabel: 'Delete task', cancelLabel: 'Keep it', tone: 'danger' })
      if (!ok) return
    }
    setBusy(true)
    const result = await api.execute({ command: 'transition', termId, id: task.id, version: task.version,
      data: { state: to, reason: to === 'cancelled' ? 'Deleted' : to === 'done' ? 'Marked done' : 'Status updated', evidence: task.evidence ?? '' } }, crypto.randomUUID())
    setBusy(false)
    if (ref.current) ref.current.open = false
    setLoaded({ state: 'idle' })
    if (!result.ok) toast(result.error.kind === 'stale_version' || result.error.kind === 'conflict' ? 'Someone just changed this task. Please try again.' : result.error.message, { tone: 'error' })
    else toast(to === 'cancelled' ? 'Task deleted.' : to === 'ready_for_review' ? 'Sent for review.' : `Moved to ${stateLabel(to)}.`)
    onChanged()
  }

  const task = loaded.state === 'ready' ? loaded.task : null
  const actions = task?.progressActions ?? []
  const ticked = !task || task.checklist.every(c => c.done)
  const moves = actions.filter(a => a !== 'blocked' && a !== 'cancelled' && (a !== 'done' || ticked))
  const finishInside = actions.includes('done') && !ticked
  const stuck = actions.includes('blocked')
  const canDelete = !!task?.canManage && actions.includes('cancelled')
  const link = 'button button--quiet button--sm'

  return <details ref={ref} className="overflow-menu" onToggle={opened}>
    <summary className="icon-button" aria-label={`More actions for ${title}`} title="More actions"><MoreHorizontal size={18} strokeWidth={1.75} aria-hidden="true" /></summary>
    <div className="overflow-menu__items" role="group" aria-label={`More actions for ${title}`}>
      {loaded.state === 'loading' ? <p className="field-hint">Checking what you can change...</p> : null}
      {loaded.state === 'error' ? <p className="field-hint">Couldn't load this task. Open it instead.</p> : null}
      {loaded.state === 'none' ? <p className="field-hint">You can't change this task.</p> : null}
      {task ? <>
        {moves.map(to => <button key={to} type="button" className={link} disabled={busy} onClick={() => void move(task, to)}>
          {to === 'ready_for_review' ? 'Send for review' : to === 'done' ? 'Mark done' : `Move to ${stateLabel(to)}`}</button>)}
        {finishInside ? <Link className={link} to={'/tasks/' + id}>Tick the checklist to finish</Link> : null}
        {stuck ? <Link className={link} to={'/tasks/' + id}>I'm stuck...</Link> : null}
        {task.canManage && task.canEdit && !task.archivedAt ? <Link className={link} to={'/tasks/' + id + '?assign=1'}>{task.assigneeName ? 'Reassign' : 'Assign someone'}</Link> : null}
        {canDelete ? <button type="button" className={link} disabled={busy} onClick={() => void move(task, 'cancelled')}>Delete task</button> : null}
        {!moves.length && !finishInside && !stuck && !canDelete && !task.canManage ? <p className="field-hint">There's nothing to change here. Open the task to see more.</p> : null}
      </> : null}
    </div>
  </details>
}
