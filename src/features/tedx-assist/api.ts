import type { createSupabaseClient } from '../../lib/supabase'

// Client for the tedx-assist edge function ("Ask TEDx"). The browser sends only the conversation it
// holds in memory; the function checks the session, counts the question and forwards it to TEDxAssist
// (an outside AI by Composium.ai) as an anonymous visitor. Answers stream back as server-sent events.

export type AssistTurn = { role: 'user' | 'assistant'; content: string }
export type AssistSource = { title: string; url: string }
export type AssistEvent =
  | { type: 'status'; text: string }
  | { type: 'delta'; text: string }
  | { type: 'final'; text: string }
  | { type: 'sources'; sources: AssistSource[] }

export type AssistFailure = 'limited' | 'busy' | 'too_long' | 'denied' | 'invalid' | 'timeout' | 'cut_off' | 'offline' | 'unavailable'
export class TedxAssistError extends Error {
  readonly code: AssistFailure
  readonly retryAfter?: number
  constructor(code: AssistFailure, retryAfter?: number) { super(code); this.name = 'TedxAssistError'; this.code = code; this.retryAfter = retryAfter }
}

export const MAX_QUESTION = 1000

export interface TedxAssistApi {
  /** Streams one answer. Resolves when it is complete; rejects with TedxAssistError (or AbortError when stopped). */
  ask(turns: AssistTurn[], options: { signal?: AbortSignal; onEvent: (event: AssistEvent) => void }): Promise<void>
}

const known: readonly AssistFailure[] = ['limited', 'busy', 'too_long', 'denied', 'invalid', 'timeout', 'cut_off', 'unavailable']
const asFailure = (code: unknown): AssistFailure => typeof code === 'string' && (known as string[]).includes(code) ? code as AssistFailure : 'unavailable'

/** Reads `event:`/`data:` records from a server-sent event stream. */
export async function readEvents(body: ReadableStream<Uint8Array>, onRecord: (event: string, data: string) => boolean | void): Promise<void> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  let buffer = '', event = '', data: string[] = []
  try {
    for (;;) {
      const { value, done } = await reader.read()
      buffer += done ? decoder.decode() + '\n\n' : decoder.decode(value, { stream: true })
      let nl: number
      while ((nl = buffer.indexOf('\n')) !== -1) {
        const line = buffer.slice(0, nl).replace(/\r$/, '')
        buffer = buffer.slice(nl + 1)
        if (line === '') {
          if (data.length && onRecord(event || 'message', data.join('\n')) === false) return
          event = ''; data = []
        } else if (!line.startsWith(':')) {
          const colon = line.indexOf(':')
          const field = colon === -1 ? line : line.slice(0, colon)
          const val = colon === -1 ? '' : line.slice(colon + 1).replace(/^ /, '')
          if (field === 'event') event = val
          else if (field === 'data') data.push(val)
        }
      }
      if (done) return
    }
  } finally { reader.cancel().catch(() => undefined) }
}

export function createTedxAssistApi(ready: ReturnType<typeof createSupabaseClient> | Promise<null>, supabaseUrl: string, publishableKey: string): TedxAssistApi {
  const endpoint = supabaseUrl.replace(/\/$/, '') + '/functions/v1/tedx-assist'
  return {
    async ask(turns, { signal, onEvent }) {
      const client = await ready
      if (!client) throw new TedxAssistError('unavailable')
      if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new TedxAssistError('offline')
      const { data } = await client.auth.getSession()
      const token = data.session?.access_token
      if (!token) throw new TedxAssistError('denied')
      let response: Response
      try {
        response = await fetch(endpoint, { method: 'POST', signal, cache: 'no-store', credentials: 'omit',
          headers: { Authorization: 'Bearer ' + token, apikey: publishableKey, 'Content-Type': 'application/json', Accept: 'text/event-stream' },
          body: JSON.stringify({ messages: turns }) })
      } catch (error) {
        if (signal?.aborted) throw error
        throw new TedxAssistError('offline')
      }
      if (!response.ok || !response.body) {
        const value = await response.json().catch(() => null) as { error?: { code?: unknown; retryAfter?: unknown } } | null
        const retry = Number(value?.error?.retryAfter)
        const code = response.status === 401 || response.status === 403 ? 'denied' : asFailure(value?.error?.code)
        throw new TedxAssistError(code, Number.isFinite(retry) && retry > 0 ? retry : undefined)
      }
      let finished = false, failure: TedxAssistError | null = null
      try {
        await readEvents(response.body, (event, raw) => {
          let value: unknown
          try { value = JSON.parse(raw) } catch { return }
          if (event === 'done') { finished = true; return false }
          if (event === 'error') { failure = new TedxAssistError(asFailure((value as { code?: unknown } | null)?.code)); return false }
          if ((event === 'delta' || event === 'final' || event === 'status') && typeof value === 'string') onEvent({ type: event, text: value })
          else if (event === 'sources' && Array.isArray(value)) onEvent({ type: 'sources', sources: value.filter((s): s is AssistSource =>
            !!s && typeof s === 'object' && typeof (s as AssistSource).title === 'string' && typeof (s as AssistSource).url === 'string') })
        })
      } catch (error) {
        if (signal?.aborted) throw error
        throw new TedxAssistError('cut_off')
      }
      if (failure) throw failure
      if (!finished) { if (signal?.aborted) throw new DOMException('Stopped', 'AbortError'); throw new TedxAssistError('cut_off') }
    },
  }
}
