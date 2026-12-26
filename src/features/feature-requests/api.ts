import type { createSupabaseClient } from '../../lib/supabase'
import { parseDiagnostics, type Diagnostics } from '../../lib/diagnostics'

/**
 * "Request a feature": feature requests, bug reports (with screenshots) and improvements sent to the
 * workspace developer. Server: migration 20261207130000_feature_requests.sql (public.read_my_feature_requests,
 * create_feature_request, read_feature_request, add_feature_request_comment, set_feature_request_status,
 * read_feature_request_inbox) and the private Storage bucket feature-request-images. Every permission is
 * checked on the server; the UI only hides what a person cannot do.
 */
/** 'message': a question or message (picked here since 20261208160000; older ones came from the developer-message email). */
export type FeatureKind = 'feature' | 'bug' | 'improvement' | 'message'
export type FeatureUrgency = 'low' | 'normal' | 'high'
export type FeatureStatus = 'new' | 'planned' | 'in_progress' | 'done' | 'declined' | 'needs_info' | 'on_hold'
/** Kinds a person picks when sending a request. */
export const featureKinds: readonly FeatureKind[] = ['bug', 'feature', 'improvement', 'message']
/** Every kind a ticket can have, for the developer's filters. */
export const allFeatureKinds: readonly FeatureKind[] = ['bug', 'feature', 'improvement', 'message']
export const featureUrgencies: readonly FeatureUrgency[] = ['low', 'normal', 'high']
export const featureStatuses: readonly FeatureStatus[] = ['new', 'needs_info', 'planned', 'in_progress', 'on_hold', 'done', 'declined']
/** Groups: open is anything not done or declined; closed (old requests) is done or declined. */
export type FeatureStatusGroup = 'open' | 'closed'

export type FeaturePerson = { id: string; name: string; developer: boolean }
export type FeatureImage = { id: string; path: string; mimeType: string; sizeBytes: number; width: number | null; height: number | null; createdAt: string }
export type FeatureRequestSummary = {
  id: string; termId: string; kind: FeatureKind; title: string; area: string | null; urgency: FeatureUrgency; status: FeatureStatus
  createdAt: string; updatedAt: string; version: number
  requester: FeaturePerson; committee: string | null
  commentCount: number; imageCount: number
  /** Whether the latest public message came from the developer (null when there are none). */
  lastReplyFromDeveloper: boolean | null
  /** Where it came from: the request form, Message the developer, or an error group. */
  source: 'portal' | 'message' | 'error'
  /** The error group a bug ticket was made from (developers only). */
  errorFingerprint: string | null
}
export type FeatureComment = { id: string; body: string; internal: boolean; createdAt: string; author: FeaturePerson; images: FeatureImage[] }
export type FeatureEvent = { id: string; from: FeatureStatus | null; to: FeatureStatus; note: string | null; createdAt: string; by: FeaturePerson }
export type FeatureBugDetails = { expected: string | null; steps: string | null; device: string | null; pageUrl: string | null }
export type FeatureRequestDetail = FeatureRequestSummary & {
  details: string; linkUrl: string | null; bug: FeatureBugDetails | null; images: FeatureImage[]
  /** Technical details sent with it (20261208210000). Only the requester and developers can read a ticket. */
  diagnostics: Diagnostics | null
  /** memberId: the caller, to tell their own messages apart. */
  viewer: { developer: boolean; requester: boolean; memberId: string | null }
  comments: FeatureComment[]; events: FeatureEvent[]
}
export type MyFeatureRequests = { canSubmit: boolean; developer: boolean; developerName: string | null; items: FeatureRequestSummary[] }
export type FeatureInboxCounts = Record<FeatureStatus | FeatureStatusGroup | 'all', number>
export type FeatureInbox = { counts: FeatureInboxCounts; items: FeatureRequestSummary[] }
export type FeatureInboxFilters = { status?: FeatureStatus | FeatureStatusGroup | null; kind?: FeatureKind | null; search?: string | null }

/** An image already in Storage, ready to attach. */
export type UploadedImage = { path: string; width: number | null; height: number | null }
/** An image prepared in the browser (see images.ts). */
export type PreparedImage = { blob: Blob; mimeType: string; extension: string; width: number | null; height: number | null }

