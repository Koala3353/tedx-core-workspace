import { useEffect, useId, useRef, useState } from 'react'
import { ListChecks, Plus } from 'lucide-react'
import { Button, ProgressBar, Row, Sheet, SheetActions, StatusPill, TextField, toast } from '../../components/stage'
import { PersonPicker, personOptions } from '../../components/list'
import { usePeopleOptions } from '../people/peopleOptions'
import { labelPeople } from '../people/peopleOptions'
import { formatDue } from '../shared/dates'
import type { TaskOptions, TasksApi } from '../tasks/api'
import type { DeliverableDetail, DeliverableTask, DeliverableTasks as Loaded } from './api'

const closed = (t: DeliverableTask) => t.state === 'done' || t.state === 'cancelled'
const SHOWN = 6

/** The tasks inside a deliverable, with how many are done and a quick way to add one. */
export function DeliverableTasks({ item, tasks, failed, onRetry, me, api, termId, canAdd, onAdded }: {
  item: DeliverableDetail; tasks: Loaded | null | undefined; failed: boolean; onRetry: () => void; me: string | null
  api?: TasksApi; termId?: string; canAdd: boolean; onAdded: () => void
}) {
  const headingId = useId()
  const [adding, setAdding] = useState(false)
  const [all, setAll] = useState(false)
  if (tasks === null && !failed) return null
  const items = tasks?.items ?? []
  const open = items.filter(t => !closed(t)), finished = items.filter(closed)
  const list = all ? [...open, ...finished] : open.slice(0, SHOWN)
  const more = items.length - list.length
  const add = canAdd && api?.execute && api.options && termId
  return <section className="td-block dv-tasks" aria-labelledby={headingId}>
    <div className="td-block__head"><h2 id={headingId}><ListChecks aria-hidden="true" />Tasks</h2>
      {tasks?.total ? <span className="dv-tasks__n">{tasks.done} of {tasks.total} done</span> : null}
      {add ? <Button variant="secondary" size="sm" icon={<Plus size={16} aria-hidden="true" />} onClick={() => setAdding(true)}>Add a task</Button> : null}
    </div>
    {tasks?.total ? <ProgressBar value={tasks.done} max={tasks.total} label="Tasks done" /> : null}
    {failed ? <div className="dv-tasks__say"><p className="muted">The tasks didn't load. Check your connection, then try again.</p><Button variant="secondary" size="sm" onClick={onRetry}>Try again</Button></div>
      : tasks === undefined ? <p className="muted dv-tasks__say" role="status">Loading the tasks</p>
      : !tasks?.total ? <p className="muted dv-tasks__say">{add ? 'No tasks yet. If several people are working on this, add a task for each of them.' : 'No tasks have been added yet.'}</p>
      : list.length ? <ul className="dv-tasks__list">{list.map(t => <Row key={t.id} to={'/tasks/' + t.id} title={t.title} label={`Open ${t.title}`}
        meta={<>{t.assigneeId ? t.assigneeId === me ? 'You' : t.assigneeName : 'Nobody yet'}{!closed(t) && (t.dueAt ?? t.dueOn) ? <> · <span className={t.overdue ? 'tl-row-due--late' : undefined}>{formatDue(t.dueAt ?? t.dueOn)}</span></> : null}
          {t.state === 'cancelled' ? ' · A head can skip it under All the checks' : null}</>}
        value={<StatusPill state={t.state} />} />)}</ul>
      : items.length ? <p className="muted dv-tasks__say">Every task you can see is finished.</p> : null}
    {more > 0 || all && items.length > SHOWN || all && finished.length ? <button type="button" className="td-link dv-tasks__more" aria-expanded={all} onClick={() => setAll(v => !v)}>{all ? 'Show less' : open.length > SHOWN ? `Show all ${items.length}` : `Show ${more} finished`}</button> : null}
    {tasks?.hidden ? <p className="muted dv-tasks__say">{tasks.hidden === 1 ? 'There is 1 more task that only the people on it can open.' : `There are ${tasks.hidden} more tasks that only the people on them can open.`}</p> : null}
    {add ? <AddTask open={adding} item={item} api={api} termId={termId} onClose={() => setAdding(false)} onAdded={() => { onAdded() }} /> : null}
  </section>
}

