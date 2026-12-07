// TEDxAssist (https://tedxassist.ai, Composium.ai) web client protocol, replicated from its public
// script.js and sse.js (read 2026-12-07). Unofficial: it can change without notice.
//
//  1. GET /                    sets an HttpOnly `sessionID` visitor cookie (90 days). No login.
//  2. GET /api/policies/required  lists the Privacy Notice and Terms of Use. Surface "notice": the web
//     client records an acceptance (consent_method "send_action") on the first send but never gates the
//     send on it. Chat works without it, so we only record it when TEDX_ASSIST_RECORD_CONSENT=1.
//  3. POST /api/chat           multipart form, one field `payload` = JSON of
//     { messages: JSON.stringify([{role,content}]) (last entries, <= 30000 chars), model: "default",
//       brevity: 3, expertise: 3, infobooth: "", accesstoken: "", userID: null, userlocation: "unknown",
//       userchoice: "", temporary: bool, client_request_id: uuid, test_mode: false }
//     Response: text/event-stream. Events: start, session, websearch (JSON string, progress notes),
//     images, citations (JSON [{idx,url,title,...}]), qr ({id}), unnamed messages (JSON string token),
//     canonical (JSON string, the final repaired text), stats (cost line), rfi, crisis_help, end.
//  4. POST /api/chat/abort     {client_request_id, reason} (the web client uses sendBeacon).

export const ORIGIN = 'https://tedxassist.ai'
const USER_AGENT = 'Mozilla/5.0 (compatible; TEDxWorkspace/1.0)'
const MAX_QUERY_LENGTH = 30000
const SESSION_TTL_MS = 12 * 60 * 60 * 1000

export type Turn = { role: 'user' | 'assistant'; content: string }
export type Source = { title: string; url: string }
export type UpstreamEvent =
  | { type: 'status'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'sources'; sources: Source[] }
  | { type: 'final'; text: string }
  | { type: 'done' }

export class UpstreamError extends Error {
  readonly code: 'auth' | 'busy' | 'unavailable' | 'timeout'
  readonly retryAfter?: number
  constructor(code: UpstreamError['code'], retryAfter?: number) { super(code); this.name = 'UpstreamError'; this.code = code; this.retryAfter = retryAfter }
}

/** Mirrors the web client's getLastEntries: newest first until the cap; older answers lose their footer. */
export function lastEntries(turns: Turn[], maxLength = MAX_QUERY_LENGTH): Turn[] {
  const out: Turn[] = []
  let total = 0, seenAnswer = false
  for (let i = turns.length - 1; i >= 0; i--) {
    let { content } = turns[i]
    const { role } = turns[i]
    if (role === 'assistant') {
      if (seenAnswer) { const cut = content.indexOf('---'); if (cut !== -1) content = content.slice(0, cut) }
      content = content.replace(/^(Researched for \d+ seconds\.\s*)+/, '')
      seenAnswer = true
    }
    const size = JSON.stringify({ role, content }).length
    if (total + size > maxLength) break
    total += size
    out.unshift({ role, content })
  }
  return out
}

export function chatPayload(turns: Turn[], requestId: string): string {
  return JSON.stringify({
    messages: JSON.stringify(lastEntries(turns)),
    model: 'default', brevity: 3, expertise: 3, infobooth: '', accesstoken: '', userID: null,
    userlocation: 'unknown', userchoice: '', temporary: true, client_request_id: requestId, test_mode: false,
  })
}

/** Splits an SSE byte stream into {event, data} records (data lines joined by \n). */
export async function* readSse(body: ReadableStream<Uint8Array>): AsyncGenerator<{ event: string; data: string }> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = '', event = '', data: string[] = []
  try {
    for (;;) {
      const { value, done } = await reader.read()
      if (done) { buffer += decoder.decode(); if (buffer && !buffer.endsWith('\n')) buffer += '\n'; }
      else buffer += decoder.decode(value, { stream: true })
      let nl: number
      while ((nl = buffer.search(/\r?\n|\r/)) !== -1) {
        const line = buffer.slice(0, nl)
        buffer = buffer.slice(nl + (buffer[nl] === '\r' && buffer[nl + 1] === '\n' ? 2 : 1))
        if (line === '') {
          if (data.length || event) yield { event: event || 'message', data: data.join('\n') }
          event = ''; data = []
        } else if (line.startsWith(':')) continue
        else {
          const colon = line.indexOf(':')
          const field = colon === -1 ? line : line.slice(0, colon)
          const val = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
          if (field === 'event') event = val
          else if (field === 'data') data.push(val)
        }
      }
      if (done) break
    }
    if (data.length) yield { event: event || 'message', data: data.join('\n') }
  } finally { reader.releaseLock() }
}

