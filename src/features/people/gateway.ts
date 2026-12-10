import type { createSupabaseClient } from '../../lib/supabase'
import type { HiddenBy } from '../admin/visibility/HiddenField'

export type Person = { id: string; name: string; contact: string | null; units: string[]; roles: string[]; course: string | null; year: string | null; phone: string | null; externalContact: string | null; skills: string | null; pronunciation: string | null; affiliation: string | null; messenger?: string | null; telegram?: string | null
  /** Contact fields the server left out for this viewer (visibility settings), and who chose that. */
  hidden?: string[]; hiddenBy?: HiddenBy
  /** False for a head or contact who was invited but hasn't signed in yet (listed so every head shows). */
  signedIn?: boolean }
export type ProcessContact = { id: string; name: string; primary: { id: string; name: string }[]; backup: { id: string; name: string }[] }
export interface PeopleGateway { read(termId: string): Promise<{ people: Person[]; processes: ProcessContact[] }>
  /** PMs only: change a member's display name (a nickname). Resolves to the saved name; throws with a message to show. */
  setName?(termId: string, memberId: string, name: string, requestId: string): Promise<string> }
export function createPeopleGateway(ready: ReturnType<typeof createSupabaseClient>): PeopleGateway {
  return { async read(termId) {
    try {
      const client = await ready
      if (!client) throw new Error()
      const [people, processes] = await Promise.all([
        client.rpc('read_people_directory', { p_term_id: termId }),
        client.rpc('read_process_contacts', { p_term_id: termId }),
      ])
      if (people.error || processes.error || !Array.isArray(people.data) || !Array.isArray(processes.data)) throw new Error()
      return { people: people.data as unknown as Person[], processes: processes.data as unknown as ProcessContact[] }
    } catch { throw new Error('The directory could not be loaded. Check your access and try again.') }
  },
  async setName(termId, memberId, name, requestId) {
    const client = await ready
    if (!client) throw new Error("Couldn't save. Check your connection and try again.")
    const rpc = client.rpc.bind(client) as unknown as (name: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { code?: string; message?: string } | null }>
    const { data, error } = await rpc('set_member_display_name', { p_term_id: termId, p_member_id: memberId, p_display_name: name, p_request_id: requestId })
    if (error) throw new Error(error.message === 'profile_invalid_name' ? 'Use 1 to 120 characters.' : error.code === '42501' ? 'Only project managers can change names.' : "Couldn't save. Check your connection and try again.")
    return (data as { displayName?: string } | null)?.displayName ?? name
  } }
}