function AddTask({ open, item, api, termId, onClose, onAdded }: { open: boolean; item: DeliverableDetail; api: TasksApi; termId: string; onClose: () => void; onAdded: () => void }) {
  const id = useId()
  const [options, setOptions] = useState<TaskOptions | null | undefined>()
  const [title, setTitle] = useState(''), [who, setWho] = useState(''), [due, setDue] = useState(''), [error, setError] = useState(''), [problem, setProblem] = useState('')
  const people = usePeopleOptions(termId).people
  const pending = useRef<{ data: string; key: string } | null>(null)
  const field = useRef<HTMLInputElement>(null)
  useEffect(() => {
    if (!open || options) return
    let live = true
    void api.options?.(termId).then(o => { if (live) { setOptions(o); setWho(w => w || (o?.actorId ?? '')) } }).catch(() => { if (live) setProblem('The form didn\'t load. Close it, then try again.') })
    return () => { live = false }
  }, [open, options, api, termId])
  const unit = item.leadUnit?.id ?? null
  const manages = !!options?.units.some(u => u.id === unit && u.canManage)
  const latest = item.dueOn ?? undefined

  async function save(another: boolean) {
    if (!options || !api.execute) return false
    if (!title.trim()) { setError('Say what needs doing.'); field.current?.focus(); return false }
    const data = { title: title.trim(), summary: '', body: '', parentId: item.id, dueOn: due || null, dueAt: null, classification: 'restricted', taskType: 'ordinary', checklist: [], leadUnitId: unit,
      assigneeId: manages ? who || options.actorId : options.actorId, assignedUnitId: unit, collaborators: [], reason: 'Created' }
    const signature = JSON.stringify(data)
    const request = pending.current?.data === signature ? pending.current : { data: signature, key: crypto.randomUUID() }
    pending.current = request
    const result = await api.execute({ command: 'create', termId, data }, request.key)
    if (!result.ok) { if (!result.error.retryable) pending.current = null; setProblem(result.error.message); return false }
    pending.current = null; setProblem(''); setTitle('')
    onAdded()
    if (another) { toast('Task added. You can add the next one now.'); window.setTimeout(() => field.current?.focus(), 60); return true }
    toast('Task added.'); setDue(''); onClose()
    return true
  }
  return <Sheet open={open} onClose={onClose} title="Add a task" description={`It goes under ${item.title}.`} initialFocus={field}
    footer={<SheetActions><Button block disabled={!options} pendingLabel="Adding…" onClick={() => save(false)}>Add the task</Button><Button block variant="secondary" disabled={!options} pendingLabel="Adding…" onClick={() => save(true)}>Add it and start another</Button></SheetActions>}>
    <div className="dv-sheet">
      <TextField placeholder="Example: Measure the stage" ref={field} id={id + '-title'} label="What needs doing?" required maxLength={240} value={title} error={error || undefined} onChange={e => { setTitle(e.target.value); setError('') }} />
      {options && manages ? <div className="form-field"><label htmlFor={id + '-who'}>Who's doing it?</label>
        <PersonPicker id={id + '-who'} defaultValue={who || options.actorId} onChange={setWho} options={personOptions(labelPeople(options.members, people, 'memberId'), { selfId: options.actorId, firstGroup: item.leadUnit?.name })} /></div>
        : options ? <p className="field-hint">This task is for you, because only a head of the lead committee or a PM can give it to someone else.</p> : null}
      <TextField id={id + '-due'} type="date" label="Aim to finish by" max={latest} hint={latest ? `The deliverable itself is ${formatDue(latest).replace(/^Due/, 'due')}.` : undefined} value={due} onChange={e => setDue(e.target.value)} />
      {problem ? <p className="field-error" role="alert">{problem}</p> : null}
    </div>
  </Sheet>
}
