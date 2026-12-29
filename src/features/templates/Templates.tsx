import { useEffect, useMemo, useRef, useState } from 'react'
import { useNavigate } from 'react-router'
import { ArrowDown, ArrowUp, ChevronLeft, Pencil, Plus, X } from 'lucide-react'
import { Button, Checkbox, Disclosure, InlineError, RowList, SelectField, SectionLoader, TextAreaField, TextField, confirmSheet, toast } from '../../components/stage'
import { PersonPicker, personOptions, type PickerPerson } from '../../components/list'
import { manilaToday } from '../../lib/format'
import { labelPeople, usePeopleOptions } from '../people/peopleOptions'
import { usePageRead } from '../today/reads'
import type { TaskOptions, TasksApi } from '../tasks/api'
import { teamHoursRead, type FreeTimeApi } from '../free-time/api'
import { awayOn } from '../free-time/team'
import type { TaskTemplate, TemplateStep, TemplateValues, TemplatesApi } from './api'
import { shape, starters, stepDates } from './starters'
import './templates.css'

type Open = { kind: 'use'; from: TemplateValues; mine: TaskTemplate | null } | { kind: 'edit'; mine: TaskTemplate | null; from?: TemplateValues } | null

/** Committee tasks > Templates: sets of tasks a committee gives out again and again. Heads and PMs only. */
export function TemplatesPage({ api, tasks, freeTime, termId }: { api: TemplatesApi; tasks: TasksApi; freeTime?: FreeTimeApi; termId: string }) {
  const [round, setRound] = useState(0), [items, setItems] = useState<TaskTemplate[] | null>(null), [failed, setFailed] = useState(''), [open, setOpen] = useState<Open>(null)
  const options = usePageRead(tasks.options ? { name: 'tasks.options', args: [termId], load: () => tasks.options!(termId) } : null, round)
  useEffect(() => {
    let live = true
    void api.read(termId).then(r => { if (!live) return; if (r.ok) { setItems(r.value.items); setFailed('') } else setFailed(r.message) })
    return () => { live = false }
  }, [api, termId, round])
  const units = useMemo(() => options.value?.units.filter(u => u.canManage) ?? [], [options.value])
  if (failed || options.error) return <InlineError title="Templates didn't load" description={failed || undefined} onRetry={() => setRound(n => n + 1)} />
  if (!items || !options.value) return <SectionLoader rows={4} label="Loading templates" />
  const back = () => setOpen(null)
  if (open?.kind === 'use') return <UseTemplate key={open.mine?.id ?? open.from.name} api={api} termId={termId} from={open.from} mine={open.mine} options={options.value} units={units} freeTime={freeTime} onBack={back} onSaved={() => setRound(n => n + 1)} />
  if (open?.kind === 'edit') return <EditTemplate api={api} termId={termId} mine={open.mine} from={open.from} units={units} onBack={back} onSaved={() => { back(); setRound(n => n + 1) }} />
  const unitName = (id: string) => units.find(u => u.id === id)?.name

  return <div className="tp">
    <header className="tp-head"><p>A template is a set of tasks you give out more than once. When you pick a date, the due dates fill in on their own.</p>
      <Button variant="secondary" icon={<Plus />} onClick={() => setOpen({ kind: 'edit', mine: null })}>New template</Button></header>
    {items.length ? <RowList title="Your templates">{items.map(t => <li key={t.id} className="tp-row">
      <div className="tp-row__text"><h3>{t.name}</h3><p>{shape(t.steps)}{units.length > 1 && unitName(t.unitId) ? `, ${unitName(t.unitId)}` : ''}</p>{t.about ? <p>{t.about}</p> : null}</div>
      <div className="tp-row__do"><Button variant="quiet" size="sm" icon={<Pencil />} onClick={() => setOpen({ kind: 'edit', mine: t })} aria-label={`Edit ${t.name}`}>Edit</Button>
        <Button variant="secondary" size="sm" onClick={() => setOpen({ kind: 'use', from: t, mine: t })} aria-label={`Use ${t.name}`}>Use</Button></div></li>)}</RowList> : null}
    <RowList title={items.length ? 'Ready-made sets' : 'Start from a ready-made set'}>{starters.map(t => <li key={t.name} className="tp-row">
      <div className="tp-row__text"><h3>{t.name}</h3><p>{shape(t.steps)}</p><p>{t.about}</p></div>
      <div className="tp-row__do"><Button variant="secondary" size="sm" onClick={() => setOpen({ kind: 'use', from: t, mine: null })} aria-label={`Use ${t.name}`}>Use</Button></div></li>)}</RowList>
  </div>
}

