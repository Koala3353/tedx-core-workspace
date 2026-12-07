import { readSse, translate, UpstreamError, type Source, type Turn, type Upstream, type UpstreamEvent } from './upstream.ts'

// "Ask TEDx": a signed-in workspace member asks TEDxAssist (an outside AI by Composium.ai) a question.
// The browser sends only the conversation it holds in memory; nothing about the person is forwarded
// (one anonymous visitor session per function instance). Question text is never logged or stored.
//
// POST { messages: [{role:'user'|'assistant', content}], stream?: boolean }
//  stream (default): text/event-stream with events
//    status  "Searching the curated library…"     delta "text"      sources [{title,url}]
//    final   "full answer" (replaces the deltas)  done  {}          error {code}
//  stream:false: { answer, sources }
// Errors: 400 invalid, 401/403 denied, 413 too_long, 429 limited {retryAfter}, 502 unavailable,
// 503 busy {retryAfter}, 504 timeout.

export const MAX_QUESTION = 1000
const MAX_ANSWER = 16000
const MAX_TURNS = 20
const MAX_BODY = 96 * 1024
const TOTAL_MS = 140_000
const KEEPALIVE_MS = 15_000

export type Allowance = { allowed: true } | { allowed: false; retryAfter: number }
export interface AssistBackend {
  /** null: not a workspace member. Throws when the check itself failed. */
  takeQuestion(jwt: string): Promise<Allowance | null>
}
export type AssistConfig = { origin: string; log?: (code: string) => void }
export type AssistRequest = { turns: Turn[]; stream: boolean }

/** Drops control characters except tab and newline. */
const stripControl = (text: string) => [...text].filter(c => { const n = c.charCodeAt(0); return n === 9 || n === 10 || (n >= 32 && n !== 127) }).join('')

export function parseRequest(body: unknown): AssistRequest | 'too_long' | null {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null
  const b = body as Record<string, unknown>
  if (!Array.isArray(b.messages) || b.messages.length < 1) return null
  const turns: Turn[] = []
  for (const item of b.messages.slice(-MAX_TURNS)) {
    if (!item || typeof item !== 'object') return null
    const { role, content } = item as Record<string, unknown>
    if ((role !== 'user' && role !== 'assistant') || typeof content !== 'string') return null
    const text = stripControl(content.replace(/\r\n?/g, '\n')).trim()
    if (role === 'user' && text.length > MAX_QUESTION) return 'too_long'
    if (!text) continue
    turns.push({ role, content: role === 'assistant' ? text.slice(0, MAX_ANSWER) : text })
  }
  if (!turns.length || turns[turns.length - 1].role !== 'user') return null
  return { turns, stream: b.stream !== false }
}

