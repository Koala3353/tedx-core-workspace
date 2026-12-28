import { useEffect, useMemo, useState } from 'react'
import { followRead } from '../../lib/readCache'
import { useRouteLoaderData } from 'react-router'
import { Download, EyeOff, Eye, Search, Trash2 } from 'lucide-react'
import { Button, CopyLine, TextField, confirmSheet, toast } from '../../components/stage'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { NotSwitchedOn } from '../../components/illustrations'
import { formatDateTime } from '../../lib/format'
import { appPath } from '../../lib/basePath'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { downloadCsv } from '../exports/downloadCsv'
import { SectionCard } from '../speaker-portal/event-ui'
import type { HideReason, Nomination, NominationQuestion, Nominations, NominationsApi } from './api'
import './nominations.css'

type Load = { state: 'loading' } | { state: 'ready'; data: Nominations } | { state: 'denied' } | { state: 'missing' } | { state: 'error' }

const SELF_DESCRIBE = 'Prefer to self-describe'
/** The public form's full address. Anyone with it can nominate; no sign-in. */
export const nominateUrl = () => `${window.location.origin}${appPath('/nominate/')}`

/** An answer as people read it: the self-description in place of "Prefer to self-describe". */
function answer(n: Nomination, key: string) {
  const value = n.answers[key] ?? ''
  return value === SELF_DESCRIBE && n.answers[key + 'Other'] ? n.answers[key + 'Other'] : value
}
const REASONS: Array<[HideReason, string]> = [['spam', 'Spam'], ['duplicate', 'Duplicate'], ['not_serious', 'Not serious'], ['other', 'Other']]
const reasonLabel = (r: HideReason | null) => REASONS.find(([k]) => k === r)?.[1] ?? 'Hidden'
const by = (n: Nomination) => [n.nominatorName, n.nominatorEmail].filter(Boolean).join(', ') || 'Anonymous'