export type NewFeatureRequest = {
  termId: string
  /** Random id chosen up front: it becomes the request id and the image folder, and makes retries safe. */
  key: string
  kind: FeatureKind; title: string; details: string; area: string | null; urgency: FeatureUrgency; linkUrl: string | null
  bug: FeatureBugDetails | null
  images: UploadedImage[]
  /** Device basics and, if the person kept them, recent logs (src/lib/diagnostics.ts). */
  diagnostics?: Diagnostics | null
}
export type NewFeatureComment = { requestId: string; key: string; body: string; internal: boolean; images: UploadedImage[] }

export interface FeatureRequestsApi {
  mine(termId: string): Promise<MyFeatureRequests>
  create(input: NewFeatureRequest): Promise<FeatureRequestDetail>
  read(requestId: string): Promise<FeatureRequestDetail>
  comment(input: NewFeatureComment): Promise<FeatureRequestDetail>
  /** Developers only. */
  setStatus(input: { requestId: string; status: FeatureStatus; version: number; note: string | null }): Promise<FeatureRequestDetail>
  /** Developers only. */
  inbox(termId: string, filters?: FeatureInboxFilters): Promise<FeatureInbox>
  /** Uploads one prepared image into the request's folder (the request may not exist yet). */
  uploadImage(termId: string, requestId: string, image: PreparedImage): Promise<UploadedImage>
  /** Signed URLs (one hour) for images the caller may see. Missing entries could not be signed. */
  imageUrls(paths: string[]): Promise<Record<string, string>>
  /** Status notes on the caller's own reports and what they have not opened. Null before migration 20261227130000. */
  updates?(termId: string): Promise<ReportUpdates | null>
  /** Marks the caller's own notifications about a report as read. Best effort: never throws. */
  markRead?(termId: string, notificationIds: string[]): Promise<void>
}

export type ReportUpdates = {
  /** Latest note the developer left with the current status, by report id (the reason a report was not taken on, for example). */
  notes: Record<string, string>
  /** Unread notification ids by report id. */
  unread: Record<string, string[]>
}

/** The server functions are not deployed yet. */
export class FeatureRequestsUnavailable extends Error {}
/** Not allowed (not a core member of the term; not the requester; not a developer). */
export class FeatureRequestsDenied extends Error {}
/** Someone changed it first. */
export class FeatureRequestsConflict extends Error {}
/** The server refused the content (too long, bad link, image missing). */
export class FeatureRequestsInvalid extends Error {}
/** Too many requests in the last hour. */
export class FeatureRequestsLimited extends Error {}

export const FEATURE_IMAGE_BUCKET = 'feature-request-images'

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const id = (v: unknown): v is string => typeof v === 'string' && uuid.test(v)
const text = (v: unknown): v is string => typeof v === 'string'
const maybeText = (v: unknown): string | null => (typeof v === 'string' && v.length > 0 ? v : null)
const count = (v: unknown): number => (Number.isSafeInteger(v) && (v as number) >= 0 ? v as number : 0)
const maybeInt = (v: unknown): number | null => (Number.isSafeInteger(v) && (v as number) > 0 ? v as number : null)
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => typeof v === 'string' && (list as readonly string[]).includes(v)

function person(v: unknown): FeaturePerson | null {
  if (!obj(v) || !id(v.id) || !text(v.name)) return null
  return { id: v.id, name: v.name, developer: v.developer === true }
}

function image(v: unknown): FeatureImage | null {
  if (!obj(v) || !id(v.id) || !text(v.path) || !text(v.mimeType) || !text(v.createdAt)) return null
  return { id: v.id, path: v.path, mimeType: v.mimeType, sizeBytes: count(v.sizeBytes), width: maybeInt(v.width), height: maybeInt(v.height), createdAt: v.createdAt }
}

function images(v: unknown): FeatureImage[] {
  return Array.isArray(v) ? v.map(image).filter((x): x is FeatureImage => !!x) : []
}

export function parseSummary(v: unknown): FeatureRequestSummary | null {
  if (!obj(v) || !id(v.id) || !id(v.termId) || !oneOf(allFeatureKinds, v.kind) || !text(v.title) || !oneOf(featureUrgencies, v.urgency)
    || !oneOf(featureStatuses, v.status) || !text(v.createdAt) || !text(v.updatedAt)) return null
  const requester = person(v.requester)
  if (!requester) return null
  return {
    id: v.id, termId: v.termId, kind: v.kind, title: v.title, area: maybeText(v.area), urgency: v.urgency, status: v.status,
    createdAt: v.createdAt, updatedAt: v.updatedAt, version: maybeInt(v.version) ?? 1,
    requester, committee: maybeText(v.committee), commentCount: count(v.commentCount), imageCount: count(v.imageCount),
    lastReplyFromDeveloper: typeof v.lastReplyFromDeveloper === 'boolean' ? v.lastReplyFromDeveloper : null,
    source: v.source === 'message' || v.source === 'error' ? v.source : 'portal',
    errorFingerprint: typeof v.errorFingerprint === 'string' && /^[a-f0-9]{64}$/.test(v.errorFingerprint) ? v.errorFingerprint : null,
  }
}

