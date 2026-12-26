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
  /** Statistics. Null until migration 20261227130000 is applied. */
  insights?(termId: string): Promise<DeveloperInsights | null>
  /** Jobs, database and slow calls. Null until migration 20261227130000 is applied. */
  health?(termId: string): Promise<DeveloperHealth | null>
}

export type Channel = 'email' | 'device' | 'telegram'
export type DeveloperInsights = {
  tickets: {
    weeks: { week: string; in: number; closed: number }[]
    /** Middle value over tickets sent in the last 90 days, in hours. */
    firstReplyHours: number | null; firstReplyCount: number; closeHours: number | null; closeCount: number
    areas: { area: string; open: number; closed: number }[]
    waiting: { id: string; since: string }[]
  }
  errors: { newSinceYesterday: number; people: number; days: { day: string; hits: number; people: number }[]; top: { fingerprint: string; message: string; route: string; hits: number; people: number }[] }
  activity: { days: { day: string; people: number }[]; people: number; peopleThisWeek: number }
  delivery: { channel: Channel; sent: number; failed: number; waiting: number; skipped: number }[]
}
/** Each part is null when this database could not answer it. */
export type DeveloperHealth = {
  at: string
  scheduled: { name: string; schedule: string; active: boolean; lastRun: string | null; status: string | null; ms: number | null; runsToday: number; failedToday: number }[] | null
  workers: { key: 'email' | 'telegram' | 'report'; lastRun: string | null }[] | null
  database: { bytes: number; connections: number; maxConnections: number; cacheHit: number | null } | null
  tables: { table: string; bytes: number; rows: number }[] | null
  slow: { name: string; calls: number; meanMs: number; maxMs: number }[] | null
  slowSince: string | null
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

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) && v >= 0 ? v : 0)
const maybeNum = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const rows = <T>(v: unknown, map: (r: Record<string, unknown>) => T): T[] => (Array.isArray(v) ? v.filter(obj).map(map) : [])
const maybeRows = <T>(v: unknown, map: (r: Record<string, unknown>) => T): T[] | null => (Array.isArray(v) ? rows(v, map) : null)
const txt = (v: unknown) => (typeof v === 'string' ? v : '')

export function parseInsights(v: unknown): DeveloperInsights | null {
  if (!obj(v) || !obj(v.tickets) || !obj(v.errors) || !obj(v.activity)) return null
  const { tickets: t, errors: e, activity: a } = v
  return {
    tickets: {
      weeks: rows(t.weeks, r => ({ week: txt(r.week), in: num(r.in), closed: num(r.closed) })),
      firstReplyHours: maybeNum(t.firstReplyHours), firstReplyCount: num(t.firstReplyCount), closeHours: maybeNum(t.closeHours), closeCount: num(t.closeCount),
      areas: rows(t.areas, r => ({ area: txt(r.area), open: num(r.open), closed: num(r.closed) })),
      waiting: rows(t.waiting, r => ({ id: txt(r.id), since: txt(r.since) })),
    },
    errors: { newSinceYesterday: num(e.newSinceYesterday), people: num(e.people), days: rows(e.days, r => ({ day: txt(r.day), hits: num(r.hits), people: num(r.people) })),
      top: rows(e.top, r => ({ fingerprint: txt(r.fingerprint), message: txt(r.message), route: txt(r.route), hits: num(r.hits), people: num(r.people) })) },
    activity: { days: rows(a.days, r => ({ day: txt(r.day), people: num(r.people) })), people: num(a.people), peopleThisWeek: num(a.peopleThisWeek) },
    delivery: rows(v.delivery, r => ({ channel: txt(r.channel) as Channel, sent: num(r.sent), failed: num(r.failed), waiting: num(r.waiting), skipped: num(r.skipped) }))
      .filter(r => ['email', 'device', 'telegram'].includes(r.channel)),
  }
}

export function parseHealth(v: unknown): DeveloperHealth | null {
  if (!obj(v) || typeof v.at !== 'string') return null
  return {
    at: v.at,
    scheduled: maybeRows(v.scheduled, r => ({ name: txt(r.name), schedule: txt(r.schedule), active: r.active !== false, lastRun: str(r.lastRun), status: str(r.status), ms: maybeNum(r.ms), runsToday: num(r.runsToday), failedToday: num(r.failedToday) })),
    workers: maybeRows(v.workers, r => ({ key: txt(r.key) as 'email', lastRun: str(r.lastRun) }))?.filter(r => ['email', 'telegram', 'report'].includes(r.key)) ?? null,
    database: obj(v.database) ? { bytes: num(v.database.bytes), connections: num(v.database.connections), maxConnections: num(v.database.maxConnections), cacheHit: maybeNum(v.database.cacheHit) } : null,
    tables: maybeRows(v.tables, r => ({ table: txt(r.table), bytes: num(r.bytes), rows: num(r.rows) })),
    slow: maybeRows(v.slow, r => ({ name: txt(r.name), calls: num(r.calls), meanMs: num(r.meanMs), maxMs: num(r.maxMs) })),
    slowSince: str(v.slowSince),
  }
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
  /** Null when the function is not there yet, so the page can hide that part. */
  const optional = async <T>(name: string, termId: string, parse: (v: unknown) => T | null): Promise<T | null> => {
    try { return await call(name, { p_term_id: termId }, parse) } catch (error) { if (error instanceof FeatureRequestsUnavailable) return null; throw error }
  }
  return {
    insights: termId => optional('read_developer_insights', termId, parseInsights),
    health: termId => optional('read_developer_health', termId, parseHealth),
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