function csv(questions: NominationQuestion[], items: Nomination[]) {
  const cell = (v: string) => /[",\n\r]/.test(v) || /^[=+\-@]/.test(v) ? `"${(/^[=+\-@]/.test(v) ? "'" + v : v).replace(/"/g, '""')}"` : v
  const head = ['Reference', 'Sent', ...questions.map(q => q.label), 'Nominator name', 'Nominator email']
  const rows = items.map(n => [n.reference, new Date(n.createdAt).toISOString(), ...questions.map(q => answer(n, q.key)), n.nominatorName ?? '', n.nominatorEmail ?? ''])
  return [head, ...rows].map(r => r.map(cell).join(',')).join('\r\n')
}

/** Event view "Nominations": the public form's link for everyone; the list for TalRec, ProgAct and PMs. */
export function NominationsPage({ api }: { api?: NominationsApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  if (!api) return <EmptyState illustration={<NotSwitchedOn />} title="Nominations aren't switched on yet" description="Ask WebDev to finish setting them up." />
  return <NominationsContent key={context.termId} api={api} termId={context.termId} />
}

function NominationsContent({ api, termId }: { api: NominationsApi; termId: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [revision, setRevision] = useState(0)
  const [query, setQuery] = useState('')
  useEffect(() => {
    return followRead('nominations.read', [termId], () => api.read(termId),
      read => setLoad(read.kind === 'ok' ? { state: 'ready', data: read.value } : { state: read.kind === 'denied' ? 'denied' : 'missing' }),
      () => setLoad(current => current.state === 'ready' ? current : { state: 'error' }), revision)
  }, [api, termId, revision])

  const all = load.state === 'ready' ? load.data.items : []
  const items = useMemo(() => all.filter(n => !n.hiddenAt), [all])
  const hidden = useMemo(() => all.filter(n => n.hiddenAt), [all])
  function patch(id: string, change: Partial<Nomination> | null) {
    setLoad(current => current.state !== 'ready' ? current : { state: 'ready', data: { ...current.data,
      items: change === null ? current.data.items.filter(n => n.id !== id) : current.data.items.map(n => n.id === id ? { ...n, ...change } : n) } })
  }
  async function hide(n: Nomination, reason: HideReason) {
    const result = await api.setHidden(termId, n.id, true, reason)
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    patch(n.id, { ...result.value, hiddenBy: 'You' })
    toast(`Hidden: ${n.nominee}`, { action: { label: 'Undo', run: () => show(n, true) } })
  }
  async function show(n: Nomination, quiet = false) {
    const result = await api.setHidden(termId, n.id, false)
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    patch(n.id, { hiddenAt: null, hiddenReason: null, hiddenBy: null })
    if (!quiet) toast(`${n.nominee} is back in the list`)
  }
  async function remove(n: Nomination) {
    const ok = await confirmSheet({ title: `Delete ${n.nominee}'s nomination?`, tone: 'danger', confirmLabel: 'Delete for good',
      body: 'This removes it from the workspace for good, and nobody can bring it back.' })
    if (!ok) return
    const result = await api.remove(termId, n.id)
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    patch(n.id, null)
    toast('Nomination deleted')
  }
  const questions = load.state === 'ready' ? load.data.form?.questions ?? [] : []
  const shown = useMemo(() => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return items
    return items.filter(n => {
      const text = [n.reference, n.nominee, by(n), ...Object.values(n.answers)].join(' ').toLowerCase()
      return words.every(w => text.includes(w))
    })
  }, [items, query])

  const link = <SectionCard title="Public nomination form">
    <p>Anyone with this link can nominate a speaker. They don't need to sign in, and they can nominate anonymously.</p>
    <CopyLine value={nominateUrl()} label="Copy link" ariaLabel="Copy the nomination form link" />
    {load.state === 'ready' && load.data.form ? <FormStatus api={api} termId={termId} data={load.data} onChange={form => setLoad({ state: 'ready', data: { ...load.data, form } })} /> : null}
  </SectionCard>

  if (load.state === 'loading') return <div className="nm-page">{link}<LoadingState title="Loading nominations" /></div>
  if (load.state === 'missing') return <EmptyState illustration={<NotSwitchedOn />} title="Nominations aren't switched on yet" description="Ask WebDev to finish setting them up." />
  if (load.state === 'denied') return <div className="nm-page">{link}<p className="nm-note">Only the Talent Management and ProgAct heads and PMs can read the nominations.</p></div>
  if (load.state === 'error') return <div className="nm-page">{link}<ErrorState title="Couldn't load nominations" description="Check your connection, then try again." action={<Button variant="secondary" onClick={() => { setLoad({ state: 'loading' }); setRevision(r => r + 1) }}>Try again</Button>} /></div>

  return <div className="nm-page">
    {link}
    <SectionCard title="Nominations" count={items.length} action={items.length
      ? <Button variant="secondary" size="sm" icon={<Download />} onClick={() => downloadCsv(csv(questions, items), `speaker-nominations-${new Date().toISOString().slice(0, 10)}.csv`)}>Export CSV</Button>
      : undefined}>
      {items.length ? <>
        <div className="nm-search">
          <Search aria-hidden="true" />
          <TextField id="nm-search" label="Search nominations" type="search" value={query} onChange={e => setQuery(e.target.value)} placeholder="Name, field, reason or reference" />
        </div>
        {shown.length ? <ul className="nm-list">
          {shown.map(n => <NominationCard key={n.id} n={n} questions={questions} onHide={reason => hide(n, reason)} />)}
        </ul> : <p className="nm-note">No nominations match that search.</p>}
      </> : <p className="nm-note">{hidden.length ? 'There are no nominations to review, but the hidden ones are below.' : 'No nominations yet. Share the link above to start collecting them.'}</p>}
    </SectionCard>
    {hidden.length ? <details className="nm-hidden">
      <summary>Hidden ({hidden.length})</summary>
      <p className="nm-note">These are kept out of the list and the CSV. You can show one again or delete it for good.</p>
      <ul className="nm-list">
        {hidden.map(n => <li key={n.id} className="nm-card nm-card--hidden">
          <div className="nm-card__head">
            <h3>{n.nominee}</h3>
            <span className="nm-card__meta">{n.reference}, {reasonLabel(n.hiddenReason)}{n.hiddenBy ? `, hidden by ${n.hiddenBy}` : ''}{n.hiddenAt ? `, ${formatDateTime(n.hiddenAt)}` : ''}</span>
          </div>
          <div className="nm-card__actions">
            <Button variant="secondary" size="sm" icon={<Eye />} onClick={() => { void show(n) }}>Show again</Button>
            <Button variant="quiet" size="sm" icon={<Trash2 />} onClick={() => { void remove(n) }}>Delete</Button>
          </div>
        </li>)}
      </ul>
    </details> : null}
  </div>
}