export function parseDetail(v: unknown): FeatureRequestDetail | null {
  const summary = parseSummary(v)
  if (!summary || !obj(v) || !text(v.details) || !Array.isArray(v.comments) || !Array.isArray(v.events)) return null
  const comments: FeatureComment[] = []
  for (const c of v.comments) {
    const author = obj(c) ? person(c.author) : null
    if (!obj(c) || !id(c.id) || !text(c.body) || !text(c.createdAt) || !author) return null
    comments.push({ id: c.id, body: c.body, internal: c.internal === true, createdAt: c.createdAt, author, images: images(c.images) })
  }
  const events: FeatureEvent[] = []
  for (const e of v.events) {
    const by = obj(e) ? person(e.by) : null
    if (!obj(e) || !id(e.id) || !oneOf(featureStatuses, e.to) || !text(e.createdAt) || !by) return null
    events.push({ id: e.id, from: oneOf(featureStatuses, e.from) ? e.from : null, to: e.to, note: maybeText(e.note), createdAt: e.createdAt, by })
  }
  const bug = obj(v.bug) ? { expected: maybeText(v.bug.expected), steps: maybeText(v.bug.steps), device: maybeText(v.bug.device), pageUrl: maybeText(v.bug.pageUrl) } : null
  const viewer = obj(v.viewer)
    ? { developer: v.viewer.developer === true, requester: v.viewer.requester === true, memberId: id(v.viewer.memberId) ? v.viewer.memberId : null }
    : { developer: false, requester: false, memberId: null }
  return { ...summary, details: v.details, linkUrl: maybeText(v.linkUrl), bug, images: images(v.images), diagnostics: parseDiagnostics(v.diagnostics), viewer, comments, events }
}

export function parseMine(v: unknown): MyFeatureRequests | null {
  if (!obj(v) || !Array.isArray(v.items)) return null
  const items = v.items.map(parseSummary)
  if (items.some(x => !x)) return null
  return { canSubmit: v.canSubmit === true, developer: v.developer === true, developerName: maybeText(v.developerName), items: items as FeatureRequestSummary[] }
}

export function parseUpdates(v: unknown): ReportUpdates | null {
  if (!obj(v) || !Array.isArray(v.reports) || !Array.isArray(v.unread)) return null
  const out: ReportUpdates = { notes: {}, unread: {} }
  for (const r of v.reports) if (obj(r) && id(r.id) && maybeText(r.note)) out.notes[r.id] = r.note as string
  for (const u of v.unread) if (obj(u) && id(u.id) && Array.isArray(u.notifications)) out.unread[u.id] = u.notifications.filter(id)
  return out
}

export function parseInbox(v: unknown): FeatureInbox | null {
  if (!obj(v) || !obj(v.counts) || !Array.isArray(v.items)) return null
  const items = v.items.map(parseSummary)
  if (items.some(x => !x)) return null
  const c = v.counts
  const counts = { all: count(c.all) } as FeatureInboxCounts
  for (const s of featureStatuses) counts[s] = count(c[s])
  counts.open = count(c.open); counts.closed = count(c.closed)
  return { counts, items: items as FeatureRequestSummary[] }
}

type RpcError = { code?: string; message?: string } | null
type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: RpcError }>

function failure(error: NonNullable<RpcError>): Error {
  if (error.code === 'PGRST202' || error.code === '42883' || error.code === '42P01') return new FeatureRequestsUnavailable('Feature requests are not switched on yet.')
  if (error.code === '42501') return new FeatureRequestsDenied('You do not have access to this.')
  // lib/supabase.ts hands PT409 on as 40001; both mean the same here.
  if (error.code === '40001' || error.code === 'PT409') return new FeatureRequestsConflict('Someone changed this first. Refresh to see the latest.')
  if (error.code === '22023') return new FeatureRequestsInvalid('Something in the form was not accepted. Check it and try again.')
  if (error.message === 'feature_request_limit') return new FeatureRequestsLimited('You have sent a lot of requests in the last hour. Try again later.')
  return new Error('That did not go through. Check your connection and try again.')
}

