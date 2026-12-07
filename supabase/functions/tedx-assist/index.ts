import { tedxAssistHandler, type Allowance, type AssistBackend } from './handler.ts'
import { createUpstream } from './upstream.ts'

declare const Deno: { env: { get(name: string): string | undefined }; serve(handler: (request: Request) => Promise<Response>): void }
const url = Deno.env.get('SUPABASE_URL')
const anon = Deno.env.get('SUPABASE_ANON_KEY')
const origin = Deno.env.get('APP_ORIGIN')
// Off by default: the TEDxAssist page records acceptance of its Privacy Notice and Terms of Use on the
// first send. Set to 1 only if the owner decides the workspace should record that acceptance too.
const recordConsent = Deno.env.get('TEDX_ASSIST_RECORD_CONSENT') === '1'
const HOURLY = 20
const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/

// Fallback while the 20261207150000 migration is not applied: an in-memory hourly counter per
// instance (weaker: instances do not share it). The database counter is the real limit.
const memory = new Map<string, { hour: number; used: number }>()
function takeInMemory(userId: string): Allowance {
  const hour = Math.floor(Date.now() / 3_600_000)
  const entry = memory.get(userId)
  const used = entry && entry.hour === hour ? entry.used : 0
  if (used >= HOURLY) return { allowed: false, retryAfter: Math.max(1, Math.ceil(((hour + 1) * 3_600_000 - Date.now()) / 1000)) }
  memory.set(userId, { hour, used: used + 1 })
  if (memory.size > 5000) for (const [key, value] of memory) if (value.hour !== hour) memory.delete(key)
  return { allowed: true }
}

function configured() {
  if (!url || !anon || !origin) return null
  const source = url.replace(/\/$/, '')
  async function call(path: string, jwt: string, body?: unknown): Promise<{ status: number; value: unknown }> {
    const response = await fetch(source + path, { method: body ? 'POST' : 'GET', redirect: 'error', signal: AbortSignal.timeout(8000),
      headers: { Authorization: jwt, apikey: anon!, 'Content-Type': 'application/json' }, body: body ? JSON.stringify(body) : undefined })
    return { status: response.status, value: await response.json().catch(() => null) }
  }
  const backend: AssistBackend = {
    async takeQuestion(jwt) {
      const taken = await call('/rest/v1/rpc/tedx_assist_take_question', jwt, {})
      if (taken.status === 401 || taken.status === 403) return null
      const missing = taken.status === 404 || (taken.value as { code?: string } | null)?.code === 'PGRST202'
      if (taken.status === 200 && taken.value && typeof taken.value === 'object') {
        const v = taken.value as { allowed?: unknown; retryAfter?: unknown }
        if (v.allowed === true) return { allowed: true }
        if (v.allowed === false) return { allowed: false, retryAfter: Math.max(1, Number(v.retryAfter) || 3600) }
      }
      if (!missing) {
        if ((taken.value as { code?: string } | null)?.code === '42501') return null
        throw Error('allowance unavailable')
      }
      // Migration not applied yet: check membership the way the app does, count in memory.
      const user = await call('/auth/v1/user', jwt)
      const id = (user.value as { id?: unknown } | null)?.id
      if (user.status !== 200 || typeof id !== 'string' || !uuid.test(id)) return null
      const context = await call('/rest/v1/rpc/resolve_auth_context', jwt, {})
      const c = context.value as { state?: unknown; audience?: unknown } | null
      if (context.status === 401 || context.status === 403) return null
      if (context.status !== 200) throw Error('identity unavailable')
      if (!c || c.state !== 'authorized' || c.audience === 'guest') return null
      return takeInMemory(id)
    },
  }
  return tedxAssistHandler(backend, createUpstream({ recordConsent }), { origin })
}

// Fail closed until every secret is set.
const blocked = async () => Response.json({ error: { code: 'unavailable' } }, { status: 503, headers: { 'Cache-Control': 'no-store' } })
let handler: ReturnType<typeof tedxAssistHandler> | null = null
try { handler = configured() } catch { /* Malformed configuration is held closed. */ }
Deno.serve(handler ?? blocked)