function FormStatus({ api, termId, data, onChange }: { api: NominationsApi; termId: string; data: Nominations; onChange: (form: NonNullable<Nominations['form']>) => void }) {
  const form = data.form!
  const passed = !!form.closesAt && Date.parse(form.closesAt) <= Date.now()
  const status = form.open
    ? `Open${form.deadlineText ? `, closes ${form.deadlineText}` : ''}.`
    : passed ? 'Closed, because the deadline has passed.' : 'Closed by hand.'
  async function toggle() {
    const next = !form.manuallyOpen
    const ok = await confirmSheet(next
      ? { title: 'Reopen nominations?', body: 'Anyone with the link can send nominations again, until the deadline.', confirmLabel: 'Reopen nominations' }
      : { title: 'Close nominations?', body: 'The form will say nominations are closed. Nominations already sent stay here, and you can reopen it.', confirmLabel: 'Close nominations' })
    if (!ok) return
    const result = await api.setOpen(termId, next)
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    onChange(result.value)
    toast(next ? 'Nominations reopened' : 'Nominations closed')
  }
  return <div className="nm-status">
    <p><span className="nm-dot" data-open={form.open ? 'true' : 'false'} aria-hidden="true" />{status}</p>
    {!passed ? <Button variant="secondary" size="sm" onClick={toggle}>{form.manuallyOpen ? 'Close nominations' : 'Reopen nominations'}</Button> : null}
  </div>
}

function NominationCard({ n, questions, onHide }: { n: Nomination; questions: NominationQuestion[]; onHide: (reason: HideReason) => Promise<void> }) {
  const [picking, setPicking] = useState(false)
  const [busy, setBusy] = useState(false)
  const rest = questions.filter(q => q.key !== 'nomineeName')
  async function pick(reason: HideReason) { setBusy(true); try { await onHide(reason) } finally { setBusy(false); setPicking(false) } }
  return <li className="nm-card">
    <div className="nm-card__head">
      <h3>{n.nominee}</h3>
      <span className="nm-card__meta">{n.reference}, {formatDateTime(n.createdAt)}</span>
    </div>
    <dl className="nm-card__answers">
      {rest.map(q => { const value = answer(n, q.key); return value ? <div key={q.key}><dt>{q.label}</dt><dd>{value}</dd></div> : null })}
      <div><dt>Nominated by</dt><dd>{by(n)}</dd></div>
    </dl>
    {picking ? <div className="nm-card__actions" role="group" aria-label={`Why hide ${n.nominee}?`}>
      <span className="nm-card__ask">Why hide it?</span>
      {REASONS.map(([key, label]) => <Button key={key} variant="secondary" size="sm" disabled={busy} onClick={() => { void pick(key) }}>{label}</Button>)}
      <Button variant="quiet" size="sm" disabled={busy} onClick={() => setPicking(false)}>Cancel</Button>
    </div> : <div className="nm-card__actions">
      <Button variant="quiet" size="sm" icon={<EyeOff />} onClick={() => setPicking(true)}>Hide</Button>
    </div>}
  </li>
}