const jsonString = (raw: string): string | null => { try { const v = JSON.parse(raw); return typeof v === 'string' ? v : null } catch { return null } }

/** Only plain https links; the text fragment (#:~:text=) is dropped so the same page lists once. */
export function cleanUrl(raw: unknown): string | null {
  if (typeof raw !== 'string' || raw.length > 2000) return null
  try {
    const url = new URL(raw)
    if (url.protocol !== 'https:' && url.protocol !== 'http:') return null
    if (url.hash.startsWith('#:~:')) url.hash = ''
    return url.toString()
  } catch { return null }
}

export function parseCitations(raw: string): Source[] {
  let list: unknown
  try { list = JSON.parse(raw) } catch { return [] }
  if (!Array.isArray(list)) return []
  const seen = new Set<string>(), out: Source[] = []
  for (const item of list) {
    if (!item || typeof item !== 'object') continue
    const c = item as Record<string, unknown>
    const url = cleanUrl(c.url)
    if (!url || seen.has(url)) continue
    seen.add(url)
    const title = typeof c.title === 'string' && c.title.trim() ? c.title.trim().slice(0, 200) : new URL(url).hostname
    out.push({ title, url })
    if (out.length >= 12) break
  }
  return out
}

/** Maps one upstream SSE record to what the browser needs. Session ids, costs and row ids are dropped. */
export function translate(record: { event: string; data: string }): UpstreamEvent | null {
  switch (record.event) {
    case 'message': { const text = jsonString(record.data); return text ? { type: 'delta', text } : null }
    case 'websearch': { const text = jsonString(record.data)?.trim(); return text ? { type: 'status', text: text.slice(0, 200) } : null }
    case 'citations': { const sources = parseCitations(record.data); return sources.length ? { type: 'sources', sources } : null }
    case 'canonical': { const text = jsonString(record.data); return text ? { type: 'final', text } : null }
    case 'end': return { type: 'done' }
    default: return null
  }
}

type Fetch = typeof fetch
type Session = { cookie: string; at: number }

export type UpstreamOptions = { fetch?: Fetch; recordConsent?: boolean; now?: () => number }

