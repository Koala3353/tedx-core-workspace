import type { createSupabaseClient } from '../../lib/supabase'
import { createCaller, type CallResult } from '../../lib/rpcCall'
import type { Line } from './lines'

export type NoteTask = { lineId: string; id: string; title: string; state: string; assignee: string | null; dueOn: string | null }
export type MeetingNotes = { canWrite: boolean; version: number; lines: Line[]; updatedAt: string | null; updatedBy: string | null; tasks: NoteTask[] }
export type NotesApi = {
  /** Null when the viewer can't see this event's details. */
  read(termId: string, eventId: string): Promise<CallResult<MeetingNotes | null>>
  save(termId: string, eventId: string, lines: Line[], version: number, key: string): Promise<CallResult<MeetingNotes>>
  /** Turns one saved line into a task. Each line can only do this once. */
  makeTask(termId: string, eventId: string, lineId: string, task: { title: string; dueOn: string | null; assigneeId: string; unitId: string }, key: string): Promise<CallResult<MeetingNotes>>
}
const isNotes = (v: unknown): v is MeetingNotes => { const n = v as MeetingNotes | null; return !!n && Array.isArray(n.lines) && Array.isArray(n.tasks) && Number.isInteger(n.version) }

export function createNotesApi(ready: ReturnType<typeof createSupabaseClient>): NotesApi {
  const call = createCaller(ready)
  return {
    read: (termId, eventId) => call('read_event_notes', { p_term_id: termId, p_event_id: eventId }, (v): v is MeetingNotes | null => v === null || isNotes(v)),
    save: (termId, eventId, lines, version, key) => call('save_event_notes', { p_term_id: termId, p_event_id: eventId, p_lines: lines, p_expected_version: version, p_request_id: key }, isNotes),
    makeTask: (termId, eventId, lineId, task, key) => call('create_note_task', { p_term_id: termId, p_event_id: eventId, p_line_id: lineId, p_task: task, p_request_id: key }, isNotes),
  }
}
