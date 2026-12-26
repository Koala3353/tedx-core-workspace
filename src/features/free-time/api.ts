import type { createSupabaseClient } from '../../lib/supabase'
import { createCaller, type CallResult } from '../../lib/rpcCall'
import type { PageRead } from '../today/reads'
import type { Block } from './schedule'

export type Away = { from: string; to: string; kind: 'exams' | 'away' }
/** A person's own class hours. `version` 0 means they haven't shared any. */
export type MyHours = { version: number; blocks: Block[]; away: Away[]; updatedAt: string | null }
export type TeamPerson = { memberId: string; name: string; units: string[]; shared: boolean; updatedAt: string | null; blocks: Block[]; away: Away[] }
export type TeamHours = { units: { id: string; name: string }[]; people: TeamPerson[] }
export type FreeTimeApi = {
  mine(termId: string): Promise<CallResult<MyHours>>
  /** `values` null removes everything the person shared. */
  save(termId: string, values: { blocks: Block[]; away: Away[] } | null, version: number, key: string): Promise<CallResult<MyHours>>
  /** A head gets the committees they lead, and PMs get everyone. Class names are never included. */
  team(termId: string): Promise<TeamHours>
}

const isHours = (v: unknown): v is MyHours => { const h = v as MyHours | null; return !!h && Array.isArray(h.blocks) && Array.isArray(h.away) && Number.isInteger(h.version) }
const isTeam = (v: unknown): v is TeamHours => { const t = v as TeamHours | null; return !!t && Array.isArray(t.units) && Array.isArray(t.people) }

export function createFreeTimeApi(ready: ReturnType<typeof createSupabaseClient>): FreeTimeApi {
  const call = createCaller(ready)
  return {
    mine: termId => call('read_my_hours', { p_term_id: termId }, isHours),
    save: (termId, values, version, key) => call('save_my_hours', { p_term_id: termId, p_values: values, p_expected_version: version, p_request_id: key }, isHours),
    async team(termId) {
      const result = await call('read_team_hours', { p_term_id: termId }, isTeam)
      if (!result.ok) throw new Error(result.message)
      return result.value
    },
  }
}

export const teamHoursRead = (api: FreeTimeApi, termId: string): PageRead<TeamHours> => ({ name: 'freeTime.team', args: [termId], load: () => api.team(termId) })
