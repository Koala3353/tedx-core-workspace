import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router'
import { AlertTriangle, Bug, CircleCheck, Inbox, RotateCcw, Search } from 'lucide-react'
import { ChartCard, TrendChart } from '../../components/charts'
import { Button, Card, Disclosure, SegmentedTabs, Sheet, SheetActions, TextAreaField, announce, toast } from '../../components/stage'
import { InlineError, RefreshChip, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { formatDate, formatDateTime, timeAgo } from '../../lib/format'
import { FeatureRequestsDenied } from '../feature-requests/api'
import { FeatureStatusText, newKey, plural } from '../feature-requests/parts'
import type { DeveloperInsights, DeveloperPortalApi, ErrorFilter, ErrorGroup, ErrorGroups, ErrorWindow } from './api'
import { refreshDeveloperBadge } from './status'
import { shortDay, ticketPath } from './words'

/* App errors grouped by cause: how often, how many people, where, and a button to mark one fixed or make it a ticket. */

type Load<T> = { state: 'loading' } | { state: 'ready'; data: T; refreshing: boolean } | { state: 'error'; error: unknown }

const windows: { value: ErrorWindow; label: string }[] = [{ value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: 'all', label: 'Any time' }]
const errorKind: Record<ErrorGroup['kind'], string> = { error: 'Error', rejection: 'Unhandled promise', render: 'Page crash', command: 'Failed action' }
const at = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : formatDateTime(iso) }

const statusFilters: ErrorFilter[] = ['open', 'fixed', 'all']
const statusFilterLabel: Record<ErrorFilter, string> = { open: 'Open', fixed: 'Fixed', all: 'All' }
const matches = (filter: ErrorFilter, g: ErrorGroup) => filter === 'all' || (filter === 'fixed') === (g.status === 'fixed')

