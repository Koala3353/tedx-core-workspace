import type { createSupabaseClient } from '../../lib/supabase'
import { FeatureRequestsDenied, FeatureRequestsUnavailable, parseDetail, parseSummary, type FeatureRequestDetail, type FeatureRequestSummary, type FeatureStatus } from '../feature-requests/api'

/**
 * The developer portal (/developer). Server: migration 20261208110000_developer_portal.sql
 * (read_developer_overview, read_client_error_groups, create_bug_from_error) and
 * 20261208140000_error_resolution.sql (set_client_error_resolved, status filter). Tickets themselves use the
 * feature request API (inbox, read, comment, setStatus). read_developer_overview answers {developer:false}
 * for everyone else, so the shell can ask it to decide whether to show the Developer entry.
 */
export type DeveloperOverview = {
  developer: true
  counts: Record<FeatureStatus | 'all', number>
  kinds: { feature: number; bug: number; improvement: number; message: number }
  newThisWeek: number
  /** Tickets whose latest public message is from the requester (not counting new ones). */
  awaitingReply: number
  /** New tickets plus tickets waiting for a reply: the badge count. */
  attention: number
  /** Fixed groups are left out of every number except `fixed`; a group that came back after a fix counts again. */
  errors: { groups: number; active: number; newThisWeek: number; hitsThisWeek: number; fixed: number }
  recent: FeatureRequestSummary[]
}
export type DeveloperStatus = { developer: false } | DeveloperOverview

export type ErrorGroup = {
  fingerprint: string; kind: 'error' | 'rejection' | 'render' | 'command'; message: string; route: string
  stack: string | null; build: string | null; browser: string | null
  hits: number; people: number; firstSeen: string; lastSeen: string; isNew: boolean
  ticket: { id: string; status: FeatureStatus } | null
  /** open: never fixed. fixed: marked fixed and not seen since. reopened: seen again after it was marked fixed. */
  status: ErrorStatus
  resolvedAt: string | null; resolvedNote: string | null; resolvedBy: string | null
}
export type ErrorStatus = 'open' | 'fixed' | 'reopened'
export type ErrorWindow = '7d' | '30d' | 'all'
/** 'open' covers open and reopened groups. */
export type ErrorFilter = 'open' | 'fixed' | 'all'
export type ErrorGroups = { total: number; items: ErrorGroup[]; counts: Record<ErrorFilter, number> | null }

export interface DeveloperPortalApi {
  overview(termId: string): Promise<DeveloperStatus>
  errors(termId: string, filters?: { search?: string | null; window?: ErrorWindow; status?: ErrorFilter }): Promise<ErrorGroups>
  /** Marks an error group fixed (with an optional note), or clears that so it is open again. Server: migration 20261208140000. */
  setResolved(termId: string, fingerprint: string, resolved: boolean, note?: string | null): Promise<ErrorGroup>
  /** One bug ticket per error group; asking again returns the same ticket. */
  bugFromError(termId: string, fingerprint: string, key: string): Promise<FeatureRequestDetail>
}

const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const n = (v: unknown) => (Number.isSafeInteger(v) && (v as number) >= 0 ? v as number : 0)
const str = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const statuses: readonly FeatureStatus[] = ['new', 'planned', 'in_progress', 'done', 'declined', 'needs_info', 'on_hold']
const errorKinds = ['error', 'rejection', 'render', 'command'] as const
const errorStatuses: readonly ErrorStatus[] = ['open', 'fixed', 'reopened']

export function parseOverview(v: unknown): DeveloperStatus | null {
  if (!obj(v)) return null
  if (v.developer !== true) return { developer: false }
  if (!obj(v.counts) || !obj(v.kinds) || !obj(v.errors)) return null
  const counts = { all: n(v.counts.all) } as DeveloperOverview['counts']
  for (const s of statuses) counts[s] = n(v.counts[s])
  const recent = Array.isArray(v.recent) ? v.recent.map(parseSummary).filter((x): x is FeatureRequestSummary => !!x) : []
  return {
    developer: true, counts,
    kinds: { feature: n(v.kinds.feature), bug: n(v.kinds.bug), improvement: n(v.kinds.improvement), message: n(v.kinds.message) },
    newThisWeek: n(v.newThisWeek), awaitingReply: n(v.awaitingReply), attention: n(v.attention),
    errors: { groups: n(v.errors.groups), active: n(v.errors.active), newThisWeek: n(v.errors.newThisWeek), hitsThisWeek: n(v.errors.hitsThisWeek), fixed: n(v.errors.fixed) },
    recent,
  }
}

