import type { createSupabaseClient } from '../../lib/supabase'
import { mapCommandError, type CommandResult } from '../../lib/commands'

/**
 * Project progress for the adviser: public.read_project_progress, save_progress_stage,
 * save_progress_update, set_progress_link and read_shared_progress
 * (migration 20261210100000_project_progress.sql). Every core member reads; full admins and the
 * TalRec and ProgAct heads edit; full admins manage the adviser's read-only link.
 */
export const stageKeys = ['topic_inception', 'topic_finalization', 'speaker_shortlisting', 'speaker_screening', 'speaker_confirmation'] as const
export type StageKey = typeof stageKeys[number]
export type StageStatus = 'not_started' | 'in_progress' | 'done'
export type Stage = { stage: StageKey; status: StageStatus; targetOn: string | null; note: string | null; version: number; updatedAt: string | null; updatedBy: string | null }
export type ProgressUpdate = { id: string; body: string; createdAt: string; author: string; mine: boolean }
export type SharedUpdate = { body: string; createdAt: string; author: string }
export type ShareLink = { token: string; createdAt: string }
export type Progress = { stages: Stage[]; updates: ProgressUpdate[]; canEdit: boolean; canShare: boolean; share: ShareLink | null; refreshedAt: string }
export type SharedProgress = { event: string; stages: Stage[]; updates: SharedUpdate[]; refreshedAt: string }
export type StageValues = { status: StageStatus; targetOn: string | null; note: string | null }

/** Read result: the progress, or "not switched on yet" (functions not deployed). */
export type ProgressRead = { kind: 'ok'; value: Progress } | { kind: 'unavailable' }
/** Shared read: the progress, a link that no longer works, or not switched on. */
export type SharedRead = { kind: 'ok'; value: SharedProgress } | { kind: 'gone' } | { kind: 'unavailable' }

export interface ProgressApi {
  readProgress(termId: string): Promise<ProgressRead>
  saveStage(termId: string, stage: Stage, values: StageValues, requestId: string): Promise<CommandResult<Stage>>
  /** Post (updateId null) or remove (body null) an update. Returns the refreshed stages and updates. */
  saveUpdate(termId: string, updateId: string | null, body: string | null, requestId: string): Promise<CommandResult<Pick<Progress, 'stages' | 'updates'>>>
  setLink(termId: string, enabled: boolean, requestId: string): Promise<CommandResult<ShareLink | null>>
  readShared(token: string): Promise<SharedRead>
}

const obj = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v)
const stamp = (v: unknown): v is string => typeof v === 'string' && Number.isFinite(Date.parse(v))
const optStamp = (v: unknown) => v === null || stamp(v)
const day = (v: unknown) => v === null || (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v))
const optText = (v: unknown, max: number) => v === null || (typeof v === 'string' && v.length <= max)

function stage(v: unknown): v is Stage {
  return obj(v) && (stageKeys as readonly unknown[]).includes(v.stage) && ['not_started', 'in_progress', 'done'].includes(v.status as string)
    && day(v.targetOn) && optText(v.note, 500) && Number.isSafeInteger(v.version) && (v.version as number) >= 0
    && optStamp(v.updatedAt) && optText(v.updatedBy, 200)
}
function update(v: unknown, shared: boolean): boolean {
  return obj(v) && typeof v.body === 'string' && v.body.length <= 2000 && stamp(v.createdAt) && typeof v.author === 'string'
    && (shared || (typeof v.id === 'string' && typeof v.mine === 'boolean'))
}
const stages = (v: unknown): v is Stage[] => Array.isArray(v) && v.length === stageKeys.length && v.every(stage)
const updates = (v: unknown, shared = false) => Array.isArray(v) && v.length <= 30 && v.every(u => update(u, shared))
const share = (v: unknown): v is ShareLink | null => v === null || (obj(v) && typeof v.token === 'string' && /^[0-9a-f]{64}$/.test(v.token) && stamp(v.createdAt))
function progress(v: unknown): v is Progress {
  return obj(v) && stages(v.stages) && updates(v.updates) && typeof v.canEdit === 'boolean' && typeof v.canShare === 'boolean'
    && share(v.share ?? null) && stamp(v.refreshedAt)
}
function shared(v: unknown): v is SharedProgress {
  return obj(v) && typeof v.event === 'string' && stages(v.stages) && updates(v.updates, true) && stamp(v.refreshedAt)
}

type Rpc = (name: string, args?: Record<string, unknown>) => Promise<{ data: unknown; error: { code?: string; message?: string } | null }>
const missing = (error: { code?: string } | null) => !!error && ['PGRST202', '42883'].includes(error.code ?? '')
// Built on use, not at import: mapCommandError also reports the failure, so a module-level
// constant logged a false error every time this file loaded.
const unexpected = () => ({ ok: false as const, error: mapCommandError({ code: 'COMMAND_UNEXPECTED' }) })

export function createProgressApi(ready: ReturnType<typeof createSupabaseClient>): ProgressApi {
  async function rpc(name: string, args: Record<string, unknown>) {
    const client = await ready
    if (!client) throw new Error('Workspace connection is not set up.')
    return (client.rpc.bind(client) as unknown as Rpc)(name, args)
  }
  async function command<T>(name: string, args: Record<string, unknown>, valid: (v: unknown) => v is T): Promise<CommandResult<T>> {
    try {
      const { data, error } = await rpc(name, args)
      if (error) return { ok: false, error: mapCommandError(error) }
      return valid(data) ? { ok: true, value: data } : unexpected()
    } catch (error) { return { ok: false, error: mapCommandError(error) } }
  }
  return {
    async readProgress(termId) {
      const { data, error } = await rpc('read_project_progress', { p_term_id: termId })
      if (missing(error)) return { kind: 'unavailable' }
      if (error || !progress(data)) throw new Error('Project progress is unavailable.')
      return { kind: 'ok', value: { ...data, share: data.share ?? null } }
    },
    saveStage(termId, current, values, requestId) {
      return command('save_progress_stage', { p_term_id: termId, p_stage: current.stage, p_values: values, p_expected_version: current.version, p_request_id: requestId }, stage)
    },
    saveUpdate(termId, updateId, body, requestId) {
      return command('save_progress_update', { p_term_id: termId, p_update_id: updateId, p_body: body, p_request_id: requestId },
        (v): v is Pick<Progress, 'stages' | 'updates'> => obj(v) && stages(v.stages) && updates(v.updates))
    },
    async setLink(termId, enabled, requestId) {
      const result = await command('set_progress_link', { p_term_id: termId, p_enabled: enabled, p_request_id: requestId },
        (v): v is { share: ShareLink | null } => obj(v) && share(v.share ?? null))
      return result.ok ? { ok: true, value: result.value.share ?? null } : result
    },
    async readShared(token) {
      if (!/^[0-9a-f]{64}$/.test(token)) return { kind: 'gone' }
      const { data, error } = await rpc('read_shared_progress', { p_token: token })
      if (missing(error)) return { kind: 'unavailable' }
      if (error) throw new Error('Project progress is unavailable.')
      if (data === null) return { kind: 'gone' }
      if (!shared(data)) throw new Error('Project progress is unavailable.')
      return { kind: 'ok', value: data }
    },
  }
}
