import type { createSupabaseClient } from '../../../lib/supabase'

/**
 * Committee setup checklist for heads. Server: migration 20261201100000_committee_setup_checklist.sql
 * (public.read_my_committee_setup, public.read_committee_setup, public.ensure_committee_setup_tasks).
 * Every item is computed live from real data on each read, so done always means done.
 */
export type SetupItemKey = 'members' | 'links' | 'meeting' | 'deliverable' | 'member_tasks'
export const setupItemKeys: readonly SetupItemKey[] = ['members', 'links', 'meeting', 'deliverable', 'member_tasks']

export type SetupTaskState = 'todo' | 'in_progress' | 'blocked' | 'ready_for_review' | 'done' | 'cancelled'
export type SetupItem = {
  key: SetupItemKey
  done: boolean
  /** When the data first made it true. */
  doneAt: string | null
  /** Who did it (creator of the record that satisfies it), when known. */
  doneBy: string | null
  /** members: people placed; links: links; member_tasks: members with a task. */
  count: number | null
  /** member_tasks: members who can hold a task. */
  total: number | null
  /** The real task created for this item, if any. */
  taskId: string | null
  taskState: SetupTaskState | null
  /** Who the linked task is with: its assignee, then every collaborator (the other heads on a shared item). */
  people: SetupPerson[]
}
export type SetupPerson = { id: string; name: string }
/** signedIn false: invited as a head but hasn't signed in yet (listed, can't hold the task until they do). */
export type SetupHead = { id: string; name: string; signedIn: boolean }
export type CommitteeSetup = {
  unitId: string; code: string; name: string; delivery: boolean
  /** solo: one head owns every item. shared: several heads share each item; any of them can do it. */
  mode: 'solo' | 'shared'
  /** Every current head, signed in or not (the server lists them all). */
  heads: SetupHead[]
  items: SetupItem[]
  done: number; total: number
}
/** head: committees the caller heads. all: a PM who heads none sees every committee. none: not for this person. */
export type MyCommitteeSetup = { scope: 'head' | 'all' | 'none'; units: CommitteeSetup[]; refreshedAt: string }

export interface CommitteeSetupApi {
  /** The caller's committees. Also closes setup tasks whose item is now done. */
  mine(termId: string): Promise<MyCommitteeSetup>
  /** Creates the missing setup tasks (idempotent), then returns the same as mine(). */
  ensure(termId: string, unitId?: string): Promise<MyCommitteeSetup>
  /** One committee, for its heads and PMs. */
  read(termId: string, unitId: string): Promise<CommitteeSetup>
}

/** The server functions are not deployed yet: callers render nothing. */
export class SetupUnavailable extends Error {}
/** Not a head or PM of that committee. */
export class SetupDenied extends Error {}

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const id = (v: unknown): v is string => typeof v === 'string' && uuid.test(v)
const text = (v: unknown): v is string => typeof v === 'string'
const maybeText = (v: unknown) => v === null || v === undefined || text(v)
const maybeCount = (v: unknown) => v === null || v === undefined || (Number.isSafeInteger(v) && (v as number) >= 0)
const states = ['todo', 'in_progress', 'blocked', 'ready_for_review', 'done', 'cancelled']

function item(v: unknown): SetupItem | null {
  if (!obj(v) || !setupItemKeys.includes(v.key as SetupItemKey) || typeof v.done !== 'boolean' || !maybeText(v.doneAt) || !maybeText(v.doneBy)
    || !maybeCount(v.count) || !maybeCount(v.total) || !(v.taskId == null || id(v.taskId)) || !(v.taskState == null || states.includes(v.taskState as string))) return null
  return {
    key: v.key as SetupItemKey, done: v.done, doneAt: (v.doneAt as string | null) ?? null, doneBy: (v.doneBy as string | null) ?? null,
    count: (v.count as number | null) ?? null, total: (v.total as number | null) ?? null,
    taskId: (v.taskId as string | null) ?? null, taskState: (v.taskState as SetupTaskState | null) ?? null,
    people: Array.isArray(v.people) ? v.people.filter((p): p is SetupPerson => obj(p) && id(p.id) && text(p.name)) : [],
  }
}

export function parseCommitteeSetup(v: unknown): CommitteeSetup | null {
  if (!obj(v) || !id(v.unitId) || !text(v.code) || !text(v.name) || (v.mode !== 'solo' && v.mode !== 'shared')
    || !Array.isArray(v.heads) || !Array.isArray(v.items)) return null
  const heads: SetupHead[] = v.heads.filter(h => obj(h) && id(h.id) && text(h.name))
    .map(h => ({ id: (h as SetupPerson).id, name: (h as SetupPerson).name, signedIn: (h as Record<string, unknown>).signedIn !== false }))
  const items = v.items.map(item)
  if (heads.length !== v.heads.length || items.some(x => !x)) return null
  const list = items as SetupItem[]
  return { unitId: v.unitId, code: v.code, name: v.name, delivery: v.delivery === true, mode: v.mode, heads, items: list,
    done: list.filter(x => x.done).length, total: list.length }
}

export function parseMySetup(v: unknown): MyCommitteeSetup | null {
  if (!obj(v) || !['head', 'all', 'none'].includes(v.scope as string) || !Array.isArray(v.units)) return null
  const units = v.units.map(parseCommitteeSetup)
  if (units.some(x => !x)) return null
  return { scope: v.scope as MyCommitteeSetup['scope'], units: units as CommitteeSetup[], refreshedAt: text(v.refreshedAt) ? v.refreshedAt : new Date().toISOString() }
}

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>

export function createCommitteeSetupApi(ready: ReturnType<typeof createSupabaseClient>): CommitteeSetupApi {
  async function call<T>(name: string, args: Record<string, unknown>, parse: (v: unknown) => T | null): Promise<T> {
    const client = await ready
    if (!client) throw new SetupUnavailable('The workspace connection is unavailable.')
    const rpc = client.rpc.bind(client) as unknown as Rpc
    const { data, error } = await rpc(name, args)
    if (error) {
      if (error.code === 'PGRST202' || error.code === '42883') throw new SetupUnavailable('Committee setup is not switched on yet.')
      if (error.code === '42501') throw new SetupDenied('Only heads of this committee and PMs can see its setup.')
      throw new Error('Committee setup could not load. Check your connection and try again.')
    }
    const parsed = parse(data)
    if (!parsed) throw new Error('Committee setup could not load. Check your connection and try again.')
    return parsed
  }
  return {
    mine: termId => call('read_my_committee_setup', { p_term_id: termId }, parseMySetup),
    ensure: (termId, unitId) => call('ensure_committee_setup_tasks', { p_term_id: termId, ...(unitId ? { p_unit_id: unitId } : {}) }, parseMySetup),
    read: (termId, unitId) => call('read_committee_setup', { p_term_id: termId, p_unit_id: unitId }, parseCommitteeSetup),
  }
}