/** Mirrors the server's path rule: <term_id>/<request_id>/<random>.<ext>. */
export function imagePath(termId: string, requestId: string, extension: string): string {
  const name = (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(36).slice(2, 12)}`)
  return `${termId}/${requestId}/${name}.${extension}`
}

export function createFeatureRequestsApi(ready: ReturnType<typeof createSupabaseClient> | Promise<null>): FeatureRequestsApi {
  async function client() {
    const c = await ready
    if (!c) throw new FeatureRequestsUnavailable('The workspace connection is unavailable.')
    return c
  }
  async function call<T>(name: string, args: Record<string, unknown>, parse: (v: unknown) => T | null): Promise<T> {
    const c = await client()
    const rpc = c.rpc.bind(c) as unknown as Rpc
    const { data, error } = await rpc(name, args)
    if (error) throw failure(error)
    const parsed = parse(data)
    if (!parsed) throw new Error('That did not load. Check your connection and try again.')
    return parsed
  }
  return {
    mine: termId => call('read_my_feature_requests', { p_term_id: termId }, parseMine),
    async create(input) {
      const args: Record<string, unknown> = {
        p_term_id: input.termId, p_kind: input.kind, p_title: input.title, p_details: input.details, p_area: input.area,
        p_urgency: input.urgency, p_link_url: input.linkUrl, p_key: input.key, p_bug: input.kind === 'bug' || input.kind === 'message' ? input.bug : null,
        p_images: input.images,
      }
      if (!input.diagnostics) return call('create_feature_request', args, parseDetail)
      try {
        return await call('create_feature_request', { ...args, p_diagnostics: input.diagnostics }, parseDetail)
      } catch (error) {
        // The server is older than 20261208210000 (no p_diagnostics): send without the technical details.
        if (error instanceof FeatureRequestsUnavailable) return call('create_feature_request', args, parseDetail)
        throw error
      }
    },
    read: requestId => call('read_feature_request', { p_request_id: requestId }, parseDetail),
    comment: input => call('add_feature_request_comment', {
      p_request_id: input.requestId, p_body: input.body, p_internal: input.internal, p_key: input.key, p_images: input.images,
    }, parseDetail),
    setStatus: input => call('set_feature_request_status', {
      p_request_id: input.requestId, p_status: input.status, p_version: input.version, p_note: input.note,
    }, parseDetail),
    inbox: (termId, filters = {}) => call('read_feature_request_inbox', {
      p_term_id: termId, p_status: filters.status ?? null, p_kind: filters.kind ?? null, p_search: filters.search?.trim() || null,
    }, parseInbox),
    async uploadImage(termId, requestId, prepared) {
      const c = await client()
      const path = imagePath(termId, requestId, prepared.extension)
      const { error } = await c.storage.from(FEATURE_IMAGE_BUCKET).upload(path, prepared.blob, { contentType: prepared.mimeType, upsert: false, cacheControl: '3600' })
      if (error) {
        const status = Number((error as { statusCode?: unknown }).statusCode)
        if (status === 403 || status === 401) throw new FeatureRequestsDenied('You cannot add images here.')
        if (status === 413) throw new FeatureRequestsInvalid('That image is too large. Images can be up to 10 MB.')
        throw new Error('An image did not upload. Check your connection and try again.')
      }
      return { path, width: prepared.width, height: prepared.height }
    },
    async imageUrls(paths) {
      if (paths.length === 0) return {}
      const c = await client()
      const { data, error } = await c.storage.from(FEATURE_IMAGE_BUCKET).createSignedUrls(paths, 3600)
      if (error || !data) return {}
      const out: Record<string, string> = {}
      for (const row of data) if (row.path && row.signedUrl && !row.error) out[row.path] = row.signedUrl
      return out
    },
    async updates(termId) {
      try { return await call('read_my_report_updates', { p_term_id: termId }, parseUpdates) } catch { return null }
    },
    async markRead(termId, notificationIds) {
      if (!notificationIds.length) return
      try {
        const c = await client()
        const { error } = await (c.rpc.bind(c) as unknown as Rpc)('set_notifications_read', { p_term_id: termId, p_read: true, p_ids: notificationIds, p_request_id: crypto.randomUUID() })
        if (!error) window.dispatchEvent(new Event('notifications-changed'))
      } catch { /* The bell keeps its mark, and nothing else is lost. */ }
    },
  }
}