export function tedxAssistHandler(backend: AssistBackend, upstream: Upstream, config: AssistConfig) {
  const log = config.log ?? ((code: string) => console.error('tedx-assist', code))
  return async (request: Request): Promise<Response> => {
    const headers: Record<string, string> = { 'Cache-Control': 'no-store, private', 'X-Content-Type-Options': 'nosniff', 'Referrer-Policy': 'no-referrer', 'Vary': 'Origin' }
    const reply = (value: unknown, status = 200, extra: Record<string, string> = {}) => Response.json(value, { status, headers: { ...headers, ...extra } })
    if (request.headers.get('origin') !== config.origin) return reply({ error: { code: 'denied' } }, 403)
    headers['Access-Control-Allow-Origin'] = config.origin
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { ...headers, 'Access-Control-Allow-Methods': 'POST',
      'Access-Control-Allow-Headers': 'authorization,apikey,x-client-info,content-type', 'Access-Control-Max-Age': '600' } })
    if (request.method !== 'POST') return reply({ error: { code: 'invalid' } }, 405)
    const jwt = request.headers.get('authorization') ?? ''
    if (!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(jwt)) return reply({ error: { code: 'denied' } }, 401)
    const raw = await request.text()
    if (raw.length > MAX_BODY) return reply({ error: { code: 'too_long' } }, 413)
    let parsed: ReturnType<typeof parseRequest>
    try { parsed = parseRequest(JSON.parse(raw)) } catch { parsed = null }
    if (parsed === 'too_long') return reply({ error: { code: 'too_long', max: MAX_QUESTION } }, 413)
    if (!parsed) return reply({ error: { code: 'invalid' } }, 400)

    let allowance: Allowance | null
    try { allowance = await backend.takeQuestion(jwt) } catch { log('identity_unavailable'); return reply({ error: { code: 'unavailable' } }, 503) }
    if (!allowance) return reply({ error: { code: 'denied' } }, 403)
    if (!allowance.allowed) return reply({ error: { code: 'limited', retryAfter: allowance.retryAfter } }, 429, { 'Retry-After': String(allowance.retryAfter) })

    const requestId = crypto.randomUUID()
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(new DOMException('timed out', 'TimeoutError')), TOTAL_MS)
    const onClientGone = () => { if (!controller.signal.aborted) { controller.abort(); void upstream.abort(requestId, 'stop') } }
    request.signal.addEventListener('abort', onClientGone, { once: true })
    const cleanup = () => { clearTimeout(timer); request.signal.removeEventListener('abort', onClientGone) }

    let body: ReadableStream<Uint8Array>
    try { body = await upstream.chat(parsed.turns, requestId, controller.signal) }
    catch (error) {
      cleanup()
      const code = error instanceof UpstreamError ? error.code : 'unavailable'
      log('upstream_' + code)
      if (code === 'busy') { const after = error instanceof UpstreamError && error.retryAfter ? error.retryAfter : 60; return reply({ error: { code: 'busy', retryAfter: after } }, 503, { 'Retry-After': String(after) }) }
      if (code === 'timeout') return reply({ error: { code: 'timeout' } }, 504)
      return reply({ error: { code: 'unavailable' } }, 502)
    }

    if (!parsed.stream) {
      let answer = '', final: string | null = null, sources: Source[] = [], done = false
      try {
        for await (const record of readSse(body)) {
          const event = translate(record)
          if (!event) continue
          if (event.type === 'delta') answer += event.text
          else if (event.type === 'final') final = event.text
          else if (event.type === 'sources') sources = event.sources
          else if (event.type === 'done') { done = true; break }
        }
      } catch { /* handled below */ } finally { cleanup() }
      const text = (final ?? answer).trim()
      if (!text) { log(controller.signal.aborted ? 'upstream_timeout' : 'upstream_empty'); return reply({ error: { code: controller.signal.aborted ? 'timeout' : 'unavailable' } }, controller.signal.aborted ? 504 : 502) }
      return reply({ answer: text, sources, complete: done })
    }

    const encoder = new TextEncoder()
    const stream = new ReadableStream<Uint8Array>({
      async start(out) {
        let open = true
        const write = (chunk: string) => { if (!open) return; try { out.enqueue(encoder.encode(chunk)) } catch { open = false } }
        const send = (event: string, data: unknown) => write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`)
        write(': ok\n\n')
        const keepalive = setInterval(() => write(': keepalive\n\n'), KEEPALIVE_MS)
        let finished = false, wrote = false
        try {
          for await (const record of readSse(body)) {
            const event: UpstreamEvent | null = translate(record)
            if (!event) continue
            if (event.type === 'done') { finished = true; break }
            if (event.type === 'delta' || event.type === 'final') wrote = true
            send(event.type, event.type === 'sources' ? event.sources : event.text)
          }
        } catch { /* reported below */ }
        clearInterval(keepalive)
        cleanup()
        if (finished) send('done', {})
        else if (!request.signal.aborted) {
          const code = controller.signal.aborted ? 'timeout' : wrote ? 'cut_off' : 'unavailable'
          log('stream_' + code)
          send('error', { code })
        }
        open = false
        try { out.close() } catch { /* already closed */ }
      },
      cancel() { onClientGone(); cleanup() },
    })
    return new Response(stream, { status: 200, headers: { ...headers, 'Content-Type': 'text/event-stream; charset=utf-8', 'X-Accel-Buffering': 'no' } })
  }
}
