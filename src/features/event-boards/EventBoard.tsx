import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { CalendarClock, ListChecks, MapPin, Package, Pencil, Plus, Users } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { Button, Checklist, HeroCard, Row, RowList, Sheet, StatusPill, confirmSheet, toast } from '../../components/stage'
import { safeStorage } from '../../lib/clientState'
import { daysBetween, dueState, formatDayLabel, formatTime, manilaToday, relativeDue } from '../../lib/format'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { BoardData, BoardId, EventBoardsApi, SessionValues, TedifySession } from './api'
import { boards, type BoardConfig } from './boards'
import './event-boards.css'
import { EmptyBoard, EmptyStage, NotSwitchedOn } from '../../components/illustrations'

type Load = { state: 'loading' } | { state: 'ready'; data: BoardData } | { state: 'missing' } | { state: 'error' }

/** Route "/event/online-contest". */
export function ContestBoardPage({ api }: { api?: EventBoardsApi }) { return <EventBoard id="contest" api={api} /> }
/** Route "/event/tedify". */
export function TedifyBoardPage({ api }: { api?: EventBoardsApi }) { return <EventBoard id="tedify" api={api} /> }

function EventBoard({ id, api }: { id: BoardId; api?: EventBoardsApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const config = boards[id]
  const member = context && !isGuest(context) ? context : null
  return <div className="board">
    <header className="board-head">
      <h1>{config.title}</h1>
      <p>{config.description}</p>
    </header>
    <BoardCountdown config={config} />
    <RowList title="Who runs it" headingLevel={2}>
      {config.committees.map(c => <Row key={c.name} icon={<Users />} title={c.name} meta={c.role} />)}
    </RowList>
    {member && api ? <BoardWork key={member.termId + ':' + id} api={api} termId={member.termId} config={config} />
      : <section className="board-section"><EmptyState illustration={<NotSwitchedOn />} title="Live work isn't connected yet" description="The workspace connection isn't set up yet, and this board needs it to show tasks and deliverables." /></section>}
    <KeyDates config={config} />
    <RunChecklist config={config} />
  </div>
}

function BoardCountdown({ config }: { config: BoardConfig }) {
  const [today, setToday] = useState(manilaToday)
  useEffect(() => {
    const timer = window.setInterval(() => setToday(manilaToday()), 60 * 60 * 1000)
    return () => window.clearInterval(timer)
  }, [])
  const toStart = daysBetween(today, config.start), toEnd = daysBetween(today, config.end)
  const span = config.start === config.end ? formatDayLabel(config.start) : `${formatDayLabel(config.start)} to ${formatDayLabel(config.end)}`
  let title: string
  if (toStart > 0) title = `${toStart} ${toStart === 1 ? 'day' : 'days'} to ${config.title}`
  else if (toEnd >= 0) title = config.start === config.end ? `${config.title} is today` : `${config.title} is running, day ${1 - toStart} of ${daysBetween(config.start, config.end) + 1}`
  else title = `${config.title} is done. Thank you, everyone.`
  return <div className="board-hero">
    <HeroCard label={<><CalendarClock size={14} aria-hidden="true" /> {span}</>} title={<span className="tnum">{title}</span>} />
  </div>
}

function workState(category: string) {
  return ({ completed: 'done', approved: 'approved', needs_revision: 'changes_requested', rejected: 'rejected', cancelled: 'cancelled', draft: 'draft' } as Record<string, string>)[category] ?? 'in_progress'
}
const closed = (state: string) => ['completed', 'approved', 'cancelled', 'rejected'].includes(state)

function BoardWork({ api, termId, config }: { api: EventBoardsApi; termId: string; config: BoardConfig }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    void api.read(termId, config.id)
      .then(data => { if (active) setLoad(data ? { state: 'ready', data } : { state: 'missing' }) })
      .catch(() => { if (active) setLoad({ state: 'error' }) })
    return () => { active = false }
  }, [api, termId, config.id, revision])
  const refresh = () => setRevision(v => v + 1)
  if (load.state === 'loading') return <section className="board-section"><LoadingState title="Loading this board" rows={3} /></section>
  if (load.state === 'missing') return <section className="board-section"><EmptyState level={3} illustration={<NotSwitchedOn />} title="This board isn't switched on yet" description="Ask WebDev to apply the event boards update. After that, a PM can add tasks and deliverables to this board." /></section>
  if (load.state === 'error') return <section className="board-section"><ErrorState title="Couldn't load this board" description="Check your connection and try again."
    action={<Button variant="secondary" onClick={refresh}>Try again</Button>} /></section>
  const { data } = load
  const open = data.items.filter(i => !closed(i.state))
  const late = open.filter(i => dueState(i) === 'late').length
  return <>
    {data.sessions ? <Sessions api={api} termId={termId} sessions={data.sessions} canManage={data.canManageSessions} onChanged={refresh} /> : null}
    {!data.items.length
      ? <section className="board-section" aria-labelledby={config.id + '-due'}>
        <h2 className="board-h" id={config.id + '-due'}>What's due</h2>
        <EmptyState level={3} illustration={<EmptyBoard />} title="Nothing on this board yet" description="Ask a PM to add items to this board."
          action={<Link className="button button--secondary" to="/deliverables">Open deliverables</Link>} />
      </section>
      : <RowList title="What's due" count={open.length} action={late ? <span className="board-late">{late} late</span> : undefined}>
        {data.items.map(item => {
          const isLate = !closed(item.state) && dueState(item) === 'late'
          const kind = item.kind === 'task' ? 'Task' : 'Deliverable'
          const meta = [kind, item.committee, relativeDue(item)].filter(Boolean).join(' · ')
          return <Row key={item.id} to={(item.kind === 'task' ? '/tasks/' : '/deliverables/') + item.id} icon={item.kind === 'task' ? <ListChecks /> : <Package />}
            title={item.title} meta={<span className={isLate ? 'board-late' : undefined}>{meta}</span>} chevron={false}
            value={isLate ? <StatusPill state="overdue" label="Overdue" /> : <StatusPill state={workState(item.state)} label={item.stateLabel.includes("_") ? undefined : item.stateLabel} />}
            label={`${item.title}. ${meta}. ${isLate ? 'Overdue' : item.stateLabel}`} />
        })}
      </RowList>}
  </>
}

