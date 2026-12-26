import type { TasksApi } from '../tasks/api'
import { TaskQuickMenu } from '../tasks/TaskQuickMenu'
import { useId, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRightLeft, CalendarDays, CircleDashed, CircleDot, Clock, Eye, Flag, Megaphone, MessageSquareText, Package, Radio } from 'lucide-react'
import type { TodayItem } from './model'
import { useListEnter } from '../../components/useListEnter'
import { Button, StatusPill } from '../../components/stage'

export type AcknowledgeHandler = (item: TodayItem) => Promise<string | null>

const icons: Record<string, typeof Package> = {
  deliverable: Package, handoff: ArrowRightLeft, review: Eye, request: MessageSquareText, announcement: Megaphone, event: CalendarDays,
}

/*
 * Tasks lead with a round status mark, never a square: the row opens the task, where it is finished
 * (the checklist and the server decide when it can close). Ring: not started. Dot: started.
 * Flag: stuck. Clock: sent for review. Everything else gets a quiet icon tile.
 */
const taskMarks: Record<string, typeof Package> = { todo: CircleDashed, in_progress: CircleDot, blocked: Flag, ready_for_review: Clock }

function Lead({ item }: { item: TodayItem }) {
  if (item.kind === 'task' && !item.review) {
    const Mark = taskMarks[item.state ?? ''] ?? CircleDashed
    return <span className="today-mark" data-state={item.state} aria-hidden="true"><Mark size={18} strokeWidth={2} /></span>
  }
  const Icon = item.review ? Eye : item.live ? Radio : icons[item.kind] ?? CalendarDays
  return <span className={`today-tile${item.live ? ' today-tile--live' : ''}`} aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
}

/** The task's state as a pill when it needs noticing: stuck, or waiting for someone's OK. */
function taskPill(item: TodayItem) {
  if (item.kind !== 'task' || item.review) return null
  if (item.state === 'blocked') return <StatusPill state="blocked" />
  if (item.state === 'ready_for_review') return <StatusPill state="ready_for_review" label="Waiting for OK" />
  return null
}

/** "Wed", "Today", "2 days late": short enough for the trailing slot. */
function dueShort(item: TodayItem): string {
  if (item.kind === 'event' || item.kind === 'announcement' || !item.when) return ''
  return item.when.replace(/^Due /, '').replace(/^today/, 'Today').replace(/^tomorrow/, 'Tomorrow')
}

/**
 * One Today row in the Stage look: the whole row opens the item (one tab stop), with what, where
 * and when. Announcements that need confirming keep an in-place "I've read this" button.
 */
export type QuickTasks = { api: TasksApi; termId: string; onChanged: () => void }
export function TodayRow({ item, onAcknowledge, illustrative = false, tour, quick }: { quick?: QuickTasks; item: TodayItem; onAcknowledge?: AcknowledgeHandler; illustrative?: boolean; tour?: string }) {
  const errorId = useId()
  const inPlace = item.verb === 'Acknowledge' && !!onAcknowledge && !illustrative
  const due = dueShort(item)
  const soon = /^(Today|Tomorrow)/.test(due)
  const meta = [item.chip, item.kind === 'event' || item.kind === 'announcement' || !due ? item.when : '', item.who].filter(Boolean).join(' · ')

  async function acknowledge(): Promise<boolean> {
    if (!onAcknowledge) return false
    const failure = await onAcknowledge(item)
    if (failure) throw new Error(failure)
    return true
  }

  const pill = taskPill(item)
  return <li className="today-row" data-kind={item.kind} data-late={item.late || undefined} data-stuck={item.kind === 'task' && !item.review && item.state === 'blocked' ? '' : undefined}>
    <Link className="today-row__link press press--row" to={illustrative ? '#' : item.href} aria-disabled={illustrative || undefined} tabIndex={illustrative ? -1 : undefined}
      onClick={illustrative ? event => event.preventDefault() : undefined} aria-describedby={inPlace ? errorId : undefined}>
      <Lead item={item} />
      <span className="today-row__txt">
        <span className="today-row__title">{item.title}</span>
        {meta || pill ? <span className="today-row__meta">{pill}{pill && meta ? ' ' : null}{meta}</span> : null}
      </span>
      {due && !inPlace ? <span className={`today-due${item.late ? ' today-due--late' : soon ? ' today-due--soon' : ''}`} data-tour={tour}>{due}</span> : null}
      {!inPlace ? <span className="visually-hidden">, {item.verb === 'Review' ? 'check and accept' : 'open'}</span> : null}
    </Link>
    {inPlace ? <span className="today-row__act" data-tour={tour}>
      <Button size="sm" variant="secondary" pendingLabel="Saving…" successLabel="Read" onClick={acknowledge} aria-describedby={errorId}>I&rsquo;ve read this</Button>
      <span className="visually-hidden" id={errorId}>{item.title}</span>
    </span> : null}
    {quick && !illustrative && item.kind === 'task' && !item.review ? <TaskQuickMenu id={item.href.split('/').pop()!} title={item.title} api={quick.api} termId={quick.termId} onChanged={quick.onChanged} /> : null}
  </li>
}

/** A titled group of rows with a count; renders nothing when empty unless it has children. */
export function TodaySection({ title, items, onAcknowledge, illustrative, tourFirstVerb, children, collapsible = false, action, quick }: { quick?: QuickTasks;
  title: string; items: TodayItem[]; onAcknowledge?: AcknowledgeHandler; illustrative?: boolean; tourFirstVerb?: boolean; children?: ReactNode; collapsible?: boolean; action?: ReactNode
}) {
  const headingId = useId()
  // Today is opened many times a day: each section staggers in once per session, never on refresh.
  const enter = useListEnter(items.length > 0 && !collapsible && !illustrative, 'today:' + title)
  if (!items.length && !children) return null
  const list = items.length ? <ul className={`today-list ${enter}`.trim()}>{items.map((item, index) => <TodayRow key={item.key} item={item} onAcknowledge={onAcknowledge} illustrative={illustrative} quick={quick} tour={tourFirstVerb && index === 0 ? 'today-verb' : undefined} />)}</ul> : null
  if (collapsible) return <details className="today-section today-section--folded">
    <summary className="disclosure-plain"><h2 className="today-section__title">{title}</h2><span className="today-count">{items.length}</span></summary>
    {list}{children}
  </details>
  return <section className="today-section" aria-labelledby={headingId}>
    <div className="today-section__head"><h2 className="today-section__title" id={headingId}>{title}</h2><span className="today-count">{items.length}</span>{action ? <span className="today-section__act">{action}</span> : null}</div>
    {list}{children}
  </section>
}
