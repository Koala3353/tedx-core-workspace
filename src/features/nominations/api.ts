import type { createSupabaseClient } from '../../lib/supabase'
import { mapCommandError, type CommandResult } from '../../lib/commands'

/**
 * Speaker nominations sent through the public /nominate/ page: public.read_nominations and
 * set_nominations_open (migration 20261210170000_speaker_nominations.sql). Full admins and the
 * TalRec and ProgAct heads read them and open or close the form; anyone else is refused.
 */
export type NominationQuestion = { key: string; label: string; type: string; required: boolean; options: string[] }
export type NominationForm = { open: boolean; manuallyOpen: boolean; closesAt: string | null; deadlineText: string | null; questions: NominationQuestion[]; deviceLimit: number }
export type Nomination = { id: string; reference: string; createdAt: string; nominee: string; answers: Record<string, string>; nominatorName: string | null; nominatorEmail: string | null }
export type Nominations = { form: NominationForm | null; items: Nomination[] }
export type NominationsRead = { kind: 'ok'; value: Nominations } | { kind: 'denied' } | { kind: 'unavailable' }

export interface NominationsApi {
  read(termId: string): Promise<NominationsRead>
  setOpen(termId: string, open: boolean): Promise<CommandResult<NominationForm>>
}

const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const stamp = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
const optText = (v: unknown) => v === null || v === undefined || typeof v === 'string'

function question(v: unknown): v is NominationQuestion {
  return obj(v) && typeof v.key === 'string' && typeof v.label === 'string' && typeof v.type === 'string'
    && typeof v.required === 'boolean' && Array.isArray(v.options) && v.options.every(o => typeof o === 'string')
}
function form(v: unknown): v is NominationForm {
  return obj(v) && typeof v.open === 'boolean' && typeof v.manuallyOpen === 'boolean' && (v.closesAt === null || stamp(v.closesAt))
    && optText(v.deadlineText) && Array.isArray(v.questions) && v.questions.every(question) && Number.isSafeInteger(v.deviceLimit)
}
function nomination(v: unknown): v is Nomination {
  return obj(v) && typeof v.id === 'string' && typeof v.reference === 'string' && stamp(v.createdAt) && typeof v.nominee === 'string'
    && obj(v.answers) && Object.values(v.answers).every(a => typeof a === 'string') && optText(v.nominatorName) && optText(v.nominatorEmail)
}
const nominations = (v: unknown): v is Nominations =>
  obj(v) && (v.form === null || form(v.form)) && Array.isArray(v.items) && v.items.every(nomination)

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>
const missing = (error: { code?: string } | null) => !!error && ['PGRST202', '42883'].includes(error.code ?? '')

export function createNominationsApi(ready: ReturnType<typeof createSupabaseClient>): NominationsApi {
  async function rpc(name: string, args: Record<string, unknown>) {
    const client = await ready
    if (!client) throw new Error('Workspace connection is not set up.')
    return (client.rpc.bind(client) as unknown as Rpc)(name, args)
  }
  return {
    async read(termId) {
      const { data, error } = await rpc('read_nominations', { p_term_id: termId })
      if (missing(error)) return { kind: 'unavailable' }
      if (error?.code === '42501') return { kind: 'denied' }
      if (error || !nominations(data)) throw new Error('Nominations are unavailable.')
      return { kind: 'ok', value: { form: data.form, items: data.items.map(n => ({ ...n, nominatorName: n.nominatorName ?? null, nominatorEmail: n.nominatorEmail ?? null })) } }
    },
    async setOpen(termId, open) {
      try {
        const { data, error } = await rpc('set_nominations_open', { p_term_id: termId, p_open: open })
        if (error) return { ok: false, error: mapCommandError(error) }
        return form(data) ? { ok: true, value: data } : { ok: false, error: mapCommandError({ code: 'COMMAND_UNEXPECTED' }) }
      } catch (error) { return { ok: false, error: mapCommandError(error) } }
    },
  }
}