function KeyDates({ config }: { config: BoardConfig }) {
  const today = manilaToday()
  return <RowList title="Key dates">
    {config.dates.map(d => <li key={d.day + d.label} className={d.day < today ? 'board-past' : undefined}>
      <div className="st-row">
        <span className="board-date tnum" aria-hidden="true"><b>{Number(d.day.slice(8))}</b><span>{formatDayLabel(d.day).split(' ')[2]}</span></span>
        <span className="st-row__txt"><span className="st-row__title">{d.label}</span><span className="st-row__meta">{formatDayLabel(d.day)}{d.suggested ? '. Suggested, agree the exact date with the heads.' : ''}{d.day < today ? '. Done' : ''}</span></span>
      </div>
    </li>)}
  </RowList>
}

function RunChecklist({ config }: { config: BoardConfig }) {
  const key = 'tedx.board.' + config.id + '.checklist'
  const [checked, setChecked] = useState<string[]>(() => {
    try { const v: unknown = JSON.parse(safeStorage.get(key) ?? '[]'); return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [] } catch { return [] }
  })
  function toggle(id: string, next: boolean) {
    setChecked(current => {
      const list = next ? [...new Set([...current, id])] : current.filter(x => x !== id)
      safeStorage.set(key, JSON.stringify(list))
      return list
    })
  }
  return <section className="board-section" aria-labelledby={config.id + '-run'}>
    <h2 className="board-h" id={config.id + '-run'}>Run checklist</h2>
    <p className="board-muted">Ticks are saved on this device only. Use them as your own check before the day.</p>
    <div className="board-checklist">
      <Checklist label="Run checklist" onToggle={toggle} items={config.checklist.map(c => ({ id: c.id, label: c.text, sub: c.owner, done: checked.includes(c.id) }))} />
    </div>
  </section>
}

function useRequest() {
  const ref = useRef<{ key: string; id: string } | null>(null)
  return (key: string) => {
    if (ref.current?.key !== key) ref.current = { key, id: crypto.randomUUID() }
    return { id: ref.current.id, clear: () => { ref.current = null } }
  }
}

function Sessions({ api, termId, sessions, canManage, onChanged }: { api: EventBoardsApi; termId: string; sessions: TedifySession[]; canManage: boolean; onChanged: () => void }) {
  const [editing, setEditing] = useState<string | null>(null)
  const current = editing && editing !== 'new' ? sessions.find(s => s.id === editing) : undefined
  const done = (saved: boolean, message?: string) => { setEditing(null); if (saved) { onChanged(); if (message) toast(message) } }
  const add = canManage ? <Button size="sm" icon={<Plus />} onClick={() => setEditing('new')}>Add session</Button> : undefined
  return <>
    {!sessions.length
      ? <section className="board-section" aria-labelledby="tedify-sessions">
        <h2 className="board-h" id="tedify-sessions">Breakout sessions</h2>
        <EmptyState level={3} illustration={<EmptyStage />} title="No breakout sessions yet"
          description={canManage ? 'Add each session with its speaker, room and time. Everyone in the core team can see this list.' : 'ProgAct and Talent Management heads add sessions here with the speaker, room and time.'} action={add} />
      </section>
      : <RowList title="Breakout sessions" count={sessions.length} action={add}>
        {sessions.map(s => <Row key={s.id} onClick={canManage ? () => setEditing(s.id) : undefined}
          icon={<span className="board-time tnum">{s.startsAt ? formatTime(s.startsAt) : 'TBA'}</span>}
          title={s.title}
          meta={<>{s.speakerName ?? 'Speaker TBA'} · <MapPin className="board-pin" aria-hidden="true" />{s.room ?? 'Room TBA'}{s.endsAt ? ` · until ${formatTime(s.endsAt)}` : ''}{s.note ? <span className="board-note">{s.note}</span> : null}</>}
          value={canManage ? <Pencil className="board-edit" aria-hidden="true" /> : undefined} chevron={false}
          label={canManage ? `Edit ${s.title}` : undefined} />)}
      </RowList>}
    <Sheet open={!!editing && (editing === 'new' || !!current)} onClose={() => setEditing(null)} title={current ? 'Edit session' : 'Add a breakout session'} description="Times are Manila time.">
      {editing ? <SessionForm key={editing} api={api} termId={termId} session={current} onDone={done} /> : null}
    </Sheet>
  </>
}