/** Reads the filters from the address, so a link, reload or Back shows the same list. */
export function ErrorsPanel({ api, termId, insights }: { api: DeveloperPortalApi; termId: string; insights: DeveloperInsights | null }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const range = windows.find(w => w.value === params.get('range'))?.value ?? 'all'
  const filter = statusFilters.find(f => f === params.get('status')) ?? 'open'
  const search = params.get('q') ?? ''
  const [query, setQuery] = useState(search)
  const change = useCallback((next: Record<string, string | null>) => setParams(p => {
    const q = new URLSearchParams(p)
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v); else q.delete(k)
    return q
  }, { replace: true, preventScrollReset: true }), [setParams])
  const [load, setLoad] = useState<Load<ErrorGroups>>({ state: 'loading' })
  const [fixing, setFixing] = useState<ErrorGroup | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const typed = useRef(search)
  useEffect(() => { if (search !== typed.current) { typed.current = search; setQuery(search) } }, [search])
  useEffect(() => {
    const next = query.trim()
    if (next === typed.current) return
    const t = window.setTimeout(() => { typed.current = next; change({ q: next || null }) }, 250)
    return () => window.clearTimeout(t)
  }, [query, change])
  // Only the newest answer counts, so a slow earlier search never replaces a later one.
  const turn = useRef(0)
  const refresh = useCallback(async () => {
    const mine = ++turn.current
    setLoad(l => l.state === 'ready' ? { ...l, refreshing: true } : l)
    try {
      const data = await api.errors(termId, { search, window: range, status: filter })
      if (mine === turn.current) setLoad({ state: 'ready', data, refreshing: false })
    } catch (error) { if (mine === turn.current) setLoad({ state: 'error', error }) }
  }, [api, termId, search, range, filter])
  useEffect(() => { void refresh() }, [refresh])

  async function makeTicket(group: ErrorGroup) {
    try {
      const ticket = await api.bugFromError(termId, group.fingerprint, newKey())
      toast('Bug ticket made.', { action: { label: 'Open', run: () => navigate(ticketPath(ticket.id)) } })
      announce('Bug ticket made from the error')
      setLoad(l => l.state === 'ready' ? { ...l, data: { ...l.data, items: l.data.items.map(i => i.fingerprint === group.fingerprint ? { ...i, ticket: { id: ticket.id, status: ticket.status } } : i) } } : l)
      refreshDeveloperBadge()
    } catch (error) {
      toast(error instanceof FeatureRequestsDenied ? 'Only the developer can make tickets.' : 'The ticket was not made. Try again.', { tone: 'error' })
      return false
    }
  }

  // Puts the changed group in the list (or takes it out when it no longer fits the filter), keeps the counts
  // in step, then reloads quietly so the numbers match the server. Focus moves to the next card when the
  // changed one leaves the list.
  function applyGroup(next: ErrorGroup, before: ErrorGroup) {
    let focusAfter: string | null = null
    setLoad(l => {
      if (l.state !== 'ready') return l
      const items = l.data.items
      const at = items.findIndex(i => i.fingerprint === next.fingerprint)
      const keep = matches(filter, next)
      if (!keep && at >= 0) focusAfter = (items[at + 1] ?? items[at - 1])?.fingerprint ?? ''
      const nextItems = at < 0 ? (keep ? [next, ...items].sort((a, b) => b.lastSeen.localeCompare(a.lastSeen)) : items)
        : keep ? items.map(i => i.fingerprint === next.fingerprint ? next : i) : items.filter(i => i.fingerprint !== next.fingerprint)
      const wasFixed = before.status === 'fixed', isFixed = next.status === 'fixed'
      const counts = l.data.counts && wasFixed !== isFixed
        ? { ...l.data.counts, open: l.data.counts.open + (isFixed ? -1 : 1), fixed: l.data.counts.fixed + (isFixed ? 1 : -1) } : l.data.counts
      return { ...l, data: { ...l.data, items: nextItems, counts } }
    })
    if (focusAfter !== null) window.setTimeout(() => {
      const target = focusAfter ? listRef.current?.querySelector<HTMLElement>(`[data-fp="${focusAfter}"]`) : listRef.current
      ;(target ?? document.getElementById('dp-errors-status'))?.focus({ preventScroll: false })
    }, 60)
    refreshDeveloperBadge()
    void refresh()
  }

  async function setResolved(group: ErrorGroup, resolved: boolean, note?: string | null, quiet = false) {
    try {
      const next = await api.setResolved(termId, group.fingerprint, resolved, note)
      applyGroup(next, group)
      if (quiet) return next
      if (resolved) {
        toast('Marked fixed.', { action: { label: 'Undo', run: () => { void setResolved(next, false, null, true).then(back => { if (back) { toast('Back in Open.'); announce('Error back in Open') } }) } } })
        announce('Error marked fixed')
      } else {
        toast('Reopened. You\'ll find it under Open again.')
        announce('Error reopened')
      }
      return next
    } catch (error) {
      toast(error instanceof FeatureRequestsDenied ? 'Only the developer can change this.' : resolved ? 'It was not marked fixed. Try again.' : 'It was not reopened. Try again.', { tone: 'error' })
      return null
    }
  }

  const counts = load.state === 'ready' ? load.data.counts : null
  const filterOptions = statusFilters.map(f => ({ value: f, label: <>{statusFilterLabel[f]}{counts ? <span className="dp-seg-count tnum">{counts[f]}</span> : null}</> }))
  const empty = filter === 'fixed'
    ? { title: search ? 'Nothing matches' : 'Nothing marked fixed', description: search ? 'Try another word.' : 'You haven\'t marked any errors fixed in this period.' }
    : filter === 'open'
      ? { title: search ? 'Nothing matches' : 'No open errors', description: search ? 'Try another word.' : 'Nothing needs fixing in this period. Errors people hit in the app are grouped here.' }
      : { title: search ? 'Nothing matches' : 'No errors in this period', description: search ? 'Try another word.' : 'Errors people hit in the app are grouped here, with how often and where.' }

  return <div className="dp-errors">
    <div className="dp-errors__status" id="dp-errors-status" tabIndex={-1}>
      <SegmentedTabs as="radio" label="Show errors" value={filter} onChange={f => change({ status: f === 'open' ? null : f })} options={filterOptions} />
    </div>
    <div className="fr-filters">
      <label className="fr-search">
        <span className="visually-hidden">Search errors</span>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={e => setQuery(e.currentTarget.value)} placeholder="Search message, page, browser" />
      </label>
      <SegmentedTabs as="radio" size="sm" label="Last seen" value={range} onChange={r => change({ range: r === 'all' ? null : r })} options={windows} />
      {load.state === 'ready' ? <RefreshChip updating={load.refreshing} /> : null}
    </div>
    {load.state === 'loading' ? <SectionLoader rows={4} label="Loading errors" />
      : load.state === 'error' ? <InlineError title="Errors did not load" onRetry={refresh} />
        : load.data.items.length === 0 ? <StageEmptyState framed art={search ? 'noMatches' : 'allDone'} title={empty.title} description={empty.description} />
          : <ul className="dp-error-list" ref={listRef} tabIndex={-1} aria-label={`${plural(load.data.items.length, 'error group')}`}>
            {load.data.items.map(g => <li key={g.fingerprint}><Card className="dp-error" data-status={g.status}>
              <div className="dp-error__head" data-fp={g.fingerprint} tabIndex={-1}>
                {g.status === 'fixed' ? <CircleCheck size={18} aria-hidden="true" className="dp-error__ic dp-error__ic--ok" /> : <AlertTriangle size={18} aria-hidden="true" className="dp-error__ic" />}
                <div className="dp-error__txt">
                  <p className="dp-error__msg">{g.message}</p>
                  <p className="dp-error__meta">
                    {g.status === 'reopened' ? <b data-tone="bad">Came back</b> : g.status === 'fixed' ? <b data-tone="ok">Fixed</b> : g.isNew ? <b data-tone="warn">New</b> : null}
                    <span>{[errorKind[g.kind], `on ${g.route}`, g.browser, g.build ? `build ${g.build}` : null].filter(Boolean).join(', ')}</span></p>
                </div>
              </div>
              <p className="dp-error__facts">Happened <b>{plural(g.hits, 'time')}</b>{g.people ? <> in all and reached <b>{plural(g.people, 'person', 'people')}</b> in the last 8 days</> : null}.
                {' '}Last seen {timeAgo(g.lastSeen)}, first seen {at(g.firstSeen)}.</p>
              {g.resolvedAt ? <p className="dp-error__resolution" data-status={g.status}>
                {g.status === 'reopened' ? <>Came back after it was marked fixed on {at(g.resolvedAt)}{g.resolvedBy ? ` by ${g.resolvedBy}` : ''}.</>
                  : <>Marked fixed on {at(g.resolvedAt)}{g.resolvedBy ? ` by ${g.resolvedBy}` : ''}.</>}
                {g.resolvedNote ? <span className="dp-error__note">{g.resolvedNote}</span> : null}
              </p> : null}
              {g.stack ? <Disclosure title="Stack" meta="Technical details"><pre className="dp-stack">{g.stack}</pre></Disclosure> : null}
              <div className="dp-error__actions">
                {g.status === 'fixed'
                  ? <Button variant="quiet" size="sm" icon={<RotateCcw />} pendingLabel="Reopening…" successLabel="Reopened" onClick={async () => !!(await setResolved(g, false))}>Reopen</Button>
                  : <Button variant="secondary" size="sm" icon={<CircleCheck />} onClick={() => setFixing(g)}>Mark fixed</Button>}
                {g.ticket ? <><FeatureStatusText status={g.ticket.status} kind="bug" developer /><Link className="button button--secondary button--sm" to={ticketPath(g.ticket.id)}><Inbox size={16} aria-hidden="true" />Open bug ticket</Link></>
                  : <Button variant="secondary" size="sm" icon={<Bug />} pendingLabel="Making ticket…" successLabel="Ticket made" onClick={() => makeTicket(g)}>Make a bug ticket</Button>}
              </div>
            </Card></li>)}
          </ul>}
    {load.state === 'ready' && load.data.total > load.data.items.length ? <p className="fr-muted">Showing the latest {load.data.items.length} of {load.data.total}. Search to find an older one.</p> : null}
    {insights ? <ErrorDays insights={insights} /> : null}
    <FixSheet group={fixing} onClose={() => setFixing(null)} onConfirm={async (g, note) => { const ok = !!(await setResolved(g, true, note)); if (ok) setFixing(null); return ok }} />
  </div>
}

