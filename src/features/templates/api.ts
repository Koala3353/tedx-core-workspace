import type { createSupabaseClient } from '../../lib/supabase'
import { createCaller, type CallResult } from '../../lib/rpcCall'

/** `day` counts from the first day of the set, which is day 0. */
export type TemplateStep = { title: string; day: number; notes?: string }
export type TaskTemplate = { id: string; unitId: string; name: string; about: string; steps: TemplateStep[]; version: number }
export type TemplateValues = { name: string; about: string; steps: TemplateStep[]; archived?: boolean }
export type SetTask = { title: string; notes: string; dueOn: string | null; assigneeId: string }
export type TemplatesApi = {
  read(termId: string): Promise<CallResult<{ items: TaskTemplate[] }>>
  save(termId: string, id: string | null, unitId: string, values: TemplateValues, version: number | null, key: string): Promise<CallResult<TaskTemplate>>
  /** Creates every task or none of them. */
  create(termId: string, unitId: string, tasks: SetTask[], key: string): Promise<CallResult<{ created: number; ids: string[] }>>
}
const isTemplate = (v: unknown): v is TaskTemplate => { const t = v as TaskTemplate | null; return !!t && typeof t.id === 'string' && typeof t.name === 'string' && Array.isArray(t.steps) }

export function createTemplatesApi(ready: ReturnType<typeof createSupabaseClient>): TemplatesApi {
  const call = createCaller(ready)
  return {
    read: termId => call('read_task_templates', { p_term_id: termId }, (v): v is { items: TaskTemplate[] } => Array.isArray((v as { items?: unknown } | null)?.items)),
    save: (termId, id, unitId, values, version, key) => call('save_task_template', { p_term_id: termId, p_id: id, p_unit_id: unitId, p_values: values, p_expected_version: version, p_request_id: key }, isTemplate),
    create: (termId, unitId, tasks, key) => call('create_task_set', { p_term_id: termId, p_unit_id: unitId, p_tasks: tasks, p_request_id: key }, (v): v is { created: number; ids: string[] } => Number.isInteger((v as { created?: unknown } | null)?.created)),
  }
}