type Row = { key: number; title: string; notes: string; day: number; date: string | null; person: string; on: boolean }

function UseTemplate({ api, termId, from, mine, options, units, freeTime, onBack, onSaved }: {
  api: TemplatesApi; termId: string; from: TemplateValues; mine: TaskTemplate | null; options: TaskOptions; units: TaskOptions['units']; freeTime?: FreeTimeApi; onBack: () => void; onSaved: () => void
}) {
  const navigate = useNavigate(), today = manilaToday()
  const [unit, setUnit] = useState(mine?.unitId ?? units[0]?.id ?? ''), [anchor, setAnchor] = useState<'start' | 'end'>('start'), [date, setDate] = useState(today)
  const [everyone, setEveryone] = useState(options.actorId), [keep, setKeep] = useState(false), [error, setError] = useState('')
  const [rows, setRows] = useState<Row[]>(() => from.steps.map((s, i) => ({ key: i, title: s.title, notes: s.notes ?? '', day: s.day, date: null, person: '', on: true })))
  const team = usePageRead(freeTime ? teamHoursRead(freeTime, termId) : null).value
  const key = useRef({ body: '', id: '' }), title = useRef<HTMLHeadingElement>(null)
  useEffect(() => { title.current?.focus() }, [])
  const people = usePeopleOptions(termId).people
  const picks = useMemo(() => personOptions(labelPeople(options.members, people, 'memberId') as PickerPerson[], { selfId: options.actorId, firstGroup: units.find(u => u.id === unit)?.name }), [options, people, unit, units])
  const dates = stepDates(rows, anchor, date), due = (r: Row, i: number) => r.date ?? dates[i], going = rows.filter(r => r.on)
  const change = (i: number, next: Partial<Row>) => { setError(''); setRows(rows.map((r, n) => n === i ? { ...r, ...next } : r)) }
  const past = rows.some((r, i) => r.on && (due(r, i) ?? '9') < today)

  async function create() {
    if (!going.length) { setError('Choose at least one task to create.'); return false }
    if (going.some(r => !r.title.trim())) { setError('Every task needs a name. Fill in the empty one or untick it.'); return false }
    const tasks = rows.flatMap((r, i) => r.on ? [{ title: r.title.trim(), notes: r.notes.trim(), dueOn: due(r, i), assigneeId: r.person || everyone }] : [])
    const body = JSON.stringify([unit, tasks])
    // Trying again after a dropped connection sends the same request, so nothing is created twice.
    if (key.current.body !== body) key.current = { body, id: crypto.randomUUID() }
    const result = await api.create(termId, unit, tasks, key.current.id)
    if (!result.ok) { setError(result.message); return false }
    if (keep) { const saved = await api.save(termId, null, unit, { name: from.name, about: from.about, steps: rows.filter(r => r.on).map(r => ({ title: r.title.trim(), day: r.day, ...(r.notes.trim() ? { notes: r.notes.trim() } : {}) })) }, null, crypto.randomUUID()); if (!saved.ok) toast(`The tasks were created, but the template wasn't saved. ${saved.message}`, { tone: 'error' }); else onSaved() }
    toast(`${result.value.created} ${result.value.created === 1 ? 'task was' : 'tasks were'} created`)
    window.setTimeout(() => void navigate('/committee/tasks'), 500)
  }

  return <div className="tp tp--use">
    <button type="button" className="tp-back" onClick={onBack}><ChevronLeft aria-hidden="true" />Templates</button>
    <header className="tp-title"><h2 ref={title} tabIndex={-1}>{from.name}</h2>{from.about ? <p>{from.about}</p> : null}</header>
    <div className="tp-when">
      {units.length > 1 ? <SelectField id="tp-unit" label="Committee" value={unit} onChange={e => setUnit(e.target.value)}>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</SelectField> : null}
      <SelectField id="tp-anchor" label="Count the dates from" value={anchor} onChange={e => setAnchor(e.target.value as 'start' | 'end')}><option value="start">The day it starts</option><option value="end">The day it must be done</option></SelectField>
      <TextField id="tp-date" label={anchor === 'start' ? 'Starts on' : 'Done by'} type="date" value={date} onChange={e => setDate(e.target.value)} />
      <div className="form-field"><label htmlFor="tp-all">Who's doing them?</label><PersonPicker showMeta={false} id="tp-all" value={everyone} options={picks} onChange={v => setEveryone(v || options.actorId)} /></div>
    </div>
    {past ? <p className="tp-warn">{anchor === 'end' ? 'Some of these dates have already passed. Move the last day later, or change them below.' : 'Some of these dates have already passed. Check them below.'}</p> : null}
    <ol className="tp-steps" aria-label="Tasks to create">{rows.map((r, i) => {
      const who = r.person || everyone, day = due(r, i), off = day ? team?.people.find(p => p.memberId === who) : undefined, away = off && day ? awayOn(off, day) : undefined
      return <li key={r.key} data-off={!r.on || undefined}>
        <Checkbox checked={r.on} onChange={e => change(i, { on: e.target.checked })} label={<span className="visually-hidden">Create this task</span>} />
        <div className="tp-step">
          <input placeholder="Example: Send the invitation" className="tp-step__title" aria-label={`Task ${i + 1} name`} value={r.title} maxLength={200} disabled={!r.on} onChange={e => change(i, { title: e.target.value })} />
          {r.notes ? <p className="tp-step__notes">{r.notes}</p> : null}
          {r.on ? <div className="tp-step__set">
            <input type="date" aria-label={`Due date for ${r.title}`} value={day ?? ''} onChange={e => change(i, { date: e.target.value || null })} />
            <PersonPicker showMeta={false} aria-label={`Who does ${r.title}`} value={who} options={picks} onChange={v => change(i, { person: v })} />
          </div> : null}
          {r.on && away ? <p className="tp-warn">{off!.name.split(' ')[0]} {away.kind === 'exams' ? 'has exams' : 'is away'} on this day.</p> : null}
        </div></li>
    })}</ol>
    {!mine ? <Checkbox checked={keep} onChange={e => setKeep(e.target.checked)} label="Keep this set in our committee's templates" /> : null}
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="tp-actions"><Button onClick={create} pendingLabel="Creating…" successLabel="Created">{going.length === 1 ? 'Create 1 task' : `Create ${going.length} tasks`}</Button><Button variant="quiet" onClick={onBack}>Cancel</Button></div>
  </div>
}

