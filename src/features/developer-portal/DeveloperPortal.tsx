import { cachedRead, peekRead } from '../../lib/readCache'
import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { PageHeading } from '../../components/Page'
import { SegmentedTabs } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { FeatureRequestsUnavailable, type FeatureRequestSummary, type FeatureRequestsApi } from '../feature-requests/api'
import { DeveloperInbox } from '../feature-requests/DeveloperInbox'
import type { DeveloperHealth, DeveloperInsights, DeveloperPortalApi, DeveloperStatus } from './api'
import { ErrorsPanel } from './Errors'
import { HealthPanel } from './Health'
import { OverviewPanel } from './Overview'
import '../feature-requests/feature-requests.css'
import './developer-portal.css'

/*
 * The developer's one place (/developer): Overview (what needs you now, then statistics), Inbox (every report, idea and
 * question), Errors (grouped by cause) and Health (jobs, delivery, database). The view, filters and open ticket are in
 * the address. Only developers get data: the server answers {developer:false} or 42501 to everyone else.
 */
export const DEVELOPER_PATH = '/developer'
export const DEVELOPER_TICKETS_PATH = '/developer/requests'
type View = 'overview' | 'inbox' | 'errors' | 'health'
const views: View[] = ['overview', 'inbox', 'errors', 'health']

/** One part of the page. data is null when the server function is not deployed yet. */
export type Part<T> = { state: 'loading' } | { state: 'ready'; data: T | null } | { state: 'error' }

/** Loads one part. A failed reload keeps what is already on screen. */
function usePart<T>(load: (() => Promise<T | null>) | null): [Part<T>, () => void] {
  const [part, setPart] = useState<Part<T>>({ state: 'loading' })
  const run = useCallback(() => {
    if (!load) return
    load().then(data => setPart({ state: 'ready', data }), () => setPart(p => p.state === 'ready' ? p : { state: 'error' }))
  }, [load])
  useEffect(() => { run() }, [run])
  return [part, run]
}

export function DeveloperPortal({ api, requests }: { api?: DeveloperPortalApi; requests?: FeatureRequestsApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return <Page><StageEmptyState framed art="noAccess" title="Not available" /></Page>
  if (!api) return <Page><NotYet /></Page>
  return <PortalBody key={context.termId} api={api} requests={requests} termId={context.termId} />
}

function Page({ children, ticket }: { children: ReactNode; ticket?: boolean }) {
  return <div className="dp-page" data-ticket={ticket ? '' : undefined}>
    <PageHeading title="Developer" description="See who is waiting, what is breaking and whether everything is running." />
    {children}
  </div>
}
const NotYet = () => <StageEmptyState framed art="noRequests" title="Not switched on yet" description="Apply the developer portal migration first." />

function PortalBody({ api, requests, termId }: { api: DeveloperPortalApi; requests?: FeatureRequestsApi; termId: string }) {
  const [params, setParams] = useSearchParams()
  const view = views.find(v => v === params.get('view')) ?? 'overview'
  const [status, setStatus] = useState<{ data?: DeveloperStatus; error?: unknown }>(() => ({ data: peekRead<DeveloperStatus>('developer.status', [termId]) }))

  const refresh = useCallback(async () => {
    try { setStatus({ data: await cachedRead('developer.status', [termId], () => api.overview(termId)) }) } catch (error) { setStatus(s => ({ ...s, error })) }
  }, [api, termId])
  useEffect(() => { void refresh() }, [refresh])

  const overview = view === 'overview'
  const loadInsights = useCallback(() => api.insights?.(termId) ?? Promise.resolve(null), [api, termId])
  const loadHealth = useCallback(() => api.health?.(termId) ?? Promise.resolve(null), [api, termId])
  const loadTickets = useCallback(async (): Promise<FeatureRequestSummary[]> => (await requests?.inbox(termId, { status: 'open' }))?.items ?? [], [requests, termId])
  const [insights, reloadInsights] = usePart<DeveloperInsights>(loadInsights)
  const [health, reloadHealth] = usePart<DeveloperHealth>(overview || view === 'health' ? loadHealth : null)
  const [tickets, reloadTickets] = usePart<FeatureRequestSummary[]>(overview ? loadTickets : null)

  // A reply, a status change or a fixed error updates the numbers.
  useEffect(() => { const again = () => void refresh(); window.addEventListener('developer-changed', again); return () => window.removeEventListener('developer-changed', again) }, [refresh])

  const { data, error } = status
  if (data && !data.developer) return <Page><StageEmptyState framed art="noAccess" title="Only the developer sees this"
    description="To report a problem or share an idea, use the report page." action={<Link className="button button--secondary" to="/feature-requests">Report a problem or idea</Link>} /></Page>
  if (!data && error instanceof FeatureRequestsUnavailable) return <Page><NotYet /></Page>

  const o = data?.developer ? data : null
  const label = (text: string, n: number | undefined, words: string) => n ? <>{text}<span className="fr-n tnum" aria-hidden="true">{n}</span><span className="visually-hidden">, {n} {words}</span></> : text
  const newErrors = insights.state === 'ready' && insights.data ? insights.data.errors.newSinceYesterday : 0
  return <Page ticket={view === 'inbox' && !!params.get('ticket')}>
    <SegmentedTabs label="Developer views" value={view} idPrefix="dp" onChange={v => setParams(v === 'overview' ? {} : { view: v })} options={[
      { value: 'overview', label: 'Overview' }, { value: 'inbox', label: label('Inbox', o?.attention, 'waiting for you') },
      { value: 'errors', label: label('Errors', newErrors, 'new since yesterday') }, { value: 'health', label: 'Health' }]} />
    <div role="tabpanel" id={`dp-panel-${view}`} aria-labelledby={`dp-tab-${view}`} className="dp-panel">
      {view === 'inbox' ? <DeveloperInbox api={requests} />
        : view === 'errors' ? <ErrorsPanel api={api} termId={termId} insights={insights.state === 'ready' ? insights.data : null} />
        : view === 'health' ? <HealthPanel health={health} insights={insights} onRetry={() => { reloadHealth(); reloadInsights() }} />
        : o ? <OverviewPanel data={o} tickets={tickets} insights={insights} health={health} onRetry={() => { reloadTickets(); reloadInsights(); reloadHealth() }} />
        : error ? <InlineError title="The overview did not load" onRetry={refresh} />
        : <SectionLoader rows={6} label="Loading the overview" />}
    </div>
  </Page>
}
