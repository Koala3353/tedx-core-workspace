import { useEffect, useState } from 'react'
import { CalendarClock } from 'lucide-react'
import { Button, Sheet, SheetActions, TextAreaField, toast } from '../../components/stage'
import { manilaToday } from '../../lib/format'
import { formatDue } from '../shared/dates'
import type { TaskItem } from './api'
import type { MoreTimeApi, MoreTimeRequest } from './moreTime'

const nextDay = (day: string) => new Date(Date.parse(day + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10)

/**
 * Asking for a later due date. The person doing the task asks from here (or from Telegram) and the
 * date stays until the head agrees; the head answers right on the task or under To approve.
 */
export function MoreTime({ item, api, termId, onChanged }: { item: TaskItem; api: MoreTimeApi; termId: string; onChanged: () => void }) {
  const [request, setRequest] = useState<MoreTimeRequest | null>(null)
  const [open, setOpen] = useState(false)
  const [due, setDue] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    api.list(termId, item.id).then(rows => { if (live) setRequest(rows[0] ?? null) }, () => undefined)
    return () => { live = false }
  }, [api, termId, item.id, item.version, tick])

  const current = item.dueOn ?? (item.dueAt ? manilaToday(new Date(item.dueAt)) : null)
  if (!current || item.archivedAt || !['todo', 'in_progress', 'blocked'].includes(item.state)) return null

  async function answer(agree: boolean) {
    const result = await api.decide(request!.id, agree, crypto.randomUUID())
    if (!result.ok) { toast(result.message, { tone: 'error' }); return false }
    toast(agree ? `The new due date is ${formatDue(request!.proposedDue).replace(/^Due /, '')}.` : 'The old date stays, and they have been told.')
    setRequest(null); onChanged()
    return true
  }
  async function ask() {
    if (!due || due <= current!) { setError('Pick a date after the current due date.'); return false }
    const result = await api.ask(item.id, due, note, crypto.randomUUID())
    if (!result.ok) { setError(result.message); return false }
    toast(result.result === 'moved' ? `The new due date is ${formatDue(due).replace(/^Due /, '')}.` : `Sent to your head. The old date stays until they agree.`)
    setOpen(false); setNote(''); setDue('')
    if (result.result === 'moved') onChanged(); else setTick(n => n + 1)
    return true
  }

  if (request) return <section className="td-time" aria-label="Asking for more time">
    <CalendarClock aria-hidden="true" />
    <div>
      <p><b>{request.mine ? 'You asked for more time.' : `${request.requester} needs more time.`}</b> {request.mine
        ? `It moves to ${formatDue(request.proposedDue).replace(/^Due /, '')} once your head agrees.`
        : `They would like to move it from ${formatDue(request.currentDue).replace(/^Due /, '')} to ${formatDue(request.proposedDue).replace(/^Due /, '')}.`}</p>
      {request.note ? <p>{request.note}</p> : null}
      {request.canDecide ? <div className="td-time__acts">
        <Button size="sm" pendingLabel="Saving…" onClick={() => answer(true)}>Agree</Button>
        <Button size="sm" variant="secondary" pendingLabel="Saving…" onClick={() => answer(false)}>Keep the old date</Button>
      </div> : null}
    </div>
  </section>
  // Whoever can edit the date simply changes it, so only the person doing the task needs to ask.
  if (item.canManage || !item.canEdit) return null
  return <>
    <Button variant="quiet" size="sm" className="button td-time__ask" icon={<CalendarClock aria-hidden="true" />} onClick={() => setOpen(true)}>Ask for more time</Button>
    <Sheet open={open} onClose={() => setOpen(false)} title="Ask for more time" description="Your head gets a note. If they agree, the date changes."
      footer={<SheetActions>
        <Button block pendingLabel="Sending…" successLabel="Sent" onClick={() => ask()}>Ask</Button>
        <Button block variant="quiet" onClick={() => setOpen(false)}>Cancel</Button>
      </SheetActions>}>
      <div className="form-field">
        <label htmlFor={`time-${item.id}`}>New due date</label>
        <input id={`time-${item.id}`} type="date" min={nextDay(current > manilaToday(new Date()) ? current : manilaToday(new Date()))} value={due} aria-invalid={error ? true : undefined} aria-describedby={error ? `time-error-${item.id}` : undefined}
          onChange={event => { setDue(event.target.value); setError('') }} />
        {error ? <p id={`time-error-${item.id}`} className="td-time__error" role="alert">{error}</p> : null}
      </div>
      <TextAreaField placeholder="Example: The venue has not replied yet" id={`time-note-${item.id}`} label={<>Why? <span className="muted">Optional</span></>} maxLength={500} rows={3} value={note} onChange={event => setNote(event.target.value)} />
    </Sheet>
  </>
}
