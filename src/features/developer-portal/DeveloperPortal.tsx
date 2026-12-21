import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useNavigate, useRouteLoaderData, useSearchParams } from 'react-router'
import { AlertTriangle, Bug, CircleCheck, Inbox, Lightbulb, MessageSquareText, RotateCcw, Search, Wrench } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { Button, Card, Disclosure, Row, RowList, SegmentedTabs, Sheet, SheetActions, StatusPill, TextAreaField, announce, toast } from '../../components/stage'
import { InlineError, RefreshChip, Skeleton, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { DeveloperInbox } from '../feature-requests/DeveloperInbox'
type InboxStart = FeatureStatus | FeatureStatusGroup | 'all'
import { FeatureRequestsDenied, FeatureRequestsUnavailable, featureStatuses, type FeatureRequestsApi, type FeatureStatus, type FeatureStatusGroup } from '../feature-requests/api'
import { FeatureStatusPill, kindLabel, plural, shortDate, statusLabelForDeveloper } from '../feature-requests/parts'
import type { DeveloperOverview, DeveloperPortalApi, ErrorFilter, ErrorGroup, ErrorGroups, ErrorWindow } from './api'
import { refreshDeveloperBadge } from './status'
import '../feature-requests/feature-requests.css'
import './developer-portal.css'

/*
 * The developer's one place (/developer): Overview, Inbox (every feature request, bug report, improvement
 * and message) and Errors (client error groups, each one can become a bug ticket). Only developers get
 * data: the server answers {developer:false} or 42501 to everyone else, and the page says so.
 */

export const DEVELOPER_PATH = '/developer'
export const DEVELOPER_TICKETS_PATH = '/developer/requests'
type View = 'overview' | 'inbox' | 'errors'
const views: View[] = ['overview', 'inbox', 'errors']
const kindIcon = { bug: Bug, feature: Lightbulb, improvement: Wrench, message: MessageSquareText } as const

type Load<T> = { state: 'loading' } | { state: 'ready'; data: T; refreshing: boolean } | { state: 'error'; error: unknown }

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)))

export function DeveloperPortal({ api, requests }: { api?: DeveloperPortalApi; requests?: FeatureRequestsApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const heading = <PageHeading title="Developer" description="See feature requests, bug reports, messages and app errors together." />
  if (!context || isGuest(context)) return <div className="dp-page">{heading}<StageEmptyState framed art="noAccess" title="Not available" /></div>
  return <PortalBody key={context.termId} api={api} requests={requests} termId={context.termId} heading={heading} />
}

function PortalBody({ api, requests, termId, heading }: { api?: DeveloperPortalApi; requests?: FeatureRequestsApi; termId: string; heading: React.JSX.Element }) {
  const [params, setParams] = useSearchParams()
  const view: View = views.includes(params.get('view') as View) ? params.get('view') as View : 'overview'
  const [load, setLoad] = useState<Load<DeveloperOverview | false>>({ state: 'loading' })

  const refresh = useCallback(async () => {
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    setLoad(l => l.state === 'ready' ? { ...l, refreshing: true } : l)
    try {
      const status = await api.overview(termId)
      setLoad({ state: 'ready', data: status.developer ? status : false, refreshing: false })
    } catch (error) { setLoad({ state: 'error', error }) }
  }, [api, termId])
  useEffect(() => { void refresh() }, [refresh])
  // Coming back to the portal (for example from a ticket) shows fresh counts.
  useEffect(() => { const again = () => void refresh(); window.addEventListener('developer-changed', again); return () => window.removeEventListener('developer-changed', again) }, [refresh])

  // status: which inbox filter to open with (for example closed, the old requests), kept in the address.
  const start = params.get('status')
  const inboxStart = start && (['open', 'closed', 'all'] as string[]).concat(featureStatuses).includes(start) ? start as InboxStart : undefined
  const go = (next: View, status?: InboxStart) => setParams(p => { const q = new URLSearchParams(p); if (next === 'overview') q.delete('view'); else q.set('view', next); if (status) q.set('status', status); else q.delete('status'); return q }, { replace: true })

  if (load.state === 'loading') return <div className="dp-page">{heading}<Skeleton rows={6} label="Loading the developer portal" /></div>
  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsUnavailable) return <div className="dp-page">{heading}<StageEmptyState framed art="noRequests" title="Not switched on yet" description="Apply the developer portal migration first." /></div>
    return <div className="dp-page">{heading}<InlineError title="The developer portal did not load" onRetry={refresh} /></div>
  }
  if (!load.data) return <div className="dp-page">{heading}<StageEmptyState framed art="noAccess" title="Only the developer sees this"
    description="To ask for something or report a problem, use Request a feature." action={<Link className="button button--secondary" to="/feature-requests">Request a feature</Link>} /></div>

  const o = load.data
  const tabs = [
    { value: 'overview' as const, label: 'Overview' },
    { value: 'inbox' as const, label: <>Inbox{o.attention ? <><span className="dp-tab-count tnum" aria-hidden="true">{o.attention}</span><span className="visually-hidden">, {o.attention} need you</span></> : null}</> },
    { value: 'errors' as const, label: <>Errors{o.errors.newThisWeek ? <><span className="dp-tab-count tnum" aria-hidden="true">{o.errors.newThisWeek}</span><span className="visually-hidden">, {o.errors.newThisWeek} new this week</span></> : null}</> },
  ]
  return <div className="dp-page">
    {heading}
    <SegmentedTabs label="Developer views" value={view} onChange={v => go(v)} options={tabs} idPrefix="dp" />
    <div role="tabpanel" id={`dp-panel-${view}`} aria-labelledby={`dp-tab-${view}`} className="dp-panel">
      {view === 'overview' ? <OverviewPanel data={o} refreshing={load.refreshing} go={go} />
        : view === 'inbox' ? <DeveloperInbox key={inboxStart ?? ''} api={requests} embedded detailPath={DEVELOPER_TICKETS_PATH} initialStatus={inboxStart ?? (o.counts.new ? 'new' : 'open')} />
          : <ErrorsPanel api={api!} termId={termId} onChanged={refresh} />}
    </div>
  </div>
}

