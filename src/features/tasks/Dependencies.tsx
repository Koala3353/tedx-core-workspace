import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { Plus } from 'lucide-react'
import { SearchSelect } from '../../components/list'
import { LoadingState, ErrorState } from '../../components/FeedbackState'
import { Button, Checkbox, Disclosure, RadioGroup, StatusPill, TextField, confirmSheet, toast } from '../../components/stage'
import { mapCommandError } from '../../lib/commands'
import { formatDay } from '../shared/dates'
import type { DependenciesApi, DependencyInput, DependencyView } from './dependenciesApi'

type Kind = 'must' | 'should' | 'reference'
const kinds: { value: Kind; label: string; hint: string }[] = [
  { value: 'must', label: 'Must finish first', hint: 'This task can\'t be finished until that one is done.' },
  { value: 'should', label: 'Should finish first', hint: 'A reminder only. It doesn\'t stop anyone.' },
  { value: 'reference', label: 'Just for reference', hint: 'It\'s linked so people can find it, but it never blocks anything.' },
]

/** "Needs first": the tasks this one waits on, what waits on it, and (for heads) adding or removing links. */
export function Dependencies({ api, id, onPendingChange, onSaved }: { api: DependenciesApi; id: string; onPendingChange?: (pending: boolean) => void; onSaved?: () => void }) {
  const [data, setData] = useState<DependencyView | null>(), [loadError, setLoadError] = useState(false), [reload, setReload] = useState(0), [search, setSearch] = useState(''), [query, setQuery] = useState('')
  const [predecessor, setPredecessor] = useState(''), [kind, setKind] = useState<Kind>('must'), [reason, setReason] = useState(''), [exception, setException] = useState(false)
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [reasonError, setReasonError] = useState('')
  const pending = useRef<{ input: DependencyInput; key: string } | null>(null)
  useEffect(() => {
    let live = true
    void api.read(id, query).then(r => { if (live) { setData(r); setLoadError(false) } }).catch(() => { if (live) setLoadError(true) })
    return () => { live = false }
  }, [api, id, query, reload])

  async function send(input: DependencyInput) {
    const request = pending.current ?? { input, key: crypto.randomUUID() }
    pending.current = request
    setBusy(true); onPendingChange?.(true); setError('')
    let result
    try { result = await api.execute(request.input, request.key) } catch (e) { result = { ok: false as const, error: mapCommandError(e) } }
    setBusy(false)
    if (!result.ok) {
      setError(result.error.message); setUncertain(result.error.retryable); onPendingChange?.(result.error.retryable)
      if (!result.error.retryable) pending.current = null
      toast(result.error.retryable ? 'Couldn\'t confirm that. Try again.' : result.error.message, { tone: 'error' })
      return false
    }
    pending.current = null; setUncertain(false); onPendingChange?.(false)
    toast(input.command === 'add' ? 'Link added.' : 'Link removed.')
    setPredecessor(''); setReason(''); setException(false)
    onSaved?.(); setReload(n => n + 1)
    return true
  }
  function add(e?: FormEvent) {
    e?.preventDefault()
    if (!data) return Promise.resolve(false)
    const selected = data.options.find(o => o.id === predecessor)
    if (!selected) { setError('Choose the task this one needs first.'); return Promise.resolve(false) }
    if (!reason.trim()) { setReasonError('Say why. Others will need to follow the change.'); return Promise.resolve(false) }
    return send({ command: 'add', predecessorId: predecessor, successorId: id, type: kind === 'reference' ? 'informational' : 'finish_to_start', required: kind === 'must',
      predecessorVersion: selected.version, successorVersion: data.version, reason })
  }

  if (loadError) return <ErrorState title="Couldn't load what this needs first" description="Check your connection and try again." action={<Button variant="secondary" onClick={() => setReload(n => n + 1)}>Try again</Button>} />
  if (data === undefined) return <LoadingState title="Loading linked tasks" rows={2} />
  if (data === null) return <p className="muted">Linked tasks aren't available for this task.</p>
  return <div className="dep">
    <p className="dep__lead">{data.blocked ? 'This is waiting on another task, which has to finish before this one can.' : data.items.length ? 'Nothing is holding this task up.' : 'This task doesn\'t need anything else first.'}</p>
    {data.restricted ? <p className="muted">Some linked tasks are private to their committee. Ask that committee's head, or a project manager, if you need the details.</p> : null}
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    {uncertain ? <Button variant="secondary" size="sm" onClick={() => pending.current ? send(pending.current.input) : false}>Try again</Button> : null}
    {data.items.length ? <ul className="dep__list">{data.items.map(d => <li key={d.id} className="dep__row">
      <div className="dep__txt"><Link to={'/tasks/' + d.predecessorId}>{d.title}</Link>
        <span className="muted">{d.type === 'informational' ? 'Just for reference' : d.required ? 'Must finish first' : 'Should finish first'}{d.archived ? ' · archived before it finished' : ''}</span>
        {d.state === 'cancelled' && d.required ? <span className="muted">That task was cancelled, but the link still holds. A head can remove it.</span> : null}</div>
      <StatusPill state={d.state} />
      {d.canRemove ? <Button variant="quiet" size="sm" disabled={busy || uncertain} onClick={() => { void (async () => {
        if (!reason.trim()) { setReasonError('Say why you are removing the link first.'); toast('Say why in the box above, then remove it.', { tone: 'info' }); return }
        if (d.required && !exception) { toast('Tick "Skip this requirement" below to remove a must-finish link.', { tone: 'info' }); return }
        const ok = await confirmSheet({ title: d.required ? 'Skip this requirement?' : 'Remove this link?', body: d.required ? `This task no longer waits for "${d.title}". Budget and Publicity sign-offs still apply.` : `"${d.title}" stays as it is, and only the link is removed.`, confirmLabel: d.required ? 'Skip it' : 'Remove link', tone: 'danger' })
        if (ok) await send({ command: 'remove', dependencyId: d.id, predecessorVersion: d.predecessorVersion, successorVersion: data.version, scopeException: d.required && exception, reason })
      })() }}>Remove</Button> : null}
    </li>)}</ul> : null}

    {data.canManage ? <TextField placeholder="Example: We need the venue before the floor plan" id="dependency-reason" label="Why are you changing these links?" hint="You need this to add or remove a link, and it helps others follow the change." maxLength={2000} value={reason}
      error={reasonError || undefined} onChange={e => { setReason(e.target.value); setReasonError('') }} /> : null}
    {data.canManage ? <Disclosure title="Link a task this needs first" icon={<Plus aria-hidden="true" />} flush>
      <form className="dep__form" onSubmit={e => { void add(e) }} noValidate>
        <fieldset disabled={busy || uncertain}>
          <div className="dep__search">
            <TextField placeholder="Type part of the task name" id="dependency-search" label="Find a task" value={search} maxLength={120} onChange={e => setSearch(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); setQuery(search); setReload(n => n + 1) } }} />
            <Button variant="secondary" size="sm" onClick={() => { setQuery(search); setReload(n => n + 1) }}>Search</Button>
          </div>
          <p className="field-hint">This shows up to 50 tasks you manage. Linking them doesn't share either task with anyone new.</p>
          <div className="form-field"><label htmlFor="dependency-predecessor">Needs this first</label>
            <SearchSelect id="dependency-predecessor" value={predecessor} onChange={v => { setPredecessor(v); setError('') }} placeholder="Type a task" options={data.options.map(o => ({ value: o.id, label: o.name }))} /></div>
          <RadioGroup label="How strict is it?" value={kind} onChange={setKind} options={kinds.map(k => ({ value: k.value, label: k.label, hint: k.hint }))} />
          <Button variant="secondary" pendingLabel="Adding…" onClick={() => add()}>Link this task</Button>
        </fieldset>
      </form>
    </Disclosure> : null}
    {data.items.some(d => d.canRemove && d.required) ? <Checkbox checked={exception} onChange={e => setException(e.target.checked)} label="Skip this requirement"
      hint="You need to manage both tasks to do this, and it never skips a sign-off. Say why in the box above." /> : null}

    <h3 className="dep__h">What waits on this task</h3>
    {data.restrictedNextSteps ? <p className="muted">Some tasks that follow are private to their committee.</p> : null}
    {data.nextSteps.length ? <ul className="dep__list">{data.nextSteps.map((next, i) => <li key={next.id + next.type + i} className="dep__row">
      <div className="dep__txt"><Link to={'/tasks/' + next.id}>{next.title}</Link><span className="muted">{next.type === 'informational' ? 'Linked for reference' : next.required ? 'Waits for this task' : 'Should wait for this task'}</span></div>
      <StatusPill state={next.state} />
    </li>)}</ul> : <p className="muted">Nothing waits on this task yet.</p>}

    {data.history.length ? <><h3 className="dep__h">Changes to these links</h3>
      <ul className="dep__history">{data.history.map((h, i) => <li key={i}><span className="muted">{formatDay(h.recordedAt)} · {h.operation === 'add' ? 'Added' : h.operation === 'remove' ? 'Removed' : 'Skipped'}</span> {h.reason}</li>)}</ul></> : null}
  </div>
}
