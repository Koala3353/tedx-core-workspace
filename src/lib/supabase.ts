import type { Database } from './database.types'
import type { ClientEnvironment } from './env'
import { createDedupedFetch } from './requestDedupe'
import { markReadCacheStale } from './readCache'
import { trackFailedCalls } from './diagnostics'
import { retryTransientReads } from './transientRetry'
import { reportCommandError } from './errorReport'

export async function createSupabaseClient(environment: ClientEnvironment) {
  if (environment.state !== 'configured') return null
  const { createClient } = await import('@supabase/supabase-js')
  // One client per app load; identical reads issued together share one round trip (see requestDedupe).
  // Failed calls (name, status, error code only) are kept in memory for ticket diagnostics (diagnostics.ts).
  const fetchOnce: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' }).then(staleAsBefore)
  // A read that hits a momentary server stall (timeout, full pool) is tried again twice before the page sees an error.
  const fetchFresh = retryTransientReads(fetchOnce, { onGiveUp: (name, code) => reportCommandError('unavailable', code, 'read ' + name + ' still failing after 2 retries') })
  return createClient<Database>(environment.supabaseUrl, environment.supabasePublishableKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
    global: { fetch: trackFailedCalls(createDedupedFetch(fetchFresh, { onWrite: markReadCacheStale })) },
  })
}

/**
 * The database raises "this changed since you opened it" as PT409 (HTTP 409), not 40001: PostgREST
 * retries 40001 forever (migration 20261214140000). The app's error handling still reads 40001, so a
 * PT409 reply is handed on with that code; everything else passes through untouched.
 */
async function staleAsBefore(response: Response): Promise<Response> {
  if (response.status !== 409 || !(response.headers.get('content-type') ?? '').includes('json')) return response
  const text = await response.text()
  let body: unknown
  try { body = JSON.parse(text) } catch { return new Response(text, response) }
  if (body && typeof body === 'object' && (body as { code?: unknown }).code === 'PT409') {
    return new Response(JSON.stringify({ ...body, code: '40001' }), { status: 409, statusText: response.statusText, headers: response.headers })
  }
  return new Response(text, { status: response.status, statusText: response.statusText, headers: response.headers })
}