function OverviewPanel({ data: o, refreshing, go }: { data: DeveloperOverview; refreshing: boolean; go: (v: View, status?: InboxStart) => void }) {
  const tiles: { label: string; value: number; hint: string; view: View; status?: InboxStart; tone?: 'warn' }[] = [
    { label: 'New', value: o.counts.new, hint: 'Not looked at yet', view: 'inbox', tone: o.counts.new ? 'warn' : undefined },
    { label: 'Waiting for your reply', value: o.awaitingReply, hint: 'They wrote last', view: 'inbox', tone: o.awaitingReply ? 'warn' : undefined },
    { label: 'New this week', value: o.newThisWeek, hint: 'Tickets sent in 7 days', view: 'inbox' },
    { label: 'Old requests', value: o.counts.done + o.counts.declined, hint: `${o.counts.done} done, ${o.counts.declined} rejected`, view: 'inbox', status: 'closed' },
    { label: 'New errors this week', value: o.errors.newThisWeek, hint: plural(o.errors.hitsThisWeek, 'hit') + ' in 7 days' + (o.errors.fixed ? `, ${o.errors.fixed} fixed` : ''), view: 'errors', tone: o.errors.newThisWeek ? 'warn' : undefined },
  ]
  const statusOrder = ['new', 'needs_info', 'planned', 'in_progress', 'on_hold', 'done', 'declined'] as const
  return <div className="dp-overview">
    <div className="dp-tiles">
      {tiles.map(t => <button key={t.label} type="button" className="dp-tile press" data-tone={t.tone} onClick={() => go(t.view, t.status)}
        aria-label={`${t.label}: ${t.value}. ${t.hint}. Open ${t.view === 'errors' ? 'errors' : 'the inbox'}`}>
        <b className="dp-tile__n tnum">{t.value}</b><span className="dp-tile__label">{t.label}</span><span className="dp-tile__hint">{t.hint}</span>
      </button>)}
    </div>
    <Card className="dp-breakdown" aria-label="Tickets by status and kind">
      <div className="dp-breakdown__head"><h2 className="fr-h3">By status</h2><RefreshChip updating={refreshing} /></div>
      <ul className="dp-bars">
        {statusOrder.map(s => <li key={s} data-status={s}><span>{statusLabelForDeveloper[s]}</span><span className="dp-bar" aria-hidden="true"><span style={{ inlineSize: `${o.counts.all ? Math.max(4, Math.round(o.counts[s] / o.counts.all * 100)) : 0}%` }} /></span><b className="tnum">{o.counts[s]}</b></li>)}
      </ul>
      <h2 className="fr-h3">By kind</h2>
      <ul className="dp-kinds">
        {(['bug', 'feature', 'improvement', 'message'] as const).map(k => { const Icon = kindIcon[k]; return <li key={k}><Icon size={16} aria-hidden="true" /><span>{k === 'message' ? 'Messages' : kindLabel[k] + 's'}</span><b className="tnum">{o.kinds[k]}</b></li> })}
      </ul>
    </Card>
    {o.recent.length ? <RowList title="Latest activity" count={o.recent.length} action={<button type="button" className="button button--quiet button--sm" onClick={() => go('inbox')}>Open inbox</button>}>
      {o.recent.map(item => { const Icon = kindIcon[item.kind]; const meta = [item.requester.name, kindLabel[item.kind], shortDate(item.updatedAt)].join(' · ')
        return <Row key={item.id} to={`${DEVELOPER_TICKETS_PATH}/${item.id}`} icon={<Icon size={18} />} title={item.title} meta={meta}
          value={<FeatureStatusPill status={item.status} developer />} label={`${item.title}. ${meta}. ${statusLabelForDeveloper[item.status]}`} /> })}
    </RowList> : <StageEmptyState framed art="allDone" title="No tickets yet" description="Feature requests, bug reports and messages show up here as soon as they are sent." />}
  </div>
}