/** One per function instance: holds the anonymous visitor cookie and refreshes it when it lapses. */
export function createUpstream(options: UpstreamOptions = {}) {
  const doFetch: Fetch = options.fetch ?? fetch
  const now = options.now ?? Date.now
  let session: Session | null = null
  let pending: Promise<Session> | null = null
  const anonymousId = crypto.randomUUID()

  const baseHeaders = (cookie?: string): Record<string, string> => ({
    'User-Agent': USER_AGENT, 'Origin': ORIGIN, 'Referer': ORIGIN + '/', 'Accept-Language': 'en',
    ...(cookie ? { Cookie: cookie } : {}),
  })

  function cookiesFrom(response: Response): string[] {
    const headers = response.headers as Headers & { getSetCookie?: () => string[] }
    const all = headers.getSetCookie?.() ?? (response.headers.get('set-cookie') ? [response.headers.get('set-cookie') as string] : [])
    return all.map(c => c.split(';')[0].trim()).filter(c => /^[A-Za-z0-9_.-]+=[^;\s]+$/.test(c))
  }

  async function recordConsent(cookie: string): Promise<string> {
    const jar = new Map(cookie.split('; ').map(c => [c.split('=')[0], c] as const))
    const required = await doFetch(`${ORIGIN}/api/policies/required?anonymous_id=${anonymousId}`, {
      headers: baseHeaders(cookie), redirect: 'error', signal: AbortSignal.timeout(10000) })
    if (!required.ok) return cookie
    const body = await required.json().catch(() => null) as { policies?: Array<Record<string, unknown>> } | null
    for (const policy of body?.policies ?? []) {
      if (!policy || policy.accepted || typeof policy.id !== 'string' || typeof policy.hash !== 'string') continue
      const response = await doFetch(`${ORIGIN}/api/consent/policy-acceptance`, {
        method: 'POST', redirect: 'error', signal: AbortSignal.timeout(10000),
        headers: { ...baseHeaders(cookie), 'Content-Type': 'application/json' },
        body: JSON.stringify({ policy_document_id: policy.id, document_hash: policy.hash, document_text: typeof policy.content === 'string' ? policy.content : '',
          consent_method: 'send_action', anonymous_id: anonymousId }),
      })
      for (const c of cookiesFrom(response)) jar.set(c.split('=')[0], c)
    }
    return [...jar.values()].join('; ')
  }

  async function open(): Promise<Session> {
    const response = await doFetch(ORIGIN + '/', { headers: { ...baseHeaders(), Accept: 'text/html' }, redirect: 'follow', signal: AbortSignal.timeout(10000) })
    await response.body?.cancel()
    if (response.status === 429) throw new UpstreamError('busy', Number(response.headers.get('retry-after')) || undefined)
    if (!response.ok) throw new UpstreamError('unavailable')
    let cookie = cookiesFrom(response).join('; ')
    if (!cookie) throw new UpstreamError('unavailable')
    if (options.recordConsent) cookie = await recordConsent(cookie).catch(() => cookie)
    return { cookie, at: now() }
  }

  async function current(fresh: boolean): Promise<Session> {
    if (fresh) session = null
    if (session && now() - session.at < SESSION_TTL_MS) return session
    pending ??= open().then(s => { session = s; return s }).finally(() => { pending = null })
    return pending
  }

  async function post(turns: Turn[], requestId: string, signal: AbortSignal, fresh: boolean): Promise<Response> {
    const { cookie } = await current(fresh)
    const form = new FormData()
    form.append('payload', chatPayload(turns, requestId))
    return doFetch(ORIGIN + '/api/chat', { method: 'POST', body: form, redirect: 'error', signal,
      headers: { ...baseHeaders(cookie), Accept: 'text/event-stream' } })
  }

  return {
    /** Opens the answer stream. Retries once with a new visitor session on 401/403. */
    async chat(turns: Turn[], requestId: string, signal: AbortSignal): Promise<ReadableStream<Uint8Array>> {
      let response: Response
      try {
        response = await post(turns, requestId, signal, false)
        if (response.status === 401 || response.status === 403) {
          await response.body?.cancel()
          response = await post(turns, requestId, signal, true)
        }
      } catch (error) {
        if (error instanceof UpstreamError) throw error
        if (signal.aborted && (signal.reason as { name?: string } | undefined)?.name === 'TimeoutError') throw new UpstreamError('timeout')
        throw new UpstreamError('unavailable')
      }
      if (response.status === 401 || response.status === 403) { await response.body?.cancel(); session = null; throw new UpstreamError('auth') }
      if (response.status === 429) { await response.body?.cancel(); throw new UpstreamError('busy', Number(response.headers.get('retry-after')) || undefined) }
      if (!response.ok || !response.body || !(response.headers.get('content-type') ?? '').includes('text/event-stream')) {
        await response.body?.cancel(); throw new UpstreamError('unavailable')
      }
      return response.body
    },
    /** Tells TEDxAssist the stream was stopped on purpose (what the web client's beacon does). */
    async abort(requestId: string, reason: string): Promise<void> {
      const cookie = session?.cookie
      if (!cookie) return
      await doFetch(ORIGIN + '/api/chat/abort', { method: 'POST', redirect: 'error', signal: AbortSignal.timeout(5000),
        headers: { ...baseHeaders(cookie), 'Content-Type': 'application/json' },
        body: JSON.stringify({ client_request_id: requestId, reason }) }).then(r => r.body?.cancel()).catch(() => undefined)
    },
  }
}

export type Upstream = ReturnType<typeof createUpstream>
