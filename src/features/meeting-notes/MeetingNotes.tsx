import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { Check } from 'lucide-react'
import { Button, InlineError, SelectField, SectionLoader, StageEmptyState, announce, stateLabel, toast } from '../../components/stage'
import { PersonPicker, personOptions, type PickerPerson } from '../../components/list'
import type { CalendarApi, CalendarEvent } from '../calendar/api'
import { labelPeople, usePeopleOptions } from '../people/peopleOptions'
import { usePageRead } from '../today/reads'
import type { TasksApi } from '../tasks/api'
import { eventWhen, formatDay } from '../free-time/words'
import type { MeetingNotes as Notes, NotesApi } from './api'
import { relabel, suggest, type Line, type Suggestion } from './lines'
import './meeting-notes.css'

const id = () => crypto.randomUUID().slice(0, 12)
const text = (lines: Line[]) => lines.map(l => l.text).join('\n')
type Edit = Partial<Pick<Suggestion, 'title' | 'dueOn' | 'personId'>>

/** Notes for one meeting (/calendar/notes/:eventId). Lines that say who does what become tasks. */
export function MeetingNotesPage({ api, calendar, tasks, termId }: { api: NotesApi; calendar: CalendarApi; tasks: TasksApi; termId: string }) {
  const eventId = useParams().eventId ?? ''
  const [event, setEvent] = useState<CalendarEvent | null>(null), [notes, setNotes] = useState<Notes | null | undefined>(undefined), [failed, setFailed] = useState(''), [round, setRound] = useState(0)
  const [lines, setLines] = useState<Line[]>([]), [status, setStatus] = useState<'idle' | 'typing' | 'saving' | 'saved' | 'error'>('idle'), [problem, setProblem] = useState<{ text: string; stale?: boolean } | null>(null)
  const [edits, setEdits] = useState<Record<string, Edit>>({}), [skipped, setSkipped] = useState<ReadonlySet<string>>(new Set()), [unit, setUnit] = useState<string | null>(null), [busyLine, setBusyLine] = useState('')
  const options = usePageRead(tasks.options ? { name: 'tasks.options', args: [termId], load: () => tasks.options!(termId) } : null).value
  const own = usePageRead(tasks.myUnits ? { name: 'tasks.myUnits', args: [termId], load: () => tasks.myUnits!(termId) } : null).value
  const people = usePeopleOptions(termId).people
  const latest = useRef({ lines, version: 0, saved: '' }), saving = useRef<Promise<Notes | null> | null>(null), keys = useRef(new Map<string, string>())
  useEffect(() => { latest.current.lines = lines }, [lines])

  useEffect(() => {
    let live = true
    void Promise.all([api.read(termId, eventId), calendar.one(termId, 'local:' + eventId).catch(() => null)]).then(([r, e]) => {
      if (!live) return
      if (!r.ok) { setFailed(r.message); return }
      setFailed(''); setEvent(e); setNotes(r.value)
      if (r.value) { setLines(r.value.lines); latest.current = { lines: r.value.lines, version: r.value.version, saved: text(r.value.lines) } }
      setStatus('idle'); setProblem(null)
    })
    return () => { live = false }
  }, [api, calendar, termId, eventId, round])

  /** Saves what is typed now. One save at a time; a newer edit is saved right after. */
  const save = useCallback(async (): Promise<Notes | null> => {
    while (saving.current) await saving.current
    const now = latest.current
    if (text(now.lines) === now.saved) { setStatus(s => s === 'typing' ? 'saved' : s); return null }
    if (now.lines.some(l => l.text.length > 1000)) { setStatus('error'); setProblem({ text: 'One line is too long to save. Split it into shorter lines.' }); return null }
    if (now.lines.length > 300) { setStatus('error'); setProblem({ text: 'These notes have more than 300 lines. Shorten them before you save.' }); return null }
    const sent = now.lines, run = (async () => {
      setStatus('saving')
      const r = await api.save(termId, eventId, sent.filter((l, i) => l.text.trim() || i < sent.length - 1).map(l => ({ id: l.id, text: l.text })), now.version, crypto.randomUUID())
      if (!r.ok) { setStatus('error'); setProblem({ text: r.message, stale: r.stale }); return null }
      latest.current.version = r.value.version; latest.current.saved = text(sent)
      setNotes(r.value); setProblem(null); setStatus(text(latest.current.lines) === text(sent) ? 'saved' : 'typing')
      return r.value
    })()
    saving.current = run
    try { return await run } finally { saving.current = null }
  }, [api, termId, eventId])
  useEffect(() => {
    if (status !== 'typing') return
    const timer = window.setTimeout(() => void save(), 1200)
    return () => window.clearTimeout(timer)
  }, [status, lines, save])

  const manages = useMemo(() => options?.units.filter(u => u.canManage) ?? [], [options])
  const pool = useMemo(() => options ? labelPeople(options.members, people, 'memberId') as PickerPerson[] : [], [options, people])
  const picks = useMemo(() => personOptions(pool, { selfId: options?.actorId }), [pool, options])
  const units = manages.length ? manages : options?.units ?? []
  const forUnit = unit ?? units.find(u => u.id === event?.unitId)?.id ?? units.find(u => own?.some(o => o.id === u.id))?.id ?? units[0]?.id ?? ''
  const done = useMemo(() => new Map(notes?.tasks.map(t => [t.lineId, t]) ?? []), [notes])
  const found = useMemo(() => options ? lines.flatMap(l => { if (done.has(l.id) || skipped.has(l.id)) return []; const s = suggest(l, options.members); return s ? [{ ...s, ...edits[l.id] }] : [] }) : [], [lines, done, skipped, edits, options])
  // Members can only give tasks to themselves; the server checks this too.
  const mayAssign = manages.length > 0, ready = found.filter(s => mayAssign ? s.personId : !s.personId || s.personId === options?.actorId)

  async function make(s: Suggestion): Promise<boolean> {
    setBusyLine(s.lineId)
    await save()
    if (text(latest.current.lines) !== latest.current.saved) { setBusyLine(''); return false }
    const body = JSON.stringify([s, forUnit]), key = keys.current.get(body) ?? crypto.randomUUID()
    keys.current.set(body, key)
    const r = await api.makeTask(termId, eventId, s.lineId, { title: s.title, dueOn: s.dueOn, assigneeId: mayAssign ? s.personId! : options!.actorId, unitId: forUnit }, key)
    setBusyLine('')
    if (!r.ok) { setProblem({ text: r.message, stale: r.stale }); return false }
    setNotes(r.value); announce(`Task created: ${s.title}`)
    return true
  }
  async function makeAll() {
    let made = 0
    for (const s of ready) { if (!await make(s)) break; made++ }
    if (made) toast(`${made} ${made === 1 ? 'task was' : 'tasks were'} created`)
    return made === ready.length
  }

  if (failed) return <div className="mn"><h1>Meeting notes</h1><InlineError title="These notes didn't load" description={failed} onRetry={() => setRound(n => n + 1)} /></div>
  if (notes === undefined) return <div className="mn"><h1>Meeting notes</h1><SectionLoader rows={4} label="Loading notes" /></div>
  if (notes === null) return <div className="mn"><h1>Meeting notes</h1><StageEmptyState title="You can't open these notes" description="This meeting belongs to another committee. Ask its head if you need the notes." /></div>
  const empty = !lines.some(l => l.text.trim())
  const created = notes.tasks, note = status === 'saving' ? 'Saving' : status === 'typing' ? 'Not saved yet' : status === 'saved' ? 'Saved' : notes.updatedBy && notes.updatedAt ? `Last changed by ${notes.updatedBy} on ${formatDay(notes.updatedAt)}` : ''

  return <div className="mn">
    <header className="mn-head"><h1>{event?.title ?? 'Meeting notes'}</h1>{event ? <p>{eventWhen(event)}{event.location ? `, ${event.location}` : ''}</p> : null}</header>
    <div className="mn-body">
      <section className="mn-write" aria-labelledby="mn-notes"><div className="mn-bar"><h2 id="mn-notes">Notes</h2><p role="status">{note}</p></div>
        {notes.canWrite ? <textarea aria-label="Meeting notes" data-unsaved-changes={status === 'typing' || status === 'error' || undefined} value={text(lines)} rows={Math.max(12, lines.length + 2)} maxLength={20000}
          placeholder={'Write one thing on each line, for example:\n\nWe agreed on Faber Hall for the run-through\nBea to book the sound check by Friday\nKen to print the badges by 5 Jan'}
          onChange={e => { setLines(relabel(latest.current.lines, e.target.value, id)); setStatus('typing') }} onBlur={() => { if (status === 'typing') void save() }} />
          : empty ? <p className="mn-muted">Nobody has written notes for this meeting yet.</p> : <div className="mn-read">{lines.map(l => <p key={l.id}>{l.text || '\u00a0'}</p>)}</div>}
        {problem ? <p className="field-error" role="alert">{problem.text}{problem.stale ? <> <button type="button" className="mn-link" onClick={() => { void navigator.clipboard?.writeText(text(lines)).catch(() => undefined); setRound(n => n + 1); toast('We copied your version. You can paste back whatever is missing.', { tone: 'info' }) }}>Copy mine and reload</button></>
          : status === 'error' ? <> <button type="button" className="mn-link" onClick={() => void save()}>Save again</button></> : null}</p> : null}</section>
      <section className="mn-tasks" aria-labelledby="mn-tasks"><div className="mn-bar"><h2 id="mn-tasks">Tasks from this meeting</h2></div>
        {notes.canWrite && found.length ? <>
          {units.length > 1 ? <SelectField id="mn-unit" label="Committee for these tasks" value={forUnit} onChange={e => setUnit(e.target.value)}>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</SelectField> : null}
          <ul className="mn-found">{found.map(s => {
            const set = (next: Edit) => setEdits(e => ({ ...e, [s.lineId]: { ...e[s.lineId], ...next } }))
            const other = !mayAssign && s.personId && s.personId !== options?.actorId
            return <li key={s.lineId}><input placeholder="Example: Book the sound check" className="mn-title" aria-label="Task name" value={s.title} maxLength={200} onChange={e => set({ title: e.target.value })} />
              {other ? <p className="mn-muted">This one is for {options?.members.find(m => m.id === s.personId)?.name}, so ask your head to create it.</p> : <div className="mn-set">
                {mayAssign ? <PersonPicker showMeta={false} aria-label={`Who does ${s.title}`} value={s.personId ?? ''} options={picks} onChange={v => set({ personId: v || null })} /> : <p className="mn-muted">For you</p>}
                <input type="date" aria-label={`Due date for ${s.title}`} value={s.dueOn ?? ''} onChange={e => set({ dueOn: e.target.value || null })} /></div>}
              <div className="mn-do">{other ? null : <Button size="sm" variant="secondary" pending={busyLine === s.lineId} pendingLabel="Creating…" disabled={mayAssign && !s.personId || !s.title.trim()} onClick={async () => { if (!busyLine) await make(s) }}>Create task</Button>}
                <Button size="sm" variant="quiet" onClick={() => setSkipped(k => new Set([...k, s.lineId]))}>Not a task</Button></div></li>
          })}</ul>
          {ready.length > 1 ? <Button onClick={makeAll} pendingLabel="Creating…" successLabel="Created">{`Create all ${ready.length}`}</Button> : null}</> : null}
        {created.length ? <ul className="mn-made">{created.map(t => <li key={t.id}><Link to={`/tasks/${t.id}`}><Check size={18} strokeWidth={2} aria-hidden="true" /><span><strong>{t.title}</strong><span>{[t.assignee ?? 'No one yet', t.dueOn ? `due ${formatDay(t.dueOn)}` : null, stateLabel(t.state)].filter(Boolean).join(', ')}</span></span></Link></li>)}</ul> : null}
        {!created.length && !found.length ? <p className="mn-muted">{notes.canWrite ? 'Start a line with who and what, such as "Bea to book the sound check by Friday". You can then turn it into a task.' : 'No tasks came out of this meeting yet.'}</p> : null}</section>
    </div>
  </div>
}
