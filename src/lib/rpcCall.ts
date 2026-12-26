import type { createSupabaseClient } from './supabase'
import { mapCommandError } from './commands'

/** `stale`: someone (or another device) saved first. `missing`: the database update isn't there yet. */
export type CallResult<T> = { ok: true; value: T } | { ok: false; message: string; stale?: boolean; missing?: boolean }
type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>

/** Calls a database function and turns its errors into plain sentences. */
export function createCaller(ready: ReturnType<typeof createSupabaseClient>) {
  return async function call<T>(name: string, args: Record<string, unknown>, valid: (value: unknown) => value is T): Promise<CallResult<T>> {
    try {
      const client = await ready
      if (!client) return { ok: false, message: 'Your sign-in has ended, so please sign in again.' }
      const { data, error } = await (client.rpc.bind(client) as unknown as Rpc)(name, args)
      if (!error) return valid(data) ? { ok: true, value: data } : { ok: false, message: "Something looks wrong with what we got back, so please refresh the page." }
      if (error.code === '42883' || error.code === 'PGRST202') return { ok: false, missing: true, message: "This isn't switched on yet." }
      if (error.code === 'PT409') return { ok: false, stale: true, message: 'This changed somewhere else since you opened it. Reload to see the latest version before you save.' }
      return { ok: false, message: mapCommandError(error).message }
    } catch { return { ok: false, message: "We couldn't reach the workspace. Check your connection, then try again." } }
  }
}
