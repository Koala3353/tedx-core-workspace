import { useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react'
import { ClipboardPaste, ImageUp, Plus, X } from 'lucide-react'
import { Button, Disclosure, InlineError, ProgressBar, SelectField, Sheet, SheetActions, SectionLoader, TextAreaField, TextField, announce, confirmSheet, toast } from '../../components/stage'
import { formatDay } from './words'
import type { Away, FreeTimeApi, MyHours as Hours } from './api'
import { clean, dayNames, field, fromField, readText, readWords, type Block, type Columns } from './schedule'
import { WeekGrid } from './WeekGrid'

type Draft = { blocks: Block[]; away: Away[] }
type Editing = { index: number | null; day: number; start: string; end: string; label: string; error?: string }
const same = (a: Draft, b: Draft) => JSON.stringify(a) === JSON.stringify(b)
const classes = (n: number) => `${n} ${n === 1 ? 'class time' : 'class times'}`

/** The viewer's own class hours: read from an AISIS screenshot, pasted, or added by hand, then checked and saved. */
export function MyHours({ api, termId, onSaved }: { api: FreeTimeApi; termId: string; onSaved?: () => void }) {
  const [saved, setSaved] = useState<Hours | null>(null), [failed, setFailed] = useState(''), [round, setRound] = useState(0)
  const [draft, setDraft] = useState<Draft>({ blocks: [], away: [] }), [found, setFound] = useState<number | null>(null)
  const [reading, setReading] = useState<number | null>(null), [problem, setProblem] = useState(''), [picture, setPicture] = useState<string | null>(null)
  const [editing, setEditing] = useState<Editing | null>(null), [pasting, setPasting] = useState(false), [pasted, setPasted] = useState(''), [pasteError, setPasteError] = useState('')
  const [away, setAway] = useState<(Away & { error?: string }) | null>(null), [saveError, setSaveError] = useState<{ text: string; stale?: boolean } | null>(null), [over, setOver] = useState(false)
  const input = useRef<HTMLInputElement>(null), columns = useRef<Columns | null>(null), result = useRef<HTMLHeadingElement>(null), key = useRef(crypto.randomUUID())

  useEffect(() => {
    let live = true
    void api.mine(termId).then(r => {
      if (!live) return
      if (!r.ok) { setFailed(r.message); return }
      setFailed(''); setSaved(r.value); setDraft({ blocks: r.value.blocks, away: r.value.away })
    })
    return () => { live = false }
  }, [api, termId, round])
  useEffect(() => () => { void import('./ocr').then(m => m.closeReader()) }, [])
  useEffect(() => () => { if (picture) URL.revokeObjectURL(picture) }, [picture])
  useEffect(() => { if (found !== null) result.current?.focus() }, [found])

  const change = (next: Draft) => { key.current = crypto.randomUUID(); setSaveError(null); setDraft(next) }
  const dirty = !!saved && !same(draft, { blocks: saved.blocks, away: saved.away })

  async function read(files: File[]) {
    const pictures = files.filter(f => f.type.startsWith('image/'))
    if (reading !== null) return
    setProblem('')
    if (!pictures.length) { setProblem('That file isn\'t a picture. Choose a screenshot instead.'); return }
    setReading(0); announce('Reading your schedule')
    try {
      const { readPicture } = await import('./ocr')
      let blocks: Block[] = []
      for (const [i, file] of pictures.slice(0, 4).entries()) {
        const page = await readPicture(file, share => setReading((i + share) / Math.min(4, pictures.length)))
        const got = readWords(page, columns.current ?? undefined)
        columns.current = got.columns ?? columns.current
        blocks = clean([...blocks, ...got.blocks])
      }
      setPicture(URL.createObjectURL(pictures[0]))
      if (!blocks.length) { setProblem("We couldn't find class times in that picture. Take a screenshot of the whole table in AISIS, with the times on the left, or paste it as text instead."); return }
      change({ blocks, away: draft.away }); setFound(blocks.length); announce(`Found ${classes(blocks.length)}`)
    } catch { setProblem("We couldn't read that picture. Check your connection and try again, or paste your schedule as text instead.") } finally { setReading(null) }
  }
  function onPaste(event: ClipboardEvent) {
    const files = [...event.clipboardData.files]
    if (files.length) { event.preventDefault(); void read(files) }
  }
  function onDrop(event: DragEvent) { event.preventDefault(); setOver(false); void read([...event.dataTransfer.files]) }

  function usePasted() {
    const blocks = readText(pasted)
    if (!blocks.length) { setPasteError('We couldn\'t find class times in that. Each line needs the days and the time, such as "M-TH 0800-0930".'); return }
    change({ blocks, away: draft.away }); setFound(blocks.length); setPicture(null); setPasting(false); setPasted(''); setPasteError('')
  }
  function saveClass() {
    if (!editing) return
    const start = fromField(editing.start), end = fromField(editing.end)
    if (start === null || end === null || end <= start) { setEditing({ ...editing, error: 'The end time needs to be after the start time.' }); return }
    const next: Block = { day: editing.day, start, end, ...(editing.label.trim() ? { label: editing.label.trim().slice(0, 60) } : {}) }
    const others = draft.blocks.filter((_, i) => i !== editing.index)
    if (others.some(b => b.day === next.day && b.start < end && b.end > start)) { setEditing({ ...editing, error: 'You already have a class at that time. Change that one instead.' }); return }
    change({ ...draft, blocks: clean([...others, next]) }); setEditing(null)
  }
  function saveAway() {
    if (!away) return
    const to = away.to || away.from
    if (!away.from || to < away.from) { setAway({ ...away, error: 'The last day needs to be on or after the first day.' }); return }
    change({ ...draft, away: [...draft.away, { from: away.from, to, kind: away.kind }].sort((a, b) => a.from.localeCompare(b.from)) }); setAway(null)
  }
  async function save() {
    if (!saved) return
    const r = await api.save(termId, draft, saved.version, key.current)
    if (!r.ok) { setSaveError({ text: r.message, stale: r.stale }); return false }
    setSaved(r.value); setDraft({ blocks: r.value.blocks, away: r.value.away }); setFound(null); setPicture(null); columns.current = null
    toast('Your schedule is saved'); onSaved?.()
  }
  async function remove() {
    if (!saved || !await confirmSheet({ title: 'Remove your schedule?', body: 'Your class times and dates away are deleted, and your head will no longer see when you are free.', confirmLabel: 'Remove it', cancelLabel: 'Keep it', tone: 'danger' })) return
    const r = await api.save(termId, null, saved.version, crypto.randomUUID())
    if (!r.ok) { toast(r.message, { tone: 'error' }); return }
    setSaved(r.value); setDraft({ blocks: [], away: [] }); setFound(null); setPicture(null); toast('Your schedule was removed'); onSaved?.()
  }

  if (failed) return <InlineError title="Your schedule didn't load" description={failed} onRetry={() => setRound(n => n + 1)} noDeveloper />
  if (!saved) return <SectionLoader rows={4} label="Loading your schedule" />

  const empty = !draft.blocks.length
  const pick = <input ref={input} type="file" accept="image/*" multiple hidden onChange={e => { const files = [...(e.target.files ?? [])]; e.target.value = ''; void read(files) }} />
  const newClass = () => setEditing({ index: null, day: 1, start: '08:00', end: '09:30', label: '' })
  const other = <>
    <Button variant="secondary" icon={<ClipboardPaste />} onClick={() => setPasting(true)}>Paste as text</Button>
    <Button variant="secondary" icon={<Plus />} onClick={newClass}>Add a class</Button>
  </>

  return <section className="ft-mine" aria-labelledby="ft-mine-title" onPaste={onPaste}>
    <header className="ft-head"><h2 id="ft-mine-title" ref={result} tabIndex={-1}>{found !== null ? `We found ${classes(found)}` : 'Your class schedule'}</h2>
      <p>{found !== null ? 'Check the times below. Tap a class to fix it, then save.' : empty ? 'You only add it once, and then meetings can land when you\'re free. Your head and the PMs see when you are busy, but not which class it is.' : 'Tap a class to change it. Only you can see the class names.'}</p></header>
    {pick}
    {reading !== null ? <div className="ft-reading" role="status"><p>Reading your schedule. The first time takes a little longer.</p><ProgressBar value={Math.round(Math.max(.04, reading) * 100)} max={100} label="Reading your schedule" /></div>
      : empty ? <div className="ft-drop" data-over={over || undefined} onDragOver={e => { e.preventDefault(); setOver(true) }} onDragLeave={() => setOver(false)} onDrop={onDrop}>
        <ImageUp className="ft-drop__icon" size={32} strokeWidth={1.5} aria-hidden="true" />
        <h3>Upload your AISIS screenshot</h3>
        <p>In AISIS, open My Class Schedule and take a screenshot of the whole table. If it doesn't fit in one picture, choose two.</p>
        <Button onClick={() => input.current?.click()}>Choose a screenshot</Button>
        <p className="ft-note">Your own device reads the picture. It is never uploaded.</p>
        <div className="ft-drop__other"><span>You can also</span>{other}</div>
      </div>
      : <>
        <WeekGrid blocks={draft.blocks} onPick={i => { const b = draft.blocks[i]; setEditing({ index: i, day: b.day, start: field(b.start), end: field(b.end), label: b.label ?? '' }) }} />
        {picture && found !== null ? <Disclosure title="Compare with your screenshot"><img className="ft-picture" src={picture} alt="The screenshot you chose" /></Disclosure> : null}
        <div className="ft-tools"><Button variant="secondary" icon={<ImageUp />} onClick={() => input.current?.click()}>Use a new screenshot</Button>{other}</div>
      </>}
    {problem ? <p className="field-error" role="alert">{problem}</p> : null}

    <div className="ft-away"><div className="ft-away__head"><div><h3>Exams and days away</h3><p>Your head sees these before giving you a due date.</p></div>
      <Button variant="secondary" size="sm" icon={<Plus />} onClick={() => setAway({ from: '', to: '', kind: 'exams' })}>Add dates</Button></div>
      {draft.away.length ? <ul>{draft.away.map((a, i) => <li key={a.from + a.to + a.kind}><span><strong>{a.kind === 'exams' ? 'Exams' : 'Away'}</strong> {a.from === a.to ? formatDay(a.from) : `${formatDay(a.from)} to ${formatDay(a.to)}`}</span>
        <button type="button" className="ft-x" aria-label={`Remove ${a.kind === 'exams' ? 'exams' : 'away'} from ${formatDay(a.from)}`} onClick={() => change({ ...draft, away: draft.away.filter((_, n) => n !== i) })}><X size={18} strokeWidth={1.75} aria-hidden="true" /></button></li>)}</ul> : null}</div>

    {saveError ? <p className="field-error" role="alert">{saveError.text}{saveError.stale ? <> <button type="button" className="ft-link" onClick={() => { setSaveError(null); setFound(null); setRound(n => n + 1) }}>Reload my schedule</button></> : null}</p> : null}
    {dirty ? <div className="ft-save" data-unsaved-changes="true"><Button onClick={save} pendingLabel="Saving…" successLabel="Saved">Save my schedule</Button>
      <Button variant="quiet" onClick={() => { setDraft({ blocks: saved.blocks, away: saved.away }); setFound(null); setPicture(null); setSaveError(null) }}>Discard changes</Button></div>
      : saved.version > 0 ? <p className="ft-note">{saved.updatedAt ? `Last saved ${formatDay(saved.updatedAt)}. ` : ''}<button type="button" className="ft-link" onClick={() => void remove()}>Remove my schedule</button></p> : null}

    <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.index === null ? 'Add a class' : 'Change this class'}
      footer={<SheetActions><Button block onClick={saveClass}>{editing?.index === null ? 'Add class' : 'Done'}</Button>
        {editing && editing.index !== null ? <Button block variant="quiet" onClick={() => { change({ ...draft, blocks: draft.blocks.filter((_, i) => i !== editing.index) }); setEditing(null) }}>Remove this class</Button> : null}</SheetActions>}>
      {editing ? <div className="ft-form">
        <SelectField id="ft-day" label="Day" value={editing.day} onChange={e => setEditing({ ...editing, day: Number(e.target.value), error: undefined })}>{dayNames.map((d, i) => <option key={d} value={i + 1}>{d}</option>)}</SelectField>
        <div className="ft-pair"><TextField id="ft-start" label="Starts" type="time" step={300} value={editing.start} onChange={e => setEditing({ ...editing, start: e.target.value, error: undefined })} />
          <TextField id="ft-end" label="Ends" type="time" step={300} value={editing.end} error={editing.error} onChange={e => setEditing({ ...editing, end: e.target.value, error: undefined })} /></div>
        <TextField placeholder="Example: MATH 31.1" id="ft-name" label="Class name (optional)" maxLength={60} value={editing.label} hint="Only you see this." onChange={e => setEditing({ ...editing, label: e.target.value })} />
      </div> : null}
    </Sheet>
    <Sheet open={pasting} onClose={() => setPasting(false)} title="Paste your schedule" description="Copy the table from AISIS, or type one class on each line."
      footer={<SheetActions><Button block onClick={usePasted}>Read my schedule</Button><Button block variant="quiet" onClick={() => setPasting(false)}>Cancel</Button></SheetActions>}>
      <TextAreaField id="ft-paste" label="Your schedule" rows={8} value={pasted} error={pasteError} placeholder={'MATH 31.1 A  M-TH 0800-0930\nPATHFIT 2  W 1400-1600'} onChange={e => { setPasted(e.target.value); setPasteError('') }} />
    </Sheet>
    <Sheet open={!!away} onClose={() => setAway(null)} title="Exams or days away" footer={<SheetActions><Button block onClick={saveAway}>Add dates</Button><Button block variant="quiet" onClick={() => setAway(null)}>Cancel</Button></SheetActions>}>
      {away ? <div className="ft-form">
        <SelectField id="ft-kind" label="What is it?" value={away.kind} onChange={e => setAway({ ...away, kind: e.target.value as Away['kind'] })}><option value="exams">Exams</option><option value="away">Away</option></SelectField>
        <div className="ft-pair"><TextField id="ft-from" label="First day" type="date" value={away.from} onChange={e => setAway({ ...away, from: e.target.value, error: undefined })} />
          <TextField id="ft-to" label="Last day" type="date" min={away.from} value={away.to} error={away.error} onChange={e => setAway({ ...away, to: e.target.value, error: undefined })} /></div>
      </div> : null}
    </Sheet>
  </section>
}