function ErrorDays({ insights }: { insights: DeveloperInsights }) {
  const { days, people } = insights.errors
  const hits = days.reduce((t, d) => t + d.hits, 0)
  return <ChartCard title="Errors per day" say={`${plural(hits, 'error')} reached ${plural(people, 'person', 'people')} in the last 8 days.`}
    empty={hits ? false : 'Nobody has hit an error in the last 8 days.'}
    table={{ head: ['Day', 'Errors', 'People'], rows: days.map(d => [formatDate(d.day), d.hits, d.people]) }} legend={errorSeries}>
    <TrendChart kind="lines" label="Errors and people per day" height={160} series={errorSeries} points={days.map(d => ({ label: shortDay(d.day), values: { hits: d.hits, people: d.people } }))} />
  </ChartCard>
}
const errorSeries = [{ key: 'hits', label: 'Errors' }, { key: 'people', label: 'People' }]

function FixSheet({ group, onClose, onConfirm }: { group: ErrorGroup | null; onClose: () => void; onConfirm: (g: ErrorGroup, note: string) => Promise<boolean> }) {
  const [note, setNote] = useState('')
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const [shown, setShown] = useState<ErrorGroup | null>(group)
  // Keeps the last group on screen while the sheet closes, and starts each new one with an empty note.
  if (group && group !== shown) { setShown(group); setNote('') }
  const g = group ?? shown
  return <Sheet open={!!group} onClose={onClose} initialFocus={noteRef} title="Mark this error fixed?"
    description={g?.status === 'reopened' ? 'It came back after the last fix. If it happens again, it shows as Reopened.' : 'It moves to Fixed. If it happens again, it comes back as Reopened.'}
    footer={<SheetActions>
      <Button block successLabel="Marked fixed" pendingLabel="Saving…" icon={<CircleCheck />} onClick={() => g ? onConfirm(g, note) : undefined}>Mark fixed</Button>
      <Button block variant="quiet" onClick={onClose}>Cancel</Button>
    </SheetActions>}>
    {g ? <p className="dp-fix-msg">{g.message}</p> : null}
    <TextAreaField placeholder="Example: Fixed in today's update" id="dp-fix-note" label="Note (optional)" hint="Say what fixed it or which build has the fix, in up to 500 characters." maxLength={500} rows={3} ref={noteRef}
      value={note} onChange={e => setNote(e.currentTarget.value)} />
  </Sheet>
}