type Step = TemplateStep & { key: number }
function EditTemplate({ api, termId, mine, from, units, onBack, onSaved }: { api: TemplatesApi; termId: string; mine: TaskTemplate | null; from?: TemplateValues; units: TaskOptions['units']; onBack: () => void; onSaved: () => void }) {
  const start = mine ?? from, next = useRef(start?.steps.length ?? 1), key = useRef(crypto.randomUUID()), list = useRef<HTMLOListElement>(null)
  const [name, setName] = useState(start?.name ?? ''), [about, setAbout] = useState(start?.about ?? ''), [unit, setUnit] = useState(mine?.unitId ?? units[0]?.id ?? '')
  const [steps, setSteps] = useState<Step[]>(() => start?.steps.map((s, i) => ({ ...s, key: i })) ?? [{ key: 0, title: '', day: 0 }]), [error, setError] = useState(''), [touched, setTouched] = useState(false)
  const edit = (f: () => void) => { f(); setError(''); setTouched(true); key.current = crypto.randomUUID() }
  const change = (i: number, v: Partial<Step>) => edit(() => setSteps(steps.map((s, n) => n === i ? { ...s, ...v } : s)))
  const move = (i: number, by: number) => edit(() => { const out = [...steps]; [out[i], out[i + by]] = [out[i + by], out[i]]; setSteps(out) })
  function add() { edit(() => setSteps([...steps, { key: next.current++, title: '', day: steps[steps.length - 1]?.day ?? 0 }])); requestAnimationFrame(() => list.current?.querySelector<HTMLInputElement>('li:last-child .tp-step__title')?.focus()) }
  const values = (): TemplateValues => ({ name: name.trim(), about: about.trim(), steps: steps.filter(s => s.title.trim()).map(s => ({ title: s.title.trim(), day: s.day, ...(s.notes?.trim() ? { notes: s.notes.trim() } : {}) })) })
  async function save() {
    const v = values()
    if (!v.name) { setError('Give the template a name first.'); document.getElementById('tp-name')?.focus(); return false }
    if (!v.steps.length) { setError('Add at least one task.'); return false }
    const r = await api.save(termId, mine?.id ?? null, unit, v, mine?.version ?? null, key.current)
    if (!r.ok) { setError(r.message); return false }
    toast('Template saved'); window.setTimeout(onSaved, 400)
  }
  async function remove() {
    if (!mine || !await confirmSheet({ title: `Delete "${mine.name}"?`, body: 'Tasks you already made from it stay as they are.', confirmLabel: 'Delete template', cancelLabel: 'Keep it', tone: 'danger' })) return
    const r = await api.save(termId, mine.id, mine.unitId, { name: mine.name, about: mine.about, steps: mine.steps, archived: true }, mine.version, crypto.randomUUID())
    if (!r.ok) { setError(r.message); return }
    toast('Template deleted'); onSaved()
  }
  return <div className="tp tp--use" data-unsaved-changes={touched || undefined}>
    <button type="button" className="tp-back" data-discard-edits onClick={onBack}><ChevronLeft aria-hidden="true" />Templates</button>
    <header className="tp-title"><h2>{mine ? 'Edit template' : 'New template'}</h2></header>
    <div className="tp-fields">
      <TextField id="tp-name" label="Name" value={name} maxLength={80} placeholder="Committee meeting" onChange={e => edit(() => setName(e.target.value))} />
      {units.length > 1 && !mine ? <SelectField id="tp-for" label="Committee" value={unit} onChange={e => edit(() => setUnit(e.target.value))}>{units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</SelectField> : null}
      <TextAreaField placeholder="Example: Every step for inviting a speaker" id="tp-about" label="What is it for? (optional)" rows={2} maxLength={280} value={about} onChange={e => edit(() => setAbout(e.target.value))} />
    </div>
    <section className="tp-list"><h3>Tasks</h3><p className="tp-note">Day 1 is the first day. The real dates are filled in when you use the template.</p>
      <ol ref={list} className="tp-steps tp-steps--edit">{steps.map((s, i) => <li key={s.key}><div className="tp-step">
        <div className="tp-step__line"><input className="tp-step__title" aria-label={`Task ${i + 1} name`} placeholder="What needs doing?" value={s.title} maxLength={200} onChange={e => change(i, { title: e.target.value })} />
          <label className="tp-day">Day <input placeholder="Example: 3" type="number" inputMode="numeric" min={1} max={366} value={s.day + 1} onChange={e => change(i, { day: Math.min(365, Math.max(0, Math.trunc(Number(e.target.value) || 1) - 1)) })} /></label></div>
        <div className="tp-step__tools"><Disclosure title={s.notes ? 'Notes' : 'Add notes'} flush><textarea placeholder="Example: Ask for the technician's name and number" aria-label={`Notes for task ${i + 1}`} rows={3} maxLength={2000} value={s.notes ?? ''} onChange={e => change(i, { notes: e.target.value })} /></Disclosure>
          <span><button type="button" className="tp-x" aria-label={`Move task ${i + 1} up`} disabled={!i} onClick={() => move(i, -1)}><ArrowUp size={18} strokeWidth={1.75} aria-hidden="true" /></button>
            <button type="button" className="tp-x" aria-label={`Move task ${i + 1} down`} disabled={i === steps.length - 1} onClick={() => move(i, 1)}><ArrowDown size={18} strokeWidth={1.75} aria-hidden="true" /></button>
            <button type="button" className="tp-x" aria-label={`Remove task ${i + 1}`} disabled={steps.length === 1} onClick={() => edit(() => setSteps(steps.filter((_, n) => n !== i)))}><X size={18} strokeWidth={1.75} aria-hidden="true" /></button></span></div>
      </div></li>)}</ol>
      <Button variant="secondary" icon={<Plus />} disabled={steps.length >= 30} onClick={add}>Add a task</Button></section>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="tp-actions"><Button onClick={save} pendingLabel="Saving…" successLabel="Saved">Save template</Button><span data-discard-edits><Button variant="quiet" onClick={onBack}>Cancel</Button></span>
      {mine ? <Button variant="danger" onClick={() => void remove()}>Delete template</Button> : null}</div>
  </div>
}
