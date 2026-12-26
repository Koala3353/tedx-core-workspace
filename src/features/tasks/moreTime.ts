import type { createSupabaseClient } from '../../lib/supabase'
import type { PageRead } from '../today/reads'
import type { TasksApi } from './api'

/** Someone asked for a later due date (from Telegram or the task page) and it is still waiting for an answer. */
export type MoreTimeRequest = {
  id: string; workItemId: string; title: string; requester: string
  currentDue: string; proposedDue: string; note: string | null; mine: boolean; canDecide: boolean; createdAt: string
}
export type MoreTimeResult = { ok: true; result: string } | { ok: false; message: string }
export type MoreTimeApi = {
  /** Requests the viewer may answer or made themself. Empty while the database update is pending. */
  list(termId: string, workItemId?: string): Promise<MoreTimeRequest[]>
  ask(workItemId: string, due: string, note: string, key: string): Promise<MoreTimeResult>
  decide(id: string, agree: boolean, key: string): Promise<MoreTimeResult>
}

type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string } | null }>
const day = /^\d{4}-\d{2}-\d{2}$/
const missing = (code?: string) => code === '42883' || code === 'PGRST202'

function valid(value: unknown): value is MoreTimeRequest {
  const r = value as MoreTimeRequest | null
  return !!r && [r.id, r.workItemId, r.title, r.requester, r.createdAt].every(v => typeof v === 'string') && day.test(r.currentDue) && day.test(r.proposedDue)
    && (r.note === null || typeof r.note === 'string') && typeof r.mine === 'boolean' && typeof r.canDecide === 'boolean'
}

export function createMoreTimeApi(ready: ReturnType<typeof createSupabaseClient>): MoreTimeApi {
  const rpc = async (name: string, args: Record<string, unknown>) => {
    const client = await ready
    if (!client) throw new Error('unavailable')
    return (client.rpc.bind(client) as unknown as Rpc)(name, args)
  }
  const send = async (name: string, args: Record<string, unknown>): Promise<MoreTimeResult> => {
    try {
      const { data, error } = await rpc(name, args)
      if (!error) return { ok: true, result: String((data as { result?: unknown } | null)?.result ?? '') }
      return { ok: false, message: missing(error.code) ? "This isn't switched on yet." : error.code === '42501' ? "You can't change this date, so ask the committee head."
        : error.code === '22023' ? 'Pick a date after the current due date.' : error.code === '55000' ? 'This task changed, so refresh the page and check it again.' : "Couldn't save that. Please try again." }
    } catch { return { ok: false, message: "Couldn't reach the workspace. Check your connection, then try again." } }
  }
  return {
    async list(termId, workItemId) {
      const { data, error } = await rpc('read_more_time_requests', { p_term_id: termId, ...(workItemId ? { p_work_item_id: workItemId } : {}) })
      if (error && missing(error.code)) return []
      if (error || !Array.isArray(data) || !data.every(valid)) throw new Error('Date requests unavailable')
      return data
    },
    ask: (workItemId, due, note, key) => send('ask_more_time', { p_work_item_id: workItemId, p_due_on: due, p_note: note.trim() || null, p_request_id: key }),
    decide: (id, agree, key) => send('decide_more_time', { p_id: id, p_agree: agree, p_request_id: key }),
  }
}

/** Date requests waiting for the viewer's answer, shared by To approve and the menu count. */
export const moreTimeRead = (api: TasksApi, termId: string): PageRead<MoreTimeRequest[]> =>
  ({ name: 'task.moreTime', args: [termId], load: async () => (await api.moreTime?.list(termId) ?? []).filter(r => r.canDecide) })
