import { useCallback, useEffect, useState } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { ArrowLeft, Bug, ImageIcon, Lightbulb, MessageSquareText, Search, Wrench } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { Row, RowList, SelectField } from '../../components/stage'
import { InlineError, RefreshChip, Skeleton, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import {
  FeatureRequestsDenied, FeatureRequestsUnavailable, allFeatureKinds,
  type FeatureInbox, type FeatureKind, type FeatureRequestsApi, type FeatureStatus, type FeatureStatusGroup,
} from './api'
import { FEATURE_REQUESTS_PATH } from './FeatureRequestPage'
import { FeatureStatusPill, kindLabel, plural, shortDate, statusLabelForDeveloper } from './parts'
import './feature-requests.css'

/*
 * The developer's triage view: counts by status (each one filters), search and kind filter, then
 * every request with who sent it, their committee, kind and urgency. High urgency first. The server
 * refuses anyone who is not in app_private.developer_members.
 */

type Filter = FeatureStatus | FeatureStatusGroup | 'all'
// Open first (with each open status), then Old requests (done or declined) and their two parts, then everything.
const openFilters: Filter[] = ['open', 'new', 'needs_info', 'planned', 'in_progress', 'on_hold']
const closedFilters: Filter[] = ['closed', 'done', 'declined', 'all']
const filterLabel = (f: Filter) => f === 'all' ? 'All' : f === 'open' ? 'Open' : f === 'closed' ? 'Old requests' : statusLabelForDeveloper[f]
const kindIcon = { bug: Bug, feature: Lightbulb, improvement: Wrench, message: MessageSquareText } as const

type Load = { state: 'loading' } | { state: 'ready'; data: FeatureInbox; refreshing: boolean } | { state: 'error'; error: unknown }

/**
 * embedded: shown inside the developer portal, which has its own heading. detailPath: where a ticket opens
 * (`${detailPath}/<id>`), the request pages by default.
 */
export function DeveloperInbox({ api, basePath = FEATURE_REQUESTS_PATH, detailPath = basePath, embedded = false, initialStatus = 'open' }: {
  api?: FeatureRequestsApi; basePath?: string; detailPath?: string; embedded?: boolean; initialStatus?: Filter
}) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const heading = embedded ? <></> : <PageHeading title="Request inbox" description="Read the feature requests, bug reports and messages sent to the developer." />
  if (!context || isGuest(context)) return <div className="fr-page">{heading}<StageEmptyState framed art="noAccess" title="Not available" /></div>
  return <InboxBody key={context.termId} api={api} termId={context.termId} heading={heading} basePath={basePath} detailPath={detailPath} embedded={embedded} initialStatus={initialStatus} />
}

function InboxBody({ api, termId, heading, basePath, detailPath, embedded, initialStatus }: {
  api?: FeatureRequestsApi; termId: string; heading: React.JSX.Element; basePath: string; detailPath: string; embedded: boolean; initialStatus: Filter
}) {
  const [status, setStatus] = useState<Filter>(initialStatus)
  const [kind, setKind] = useState<FeatureKind | ''>('')
  const [query, setQuery] = useState('')
  const [search, setSearch] = useState('')
  const [load, setLoad] = useState<Load>({ state: 'loading' })

  useEffect(() => {
    const t = window.setTimeout(() => setSearch(query.trim()), 250)
    return () => window.clearTimeout(t)
  }, [query])

  const refresh = useCallback(async () => {
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    setLoad(l => l.state === 'ready' ? { ...l, refreshing: true } : l)
    try {
      const data = await api.inbox(termId, { status: status === 'all' ? null : status, kind: kind || null, search })
      setLoad({ state: 'ready', data, refreshing: false })
    } catch (error) { setLoad({ state: 'error', error }) }
  }, [api, termId, status, kind, search])
  useEffect(() => { void refresh() }, [refresh])

  const back = embedded ? null : <Link className="fr-back" to={basePath}><ArrowLeft size={16} aria-hidden="true" />Request a feature</Link>
  if (load.state === 'loading') return <div className="fr-page">{back}{heading}<Skeleton rows={6} label="Loading the inbox" /></div>
  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsDenied) return <div className="fr-page">{back}{heading}<StageEmptyState framed art="noAccess" title="Only the developer sees this inbox"
      description="Send your own request from Request a feature." action={<Link className="button button--secondary" to={basePath}>Request a feature</Link>} /></div>
    if (load.error instanceof FeatureRequestsUnavailable) return <div className="fr-page">{back}{heading}<StageEmptyState framed art="noRequests" title="Not switched on yet" description="Apply the feature requests migration first." /></div>
    return <div className="fr-page">{back}{heading}<InlineError title="The inbox did not load" onRetry={refresh} /></div>
  }
  const { data } = load
  const filtered = !!(kind || search)
  return <div className={embedded ? 'fr-inbox' : 'fr-page fr-inbox'}>
    {back}
    {heading}
    <div className="fr-counts" role="group" aria-label="Filter by status">
      {[...openFilters, 'sep' as const, ...closedFilters].map(f => f === 'sep' ? <span key="sep" className="fr-counts__sep" aria-hidden="true" />
        : <button key={f} type="button" className="fr-count press" data-status={f === 'all' ? undefined : f} aria-pressed={status === f} onClick={() => setStatus(f)}>
        <b className="tnum">{data.counts[f]}</b><span>{filterLabel(f)}</span>
      </button>)}
    </div>

    <div className="fr-filters">
      <label className="fr-search">
        <span className="visually-hidden">Search requests</span>
        <Search size={18} aria-hidden="true" />
        <input type="search" value={query} onChange={e => setQuery(e.currentTarget.value)} placeholder="Search title, person, committee" />
      </label>
      <SelectField id="fr-inbox-kind" label="Kind" value={kind} onChange={e => setKind(e.currentTarget.value as FeatureKind | '')}>
        <option value="">All kinds</option>
        {allFeatureKinds.map(k => <option key={k} value={k}>{kindLabel[k]}</option>)}
      </SelectField>
      <RefreshChip updating={load.refreshing} />
    </div>

    {data.items.length === 0
      ? <StageEmptyState framed art={filtered ? 'noMatches' : 'allDone'} title={filtered ? 'Nothing matches' : status === 'all' ? 'No requests yet' : `Nothing in ${filterLabel(status)}`}
          description={filtered ? 'Try another word or kind.' : 'New requests show up here as soon as they are sent.'}
          action={filtered ? <button type="button" className="button button--secondary" onClick={() => { setQuery(''); setKind('') }}>Clear search</button> : undefined} />
      : <RowList title={status === 'all' ? 'All requests' : filterLabel(status)} count={data.items.length}>
        {data.items.map(item => {
          const Icon = kindIcon[item.kind]
          const meta = [item.requester.name, item.committee, kindLabel[item.kind], item.urgency === 'high' ? 'High urgency' : item.urgency === 'low' ? 'Low urgency' : null,
            shortDate(item.updatedAt), item.commentCount ? plural(item.commentCount, 'message') : null].filter(Boolean).join(' · ')
          return <Row key={item.id} to={`${detailPath}/${item.id}`} icon={<Icon size={18} />}
            title={<>{item.urgency === 'high' ? <span className="fr-dot" aria-hidden="true" /> : null}{item.title}{item.imageCount ? <ImageIcon className="fr-has-img" size={14} aria-label={plural(item.imageCount, 'image')} /> : null}</>}
            meta={meta} value={<FeatureStatusPill status={item.status} developer />}
            label={`${item.title}. ${meta}. ${statusLabelForDeveloper[item.status]}`} />
        })}
      </RowList>}
  </div>
}
