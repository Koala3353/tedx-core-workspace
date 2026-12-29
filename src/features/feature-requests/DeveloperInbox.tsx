import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useLocation, useNavigate, useRouteLoaderData, useSearchParams } from 'react-router'
import { ArrowLeft, ImageIcon, Search } from 'lucide-react'
import { SegmentedTabs, SelectField } from '../../components/stage'
import { InlineError, RefreshChip, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { timeAgo } from '../../lib/format'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import {
  FeatureRequestsDenied, FeatureRequestsUnavailable, allFeatureKinds, featureStatuses,
  type FeatureKind, type FeatureRequestSummary, type FeatureRequestsApi, type FeatureStatus, type ReportUpdates,
} from './api'
import { TicketView } from './FeatureRequestDetail'
import { FEATURE_REQUESTS_PATH } from './FeatureRequestPage'
import { FeatureStatusText, isClosed, kindIcon, kindLabel, kindPlural, statusText } from './parts'
import { isUnread, useSeen } from './seen'
import './feature-requests.css'

/*
 * The developer's inbox: tickets that wait for the developer first, then the rest. Everything that changes what is
 * shown (group, kind, search, the open ticket) is in the address, so Back, reload and links keep their place.
 * On wide screens the list and the ticket are side by side; on phones a ticket takes the page.
 * Keys: j and k move, r replies, / searches.
 */

type Group = 'waiting' | 'open' | 'closed' | 'all'
const groups: Group[] = ['waiting', 'open', 'closed', 'all']
const groupLabel: Record<Group, string> = { waiting: 'Waiting for you', open: 'Open', closed: 'Closed', all: 'All' }

/** New, or the sender wrote last. A closed ticket counts again when its sender wrote back and it was not opened yet. */
export const waitsForDeveloper = (i: FeatureRequestSummary, unread: boolean) =>
  isClosed(i.status) ? unread && i.lastReplyFromDeveloper === false : i.status === 'new' || i.lastReplyFromDeveloper === false
const urgent = (i: FeatureRequestSummary) => (i.urgency === 'high' ? 0 : 1)
/** Urgent first, then whoever has waited longest. */
export const byWait = (a: FeatureRequestSummary, b: FeatureRequestSummary) => urgent(a) - urgent(b) || a.updatedAt.localeCompare(b.updatedAt)

type Load = { state: 'loading' } | { state: 'ready'; items: FeatureRequestSummary[]; search: string; refreshing: boolean } | { state: 'error'; error: unknown }

export function DeveloperInbox({ api }: { api?: FeatureRequestsApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return <StageEmptyState framed art="noAccess" title="Not available" />
  return <InboxBody key={context.termId} api={api} termId={context.termId} />
}

const typing = (t: EventTarget | null) => t instanceof HTMLElement && (t.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName))

function InboxBody({ api, termId }: { api?: FeatureRequestsApi; termId: string }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const status = params.get('status') ?? ''
  const only = (featureStatuses as readonly string[]).includes(status) ? status as FeatureStatus : null
  const kind = (allFeatureKinds as readonly string[]).includes(params.get('kind') ?? '') ? params.get('kind') as FeatureKind : ''
  const search = params.get('q') ?? ''
  const ticket = params.get('ticket')
  const [query, setQuery] = useState(search)
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [updates, setUpdates] = useState<ReportUpdates | null>(null)
  const seen = useSeen()
  const list = useRef<HTMLDivElement>(null)
  const box = useRef<HTMLInputElement>(null)

  const change = useCallback((next: Record<string, string | null>, replace = true) => setParams(p => {
    const q = new URLSearchParams(p)
    for (const [k, v] of Object.entries(next)) if (v) q.set(k, v); else q.delete(k)
    return q
  }, { replace, preventScrollReset: true }), [setParams])

  // Typing changes the address after a short pause; Back changes what is typed.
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
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    const mine = ++turn.current
    setLoad(l => l.state === 'ready' ? { ...l, refreshing: true } : l)
    try {
      const [data, news] = await Promise.all([api.inbox(termId, { search }), api.updates?.(termId) ?? null])
      if (mine !== turn.current) return
      setLoad({ state: 'ready', items: data.items, search, refreshing: false }); setUpdates(news)
    } catch (error) { if (mine === turn.current) setLoad(l => l.state === 'ready' && l.search === search ? { ...l, refreshing: false } : { state: 'error', error }) }
  }, [api, termId, search])
  useEffect(() => {
    void refresh()
    const again = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', again)
    window.addEventListener('notifications-changed', again)
    return () => { document.removeEventListener('visibilitychange', again); window.removeEventListener('notifications-changed', again) }
  }, [refresh])

  const items = useMemo(() => load.state === 'ready' ? load.items.filter(i => !kind || i.kind === kind) : [], [load, kind])
  const { waiting, open, closed } = useMemo(() => {
    const waits = (i: FeatureRequestSummary) => waitsForDeveloper(i, isUnread(i, updates, seen))
    const newest = (a: FeatureRequestSummary, b: FeatureRequestSummary) => b.updatedAt.localeCompare(a.updatedAt)
    return { waiting: items.filter(waits).sort(byWait), open: items.filter(i => !isClosed(i.status) && !waits(i)).sort((a, b) => urgent(a) - urgent(b) || newest(a, b)),
      closed: items.filter(i => isClosed(i.status) && !waits(i)).sort(newest) }
  }, [items, updates, seen])
  const group: Group = groups.includes(status as Group) ? status as Group : 'open'
  const sections: { title: string; items: FeatureRequestSummary[] }[] = only
    ? [{ title: statusText(only, undefined, true), items: [...waiting, ...open, ...closed].filter(i => i.status === only) }]
    : [
      ...(group !== 'closed' ? [{ title: 'Waiting for you', items: waiting }] : []),
      ...(group === 'open' || group === 'all' ? [{ title: 'Other open tickets', items: open }] : []),
      ...(group === 'closed' || group === 'all' ? [{ title: 'Closed', items: closed }] : []),
    ]
  const flat = sections.flatMap(s => s.items)
  const counts: Record<Group, number> = { waiting: waiting.length, open: waiting.length + open.length, closed: closed.length, all: items.length }

  const address = useCallback((id: string | null) => { const q = new URLSearchParams(params); if (id) q.set('ticket', id); else q.delete('ticket'); return `?${q}` }, [params])
  // The first ticket adds a step to Back; moving between tickets does not.
  const openTicket = useCallback((id: string) => navigate({ search: address(id) }, { replace: !!ticket, preventScrollReset: !!ticket, state: { fromList: ticket ? (location.state as { fromList?: boolean } | null)?.fromList : true } }), [navigate, address, ticket, location.state])
  const back = () => { if ((location.state as { fromList?: boolean } | null)?.fromList) navigate(-1); else navigate({ search: address(null) }, { replace: true }) }

  const keys = useRef({ flat, ticket, openTicket })
  useEffect(() => { keys.current = { flat, ticket, openTicket } })
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || typing(e.target) || document.querySelector('dialog[open], [role="dialog"], [role="alertdialog"]')) return
      const k = keys.current
      if (e.key === 'j' || e.key === 'k') {
        const at = k.flat.findIndex(i => i.id === k.ticket)
        const to = k.flat[at < 0 ? 0 : Math.min(k.flat.length - 1, Math.max(0, at + (e.key === 'j' ? 1 : -1)))]
        if (!to || to.id === k.ticket) return
        e.preventDefault(); k.openTicket(to.id)
        list.current?.querySelector<HTMLElement>(`[data-id="${to.id}"]`)?.scrollIntoView({ block: 'nearest' })
      } else if (e.key === 'r' && k.ticket) {
        const field = document.getElementById(`fr-reply-${k.ticket}`)
        if (field) { e.preventDefault(); field.focus() }
      } else if (e.key === '/' && box.current?.offsetParent) { e.preventDefault(); e.stopPropagation(); box.current.focus() }
    }
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [])

  // A new ticket starts at its top, and screen readers land on its title.
  const pane = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (!ticket || !pane.current) return
    if (pane.current.getBoundingClientRect().top < 0 || window.matchMedia('(max-width: 63.99rem)').matches) window.scrollTo({ top: 0 })
  }, [ticket])

  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsDenied) return <StageEmptyState framed art="noAccess" title="Only the developer sees this inbox"
      description="You can send your own report from the report page." action={<Link className="button button--secondary" to={FEATURE_REQUESTS_PATH}>Report a problem or idea</Link>} />
    if (load.error instanceof FeatureRequestsUnavailable) return <StageEmptyState framed art="noRequests" title="Not switched on yet" description="Apply the feature requests migration first." />
    return <InlineError title="The inbox did not load" onRetry={refresh} />
  }
  const filtered = !!(kind || search || only)
  const clear = () => { typed.current = ''; setQuery(''); change({ q: null, kind: null, status: null }) }

  return <div className="fr-inbox" data-open={ticket ? '' : undefined}>
    <div className="fr-inbox__list" ref={list}>
      <div className="fr-inbox__tools">
        <SegmentedTabs as="radio" size="sm" label="Show tickets" value={only ? 'all' : group} onChange={g => change({ status: g === 'open' ? null : g, ticket: null })}
          options={groups.map(g => ({ value: g, label: <>{groupLabel[g]}{load.state === 'ready' ? <span className="fr-n tnum">{counts[g]}</span> : null}</> }))} />
        <div className="fr-filters">
          <label className="fr-search">
            <span className="visually-hidden">Search tickets</span>
            <Search size={18} aria-hidden="true" />
            <input ref={box} data-list-search type="search" value={query} onChange={e => setQuery(e.currentTarget.value)} onKeyDown={e => { if (e.key === 'Escape' && !query) e.currentTarget.blur() }} placeholder="Title, words or person" />
          </label>
          <SelectField id="fr-inbox-kind" label="Kind" value={kind} onChange={e => change({ kind: e.currentTarget.value || null })}>
            <option value="">Every kind</option>
            {allFeatureKinds.map(k => <option key={k} value={k}>{kindPlural[k]}</option>)}
          </SelectField>
        </div>
        {only ? <p className="fr-only">Showing only tickets marked {statusText(only, undefined, true).toLowerCase()}. <button type="button" className="fr-textbtn" onClick={() => change({ status: null })}>Show all open</button></p> : null}
      </div>
      {load.state === 'loading' ? <SectionLoader rows={6} label="Loading the inbox" /> : flat.length === 0
        ? <StageEmptyState framed art={filtered ? 'noMatches' : 'allDone'} title={filtered ? 'Nothing matches' : group === 'waiting' ? 'Nobody is waiting for you' : 'No tickets here'}
            description={filtered ? 'Try another word or kind.' : 'There is nothing in this group right now.'}
            action={filtered ? <button type="button" className="button button--secondary" onClick={clear}>Clear filters</button> : undefined} />
        : sections.filter(s => s.items.length).map(s => <section key={s.title} className="fr-inbox__group" aria-label={s.title}>
          <h2 className="fr-inbox__title">{s.title}<span className="fr-n tnum">{s.items.length}</span></h2>
          <ul className="fr-rows">{s.items.map(i => <TicketRow key={i.id} item={i} unread={isUnread(i, updates, seen)} current={i.id === ticket} to={address(i.id)} onOpen={() => openTicket(i.id)} />)}</ul>
        </section>)}
      <p className="fr-keys"><span>Keys: <kbd>j</kbd> next, <kbd>k</kbd> previous, <kbd>r</kbd> reply, <kbd>/</kbd> search.</span>{load.state === 'ready' ? <RefreshChip updating={load.refreshing} /> : null}</p>
    </div>
    <div className="fr-inbox__pane" ref={pane}>
      {ticket ? <>
        <button type="button" className="fr-back fr-inbox__back" onClick={back}><ArrowLeft size={16} aria-hidden="true" />Inbox</button>
        <TicketView key={ticket} api={api} requestId={ticket} inbox onChange={() => void refresh()} />
      </> : <div className="fr-inbox__none"><p>Choose a ticket to read it here.</p></div>}
    </div>
  </div>
}

function TicketRow({ item, unread, current, to, onOpen }: { item: FeatureRequestSummary; unread: boolean; current: boolean; to: string; onOpen: () => void }) {
  const Icon = kindIcon[item.kind]
  return <li><Link className="fr-row fr-row--ticket" to={{ search: to }} data-id={item.id} data-unread={unread || undefined} aria-current={current ? 'true' : undefined}
    onClick={e => { if (!e.metaKey && !e.ctrlKey && !e.shiftKey && e.button === 0) { e.preventDefault(); onOpen() } }}>
    <Icon className="fr-row__icon" size={18} aria-label={kindLabel[item.kind]} />
    <span className="fr-row__txt">
      <span className="fr-row__title">{unread ? <span className="visually-hidden">Unread: </span> : null}{item.title}{item.imageCount ? <ImageIcon className="fr-has-img" size={14} aria-label="Has a picture" /> : null}</span>
      <span className="fr-row__meta"><FeatureStatusText status={item.status} kind={item.kind} developer />
        {item.urgency === 'high' && !isClosed(item.status) ? <span className="fr-urgent">Urgent</span> : null}
        <span>{item.requester.name}, {timeAgo(item.updatedAt)}</span></span>
    </span>
  </Link></li>
}
