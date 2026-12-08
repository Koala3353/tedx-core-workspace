import type { Database } from './database.types'
import type { ClientEnvironment } from './env'
import { createDedupedFetch } from './requestDedupe'
import { markReadCacheStale } from './readCache'
import { trackFailedCalls } from './diagnostics'

export async function createSupabaseClient(environment: ClientEnvironment) {
  if (environment.state !== 'configured') return null
  const { createClient } = await import('@supabase/supabase-js')
  // One client per app load; identical reads issued together share one round trip (see requestDedupe).
  // Failed calls (name, status, error code only) are kept in memory for ticket diagnostics (diagnostics.ts).
  const fetchFresh: typeof fetch = (input, init) => fetch(input, { ...init, cache: 'no-store' })
  return createClient<Database>(environment.supabaseUrl, environment.supabasePublishableKey, {
    auth: { flowType: 'pkce', detectSessionInUrl: false, persistSession: true, autoRefreshToken: true },
    global: { fetch: trackFailedCalls(createDedupedFetch(fetchFresh, { onWrite: markReadCacheStale })) },
  })
}
