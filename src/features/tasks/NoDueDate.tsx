import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Button, toast } from '../../components/stage'
import { manilaToday } from '../../lib/format'
import { updateData } from './taskData'
import type { TaskSummary, TasksApi } from './api'
import './noDueDate.css'

export type UndatedTask = Pick<TaskSummary, 'id' | 'title' | 'assigneeName' | 'reference' | 'dueOn' | 'dueAt' | 'state'>
const openStates = ['todo', 'in_progress', 'blocked', 'ready_for_review']
const pageSize = 20, maxPages = 5
const shownFirst = 5

export const undated = (t: UndatedTask) => !t.dueOn && !t.dueAt && openStates.includes(t.state)

/**
 * Every open committee task without a due date. The server sorts those last, so this reads the first page
 * for the total and then walks back from the end until a page has a dated task (bounded by maxPages).
 */
export async function readUndated(list: NonNullable<TasksApi['list']>, termId: string): Promise<TaskSummary[]> {
  const read = (page: number) => list(termId, page, 'unit', { states: openStates })
  const first = await read(1)
  const last = Math.ceil(first.total / pageSize)
  const found = new Map<string, TaskSummary>()
  const add = (items: TaskSummary[]) => items.filter(undated).forEach(t => found.set(t.id, t))
  for (let page = last, n = 0; page > 1 && n < maxPages; page--, n++) {
    const { items } = await read(page)
    add(items)
    if (items.some(t => !undated(t))) return [...found.values()]
  }
  add(first.items)
  return [...found.values()]
}

/**
 * Heads: tasks nobody gets reminded about, with a date field on each. Pick as many dates as you like, then
 * save them together. Renders nothing when every task has a date.
 */
export function NoDueDate({ tasks, api, termId, level = 2, onSaved }: { tasks: UndatedTask[]; api: TasksApi; termId: string; level?: 2 | 3; onSaved: () => void }) {
  const [picked, setPicked] = useState<Record<string, string>>({})
  const [errors, setErrors] = useState<Record<string, string>>({})
  const [saved, setSaved] = useState<ReadonlySet<string>>(new Set())
  const [all, setAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const section = useRef<HTMLElement>(null)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const rows = tasks.filter(t => undated(t) && !saved.has(t.id))
  const { detail, execute } = api
  if (!rows.length || !detail || !execute) return null
  const Heading = level === 3 ? 'h3' : 'h2'
  const today = manilaToday()
  const ready = rows.filter(t => picked[t.id])
  const shown = all ? rows : rows.filter((t, i) => i < shownFirst || picked[t.id])

  async function saveOne(id: string, date: string): Promise<string | null> {
    if (date < today) return 'Pick today or a later date.'
    try {
      const item = await detail!(id)
      if (!item) return 'This task can\'t be opened anymore. Refresh the page.'
      // Someone else set a date while this list was open: keep theirs.
      if (item.dueOn || item.dueAt) return null
      const result = await execute!({ command: 'update', termId, id, version: item.version, data: { ...updateData(item), dueOn: date, dueAt: null, reason: 'Due date set' } }, crypto.randomUUID())
      return result.ok ? null : result.error.message
    } catch { return 'This date didn\'t save. Check your connection, then try again.' }
  }

  async function save() {
    setBusy(true)
    const failed: Record<string, string> = {}, done: string[] = []
    // One at a time, so a long list doesn't crowd out everyone else's requests.
    for (const t of ready) {
      const error = await saveOne(t.id, picked[t.id])
      if (error) failed[t.id] = error; else done.push(t.id)
    }
    if (!live.current) return done.length > 0 && !Object.keys(failed).length
    setBusy(false); setErrors(failed)
    setSaved(old => new Set([...old, ...done]))
    setPicked(old => Object.fromEntries(Object.entries(old).filter(([id]) => !done.includes(id))))
    const bad = Object.keys(failed)
    if (done.length) { toast(done.length === 1 ? 'Due date saved' : `${done.length} due dates saved`); onSaved() }
    if (bad.length) window.setTimeout(() => section.current?.querySelector<HTMLInputElement>(`[id="nodue-${bad[0]}"]`)?.focus(), 0)
    return !bad.length
  }

  const headingId = 'no-due-date-' + level
  return <section ref={section} className="nodue" aria-labelledby={headingId}>
    <div className="nodue__head"><Heading id={headingId}>No due date</Heading><span className="nodue__n tnum">{rows.length}</span></div>
    <p className="nodue__why">Nobody gets a reminder about {rows.length === 1 ? 'this task' : 'these tasks'} until {rows.length === 1 ? 'it has' : 'they have'} a date. Pick the dates here, then save them together.</p>
    <ul className="nodue__list">{shown.map(t => <li key={t.id} className="nodue__row">
      <div className="nodue__task"><Link to={'/tasks/' + t.id}>{t.title}</Link><span>{[t.assigneeName ?? 'No one yet', t.reference?.value].filter(Boolean).join(' · ')}</span></div>
      <input id={'nodue-' + t.id} type="date" min={today} value={picked[t.id] ?? ''} disabled={busy} aria-label={`Due date for ${t.title}`}
        aria-invalid={errors[t.id] ? true : undefined} aria-describedby={errors[t.id] ? 'nodue-error-' + t.id : undefined}
        onChange={e => { const value = e.target.value; setPicked(old => ({ ...old, [t.id]: value })); setErrors(old => Object.fromEntries(Object.entries(old).filter(([id]) => id !== t.id))) }} />
      {errors[t.id] ? <p id={'nodue-error-' + t.id} className="nodue__error" role="alert">{errors[t.id]}</p> : null}
    </li>)}</ul>
    {ready.length || rows.length > shownFirst ? <div className="nodue__foot">
      {rows.length > shownFirst ? <Button variant="quiet" size="sm" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Show fewer' : `Show all ${rows.length}`}</Button> : null}
      {ready.length ? <Button size="sm" variant="secondary" pendingLabel="Saving…" onClick={() => save()}>{ready.length === 1 ? 'Save date' : `Save ${ready.length} dates`}</Button> : null}
    </div> : null}
  </section>
}