export function parseGroup(v: unknown): ErrorGroup | null {
  if (!obj(v) || typeof v.fingerprint !== 'string' || !/^[a-f0-9]{64}$/.test(v.fingerprint) || typeof v.message !== 'string'
    || typeof v.route !== 'string' || !(errorKinds as readonly unknown[]).includes(v.kind) || typeof v.firstSeen !== 'string' || typeof v.lastSeen !== 'string') return null
  const ticket = obj(v.ticket) && typeof v.ticket.id === 'string' && (statuses as readonly unknown[]).includes(v.ticket.status)
    ? { id: v.ticket.id, status: v.ticket.status as FeatureStatus } : null
  return {
    fingerprint: v.fingerprint, kind: v.kind as ErrorGroup['kind'], message: v.message, route: v.route,
    stack: str(v.stack), build: str(v.build), browser: str(v.browser), hits: n(v.hits), people: n(v.people),
    firstSeen: v.firstSeen, lastSeen: v.lastSeen, isNew: v.isNew === true, ticket,
    // Before migration 20261208140000 the server sends no status: every group is open.
    status: (errorStatuses as readonly unknown[]).includes(v.status) ? v.status as ErrorStatus : 'open',
    resolvedAt: str(v.resolvedAt), resolvedNote: str(v.resolvedNote), resolvedBy: obj(v.resolvedBy) ? str(v.resolvedBy.name) : null,
  }
}

export function parseErrors(v: unknown): ErrorGroups | null {
  if (!obj(v) || !Array.isArray(v.items)) return null
  const items = v.items.map(parseGroup)
  if (items.some(x => !x)) return null
  const counts = obj(v.counts) ? { open: n(v.counts.open), fixed: n(v.counts.fixed), all: n(v.counts.all) } : null
  return { total: n(v.total), items: items as ErrorGroup[], counts }
}

type RpcError = { code?: string; message?: string } | null
type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: RpcError }>

function failure(error: NonNullable<RpcError>): Error {
  if (error.code === 'PGRST202' || error.code === '42883' || error.code === '42P01') return new FeatureRequestsUnavailable('The developer portal is not switched on yet.')
  if (error.code === '42501') return new FeatureRequestsDenied('Only the developer can open this.')
  return new Error('That did not load. Check your connection and try again.')
}

export function createDeveloperPortalApi(ready: ReturnType<typeof createSupabaseClient> | Promise<null>): DeveloperPortalApi {
  async function call<T>(name: string, args: Record<string, unknown>, parse: (v: unknown) => T | null): Promise<T> {
    const c = await ready
    if (!c) throw new FeatureRequestsUnavailable('The workspace connection is unavailable.')
    const { data, error } = await (c.rpc.bind(c) as unknown as Rpc)(name, args)
    if (error) throw failure(error)
    const parsed = parse(data)
    if (!parsed) throw new Error('That did not load. Check your connection and try again.')
    return parsed
  }
  return {
    overview: termId => call('read_developer_overview', { p_term_id: termId }, parseOverview),
    errors: (termId, filters = {}) => call('read_client_error_groups', {
      p_term_id: termId, p_search: filters.search?.trim() || null, p_window: filters.window ?? '7d',
      // Sent only when not the default, so the portal still loads before migration 20261208140000 is applied.
      ...(filters.status && filters.status !== 'open' ? { p_status: filters.status } : {}),
    }, parseErrors),
    setResolved: (termId, fingerprint, resolved, note = null) => call('set_client_error_resolved', {
      p_term_id: termId, p_fingerprint: fingerprint, p_resolved: resolved, p_note: note?.trim() || null,
    }, parseGroup),
    bugFromError: (termId, fingerprint, key) => call('create_bug_from_error', { p_term_id: termId, p_fingerprint: fingerprint, p_key: key }, parseDetail),
  }
}