/** datetime-local values are read as Manila time. */
function toInput(value: string | null) {
  if (!value) return ''
  const shifted = new Date(Date.parse(value) + 8 * 3600_000).toISOString()
  return shifted.slice(0, 16)
}
function fromInput(value: string) { return value ? value + ':00+08:00' : null }

function SessionForm({ api, termId, session, onDone }: { api: EventBoardsApi; termId: string; session?: TedifySession; onDone: (saved: boolean, message?: string) => void }) {
  const id = useId()
  const [title, setTitle] = useState(session?.title ?? '')
  const [speaker, setSpeaker] = useState(session?.speakerName ?? '')
  const [room, setRoom] = useState(session?.room ?? '')
  const [starts, setStarts] = useState(toInput(session?.startsAt ?? null) || '2027-03-20T13:00')
  const [ends, setEnds] = useState(toInput(session?.endsAt ?? null))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRequest()
  async function run(values: SessionValues, message: string): Promise<boolean> {
    const r = request(JSON.stringify([session?.id, session?.version, values]))
    setBusy(true); setError('')
    const result = await api.saveSession(termId, session ?? null, values, r.id)
    setBusy(false)
    if (result.ok) { r.clear(); onDone(true, message); return true }
    setError(result.error.kind === 'stale_version' ? 'Someone else just changed this session. Close this and open it again to see the latest.'
      : result.error.kind === 'permission_denied' ? 'Only ProgAct and Talent Management heads can change sessions.'
      : result.error.kind === 'validation_failed' ? 'Check the times, because the end must be after the start.' : 'Couldn\'t save. Try again.')
    throw new Error('not saved')
  }
  function values(archived = false): SessionValues {
    return { title: title.trim(), speakerName: speaker.trim() || null, room: room.trim() || null, startsAt: fromInput(starts), endsAt: fromInput(ends), note: session?.note ?? null, ...(archived ? { archived: true } : {}) }
  }
  function submit(event: FormEvent) {
    event.preventDefault()
    if (!title.trim()) { setError('Give the session a name.'); document.getElementById(id + '-title')?.focus(); return }
    if (ends && (!starts || ends <= starts)) { setError('The end time must be after the start time.'); document.getElementById(id + '-ends')?.focus(); return }
    void run(values(), session ? 'Session saved' : 'Session added').catch(() => undefined)
  }
  async function remove() {
    if (!session) return
    if (!await confirmSheet({ title: `Remove "${session.title}"?`, body: 'It comes off the session list for everyone.', confirmLabel: 'Remove session', cancelLabel: 'Keep it', tone: 'danger' })) return
    await run(values(true), 'Session removed').catch(() => undefined)
  }
  return <form className="board-form" onSubmit={submit} noValidate>
    <div className="form-field"><label htmlFor={id + '-title'}>Session</label><input placeholder="Example: Opening remarks" id={id + '-title'} required maxLength={160} value={title} aria-invalid={error && !title.trim() ? true : undefined} onChange={e => setTitle(e.target.value)} /></div>
    <div className="form-field"><label htmlFor={id + '-speaker'}>Speaker</label><input placeholder="Example: Juan dela Cruz" id={id + '-speaker'} maxLength={200} value={speaker} onChange={e => setSpeaker(e.target.value)} /></div>
    <div className="form-field"><label htmlFor={id + '-room'}>Room</label><input placeholder="Example: Leong Hall Auditorium" id={id + '-room'} maxLength={120} value={room} onChange={e => setRoom(e.target.value)} /></div>
    <div className="board-form__pair">
      <div className="form-field"><label htmlFor={id + '-starts'}>Starts</label><input id={id + '-starts'} type="datetime-local" value={starts} onChange={e => setStarts(e.target.value)} /></div>
      <div className="form-field"><label htmlFor={id + '-ends'}>Ends</label><input id={id + '-ends'} type="datetime-local" value={ends} onChange={e => setEnds(e.target.value)} /></div>
    </div>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="board-form__acts">
      <Button type="submit" block pending={busy} pendingLabel="Saving…">{session ? 'Save session' : 'Add session'}</Button>
      {session ? <Button type="button" block variant="danger" disabled={busy} onClick={() => void remove()}>Remove session</Button> : null}
      <Button type="button" block variant="quiet" disabled={busy} onClick={() => onDone(false)}>Cancel</Button>
    </div>
  </form>
}