const windows: { value: ErrorWindow; label: string }[] = [{ value: '7d', label: '7 days' }, { value: '30d', label: '30 days' }, { value: 'all', label: 'All' }]
const errorKind: Record<ErrorGroup['kind'], string> = { error: 'Error', rejection: 'Unhandled promise', render: 'Page crash', command: 'Failed action' }
const when = new Intl.DateTimeFormat('en-PH', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })
const at = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? '' : when.format(d) }

const statusFilters: ErrorFilter[] = ['open', 'fixed', 'all']
const statusFilterLabel: Record<ErrorFilter, string> = { open: 'Open', fixed: 'Fixed', all: 'All' }
const matches = (filter: ErrorFilter, g: ErrorGroup) => filter === 'all' || (filter === 'fixed') === (g.status === 'fixed')

function ErrorsPanel({ api, termId, onChanged }: { api: DeveloperPortalApi; termId: string; onChanged: () => void }) {
  const navigate = useNavigate()
  const [range, setRange] = useState<ErrorWindow>('7d')
  const [filter, setFilter] = useState<ErrorFilter>('open')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [load, setLoad] = useState<Load<ErrorGroups>>({ state: 'loading' })
  const [fixing, setFixing] = useState<ErrorGroup | null>(null)
  const listRef = useRef<HTMLUListElement>(null)
  useEffect(() => { const t = window.setTimeout(() => setSearch(query.trim()), 250); return () => window.clearTimeout(t) }, [query])
  const refresh = useCallback(async () => {
    setLoad(l => l.state === 'ready' ? { ...l, refreshing: true } : l)
    try { setLoad({ state: 'ready', data: await api.errors(termId, { search, window: range, status: filter }), refreshing: false }) }
    catch (error) { setLoad({ state: 'error', error }) }
  }, [api, termId, search, range, filter])
  useEffect(() => { void refresh() }, [refresh])

  async function makeTicket(group: ErrorGroup) {
    try {
      const ticket = await api.bugFromError(termId, group.fingerprint, newKey())
      toast('Bug ticket made.', { action: { label: 'Open', run: () => navigate(`${DEVELOPER_TICKETS_PATH}/${ticket.id}`) } })
      announce('Bug ticket made from the error')
      setLoad(l => l.state === 'ready' ? { ...l, data: { ...l.data, items: l.data.items.map(i => i.fingerprint === group.fingerprint ? { ...i, ticket: { id: ticket.id, status: ticket.status } } : i) } } : l)
      onChanged(); refreshDeveloperBadge()
    } catch (error) {
      toast(error instanceof FeatureRequestsDenied ? 'Only the developer can make tickets.' : 'The ticket was not made. Try again.', { tone: 'error' })
      throw error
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
    onChanged()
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
        toast('Reopened, so it is back in Open.')
        announce('Error reopened')
      }
      return next
    } catch (error) {
      toast(error instanceof FeatureRequestsDenied ? 'Only the developer can change this.' : resolved ? 'It was not marked fixed. Try again.' : 'It was not reopened. Try again.', { tone: 'error' })
      if (quiet) return null
      throw error
    }
  }

  const counts = load.state === 'ready' ? load.data.counts : null
  const filterOptions = statusFilters.map(f => ({ value: f, label: <>{statusFilterLabel[f]}{counts ? <span className="dp-seg-count tnum">{counts[f]}</span> : null}</> }))
  const empty = filter === 'fixed'
    ? { title: search ? 'Nothing matches' : 'Nothing marked fixed', description: search ? 'Try another word.' : 'Errors you mark fixed in this period show up here.' }
    : filter === 'open'
      ? { title: search ? 'Nothing matches' : 'No open errors', description: search ? 'Try another word.' : 'Nothing needs fixing in this period. Errors people hit in the app are grouped here.' }
      : { title: search ? 'Nothing matches' : 'No errors in this period', description: search ? 'Try another word.' : 'Errors people hit in the app are grouped here, with how often and where.' }

  return <div className="dp-errors">
    <div className="dp-errors__status" id="dp-errors-status" tabIndex={-1}>
      <SegmentedTabs as="radio" label="Show errors" value={filter} onChange={setFilter} options={filterOptions} />
    </div>
    <div className="fr-filters">
      <label className="fr-search">
        <span className="visually-hidden">Search errors</span>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={e => setQuery(e.currentTarget.value)} placeholder="Search message, page, browser" />
      </label>
      <SegmentedTabs as="radio" size="sm" label="Seen in the last" value={range} onChange={setRange} options={windows} />
      {load.state === 'ready' ? <RefreshChip updating={load.refreshing} /> : null}
    </div>
    {load.state === 'loading' ? <Skeleton rows={4} label="Loading errors" />
      : load.state === 'error' ? <InlineError title="Errors did not load" onRetry={refresh} />
        : load.data.items.length === 0 ? <StageEmptyState framed art={search ? 'noMatches' : 'allDone'} title={empty.title} description={empty.description} />
          : <ul className="dp-error-list" ref={listRef} tabIndex={-1} aria-label={`${plural(load.data.items.length, 'error group')}`}>
            {load.data.items.map(g => <li key={g.fingerprint}><Card className="dp-error" data-status={g.status}>
              <div className="dp-error__head" data-fp={g.fingerprint} tabIndex={-1}>
                {g.status === 'fixed' ? <CircleCheck size={18} aria-hidden="true" className="dp-error__ic dp-error__ic--ok" /> : <AlertTriangle size={18} aria-hidden="true" className="dp-error__ic" />}
                <div className="dp-error__txt">
                  <p className="dp-error__msg">{g.message}</p>
                  <p className="dp-error__meta">{[errorKind[g.kind], g.route, g.browser, g.build ? `Build ${g.build}` : null].filter(Boolean).join(' · ')}</p>
                </div>
                <div className="dp-error__pills">
                  {g.status === 'reopened' ? <StatusPill state="open" tone="danger" icon={RotateCcw} label="Reopened" />
                    : g.status === 'fixed' ? <StatusPill state="done" tone="ok" label="Fixed" /> : null}
                  {g.isNew && g.status === 'open' ? <StatusPill state="open" tone="warn" label="New" /> : null}
                </div>
              </div>
              <dl className="dp-error__facts">
                <div><dt>Hits</dt><dd className="tnum">{g.hits}</dd></div>
                <div><dt>People</dt><dd className="tnum">{g.people}</dd></div>
                <div><dt>First seen</dt><dd>{at(g.firstSeen)}</dd></div>
                <div><dt>Last seen</dt><dd>{at(g.lastSeen)}</dd></div>
              </dl>
              {g.resolvedAt ? <p className="dp-error__resolution" data-status={g.status}>
                {g.status === 'reopened' ? <>Came back after it was marked fixed on {at(g.resolvedAt)}{g.resolvedBy ? ` by ${g.resolvedBy}` : ''}.</>
                  : <>Marked fixed on {at(g.resolvedAt)}{g.resolvedBy ? ` by ${g.resolvedBy}` : ''}.</>}
                {g.resolvedNote ? <span className="dp-error__note">{g.resolvedNote}</span> : null}
              </p> : null}
              {g.stack ? <Disclosure title="Stack" meta="Technical details"><pre className="dp-stack">{g.stack}</pre></Disclosure> : null}
              <div className="dp-error__actions">
                {g.status === 'fixed'
                  ? <Button variant="quiet" size="sm" icon={<RotateCcw />} pendingLabel="Reopening…" successLabel="Reopened" onClick={() => setResolved(g, false).then(() => undefined)}>Reopen</Button>
                  : <Button variant="secondary" size="sm" icon={<CircleCheck />} onClick={() => setFixing(g)}>Mark fixed</Button>}
                {g.ticket ? <><FeatureStatusPill status={g.ticket.status} developer /><Link className="button button--secondary button--sm" to={`${DEVELOPER_TICKETS_PATH}/${g.ticket.id}`}><Inbox size={16} aria-hidden="true" />Open bug ticket</Link></>
                  : <Button variant="secondary" size="sm" icon={<Bug />} pendingLabel="Making ticket…" successLabel="Ticket made" onClick={() => makeTicket(g)}>Make a bug ticket</Button>}
              </div>
            </Card></li>)}
          </ul>}
    <FixSheet group={fixing} onClose={() => setFixing(null)} onConfirm={async (g, note) => { await setResolved(g, true, note); setFixing(null) }} />
  </div>
}

function FixSheet({ group, onClose, onConfirm }: { group: ErrorGroup | null; onClose: () => void; onConfirm: (g: ErrorGroup, note: string) => Promise<void> }) {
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
    <TextAreaField id="dp-fix-note" label="Note (optional)" hint="Say what fixed it or which build has the fix, in up to 500 characters." maxLength={500} rows={3} ref={noteRef}
      value={note} onChange={e => setNote(e.currentTarget.value)} />
  </Sheet>
}
