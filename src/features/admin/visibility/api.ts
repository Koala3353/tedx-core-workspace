import type { createSupabaseClient } from '../../../lib/supabase'
import { mapCommandError, type CommandResult } from '../../../lib/commands'

// Visibility and security settings (public.read_visibility_settings / save_visibility_setting,
// supabase/migrations/20261130500000_visibility_settings.sql). The server decides who may change
// what and redacts the reads; this page only edits the values.

export type SettingKey = 'calendar.outside' | 'calendar.location' | 'calendar.notes' | 'people.contacts'
export const settingKeys: readonly SettingKey[] = ['calendar.outside', 'calendar.location', 'calendar.notes', 'people.contacts']
/** A committee value of 'inherit' follows the whole-team value. */
export const INHERIT = 'inherit'

/** How much a value shows; 0 is the strictest. A committee may only pick a value no more open than the team's. */
export function openness(value: string): number {
  return ({ hidden: 0, busy: 1, title: 2, full: 3, heads: 0, committee: 1, everyone: 2 } as Record<string, number>)[value] ?? 0
}
export const LOOSER_MESSAGE = 'Committees can only make this stricter than the whole-team setting. Pick a stricter option, or ask an admin to change the whole-team setting.'

export type CatalogEntry = { key: SettingKey; choices: string[]; default: string; perCommittee: boolean }
export type SettingValue = { unitId: string | null; key: SettingKey; value: string; version: number; updatedAt: string }
export type SettingChange = { id: string; unitId: string | null; key: SettingKey; from: string; to: string; by: string; at: string }
export type VisibilitySettings = {
  canManageOrg: boolean
  catalog: CatalogEntry[]
  units: { id: string; name: string }[]
  values: SettingValue[]
  history: SettingChange[]
  refreshedAt: string
}
export type SaveInput = { termId: string; unitId: string | null; key: SettingKey; value: string; expectedVersion: number; requestId: string }
export type SavedSetting = { unitId: string | null; key: SettingKey; value: string; version: number; updatedAt: string }

export interface VisibilityApi {
  read(termId: string): Promise<VisibilitySettings>
  save(input: SaveInput): Promise<CommandResult<SavedSetting>>
  /** Ends every other signed-in session of this account (Supabase Auth, scope "others"). */
  signOutOthers?(): Promise<boolean>
}

export class VisibilityError extends Error {
  readonly code: 'denied' | 'unavailable'
  constructor(code: 'denied' | 'unavailable') { super(code); this.name = 'VisibilityError'; this.code = code }
}

const uuid = (v: unknown): v is string => typeof v === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const isKey = (v: unknown): v is SettingKey => settingKeys.includes(v as SettingKey)
const word = (v: unknown): v is string => typeof v === 'string' && /^[a-z]{1,20}$/.test(v)
const time = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
const unitRef = (v: unknown) => v === null || uuid(v)

export function parseSettings(value: unknown): VisibilitySettings | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>
  if (typeof v.canManageOrg !== 'boolean' || !Array.isArray(v.catalog) || !Array.isArray(v.units) || !Array.isArray(v.values) || !Array.isArray(v.history) || !time(v.refreshedAt)) return null
  const catalog = v.catalog as CatalogEntry[]
  if (!catalog.every(c => c && isKey(c.key) && Array.isArray(c.choices) && c.choices.every(word) && word(c.default) && c.choices.includes(c.default) && typeof c.perCommittee === 'boolean')) return null
  const units = v.units as VisibilitySettings['units']
  if (!units.every(u => u && uuid(u.id) && typeof u.name === 'string')) return null
  const values = v.values as SettingValue[]
  if (!values.every(s => s && unitRef(s.unitId) && isKey(s.key) && word(s.value) && Number.isSafeInteger(s.version) && s.version > 0 && time(s.updatedAt))) return null
  const history = v.history as SettingChange[]
  if (!history.every(h => h && uuid(h.id) && unitRef(h.unitId) && isKey(h.key) && word(h.from) && word(h.to) && typeof h.by === 'string' && time(h.at))) return null
  return { canManageOrg: v.canManageOrg, catalog, units, values, history, refreshedAt: v.refreshedAt as string }
}

type Rpc = (name: string, args: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message: string } | null }>

export function createVisibilityApi(ready: ReturnType<typeof createSupabaseClient> | Promise<null>): VisibilityApi {
  return {
    async read(termId) {
      const client = await ready
      if (!client) throw new VisibilityError('unavailable')
      // Newer than the generated database types, so call it untyped (as team-setup does).
      const rpc = client.rpc.bind(client) as unknown as Rpc
      const { data, error } = await rpc('read_visibility_settings', { p_term_id: termId })
      if (error) throw new VisibilityError(error.code === '42501' ? 'denied' : 'unavailable')
      const parsed = parseSettings(data)
      if (!parsed) throw new VisibilityError('unavailable')
      return parsed
    },
    async save(input) {
      try {
        const client = await ready
        if (!client) throw Error()
        const rpc = client.rpc.bind(client) as unknown as Rpc
        const { data, error } = await rpc('save_visibility_setting', { p_term_id: input.termId, p_unit_id: input.unitId, p_key: input.key,
          p_value: input.value, p_expected_version: input.expectedVersion, p_request_id: input.requestId })
        if (error) return { ok: false, error: error.message === 'visibility_looser_than_team' ? { kind: 'validation_failed', message: LOOSER_MESSAGE, retryable: false } : mapCommandError(error) }
        const r = data as SavedSetting | null
        if (!r || r.key !== input.key || r.unitId !== input.unitId || r.value !== input.value || !Number.isSafeInteger(r.version) || r.version <= input.expectedVersion) throw Error()
        return { ok: true, value: r }
      } catch { return { ok: false, error: mapCommandError({ code: 'COMMAND_UNAVAILABLE' }) } }
    },
    async signOutOthers() {
      const client = await ready
      if (!client) return false
      const { error } = await client.auth.signOut({ scope: 'others' })
      return !error
    },
  }
}
