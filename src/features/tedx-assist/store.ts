import { useSyncExternalStore } from 'react'
import { TedxAssistError, type AssistFailure, type AssistSource, type AssistTurn, type TedxAssistApi } from './api'

/*
 * Ask TEDx conversation state. Session only: it lives in this tab's memory, survives closing and
 * reopening the sheet, and is gone on reload or "New chat". Nothing is stored on the server.
 *
 *   openAskTedx()                 open the sheet
 *   openAskTedx({ ask: '…' })     open it and ask straight away (example prompts)
 */

export type AssistMessage = {
  id: number
  role: 'user' | 'assistant'
  text: string
  /** Replaces text once the service sends its final repaired answer. */
  final?: string
  sources: AssistSource[]
  status?: string
  state: 'streaming' | 'done' | 'stopped' | 'error'
  error?: { code: AssistFailure; retryAfter?: number }
}
type State = { open: boolean; messages: AssistMessage[]; busy: boolean; draft: string; opener: HTMLElement | null }

let state: State = { open: false, messages: [], busy: false, draft: '', opener: null }
let nextId = 1
let controller: AbortController | null = null
let queued: string | null = null
const listeners = new Set<() => void>()
const set = (patch: Partial<State>) => { state = { ...state, ...patch }; for (const l of listeners) l() }
const update = (id: number, patch: Partial<AssistMessage>) => set({ messages: state.messages.map(m => m.id === id ? { ...m, ...patch } : m) })
const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }

export function useAskTedx(): State { return useSyncExternalStore(subscribe, () => state, () => state) }

export function openAskTedx(options: { ask?: string } = {}): void {
  const opener = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null
  if (options.ask && !state.busy) queued = options.ask
  set({ open: true, opener })
}
export function closeAskTedx(): void {
  const opener = state.opener
  set({ open: false, opener: null })
  if (opener?.isConnected) window.setTimeout(() => opener.focus({ preventScroll: true }), 0)
}
/** The question an example prompt asked for, taken once by the open sheet. */
export function takeQueued(): string | null { const q = queued; queued = null; return q }
export function setDraft(draft: string): void { set({ draft }) }

export function stopAnswer(): void { controller?.abort() }
export function newChat(): void { controller?.abort(); controller = null; set({ messages: [], busy: false, draft: '' }) }

const turnsFrom = (messages: AssistMessage[]): AssistTurn[] => messages
  .filter(m => m.role === 'user' || (m.state === 'done' && (m.final ?? m.text).trim()))
  .map(m => ({ role: m.role, content: m.final ?? m.text }))

export async function ask(api: TedxAssistApi | undefined, question: string): Promise<void> {
  const text = question.trim()
  if (!text || state.busy) return
  // A question whose answer failed is replaced, not repeated.
  const kept = state.messages.filter((m, i, all) => !(m.role === 'user' && all[i + 1]?.state === 'error') && m.state !== 'error')
  const user: AssistMessage = { id: nextId++, role: 'user', text, sources: [], state: 'done' }
  const answer: AssistMessage = { id: nextId++, role: 'assistant', text: '', sources: [], state: 'streaming', status: 'Asking TEDxAssist…' }
  const turns = [...turnsFrom(kept), { role: 'user' as const, content: text }]
  set({ messages: [...kept, user, answer], busy: true, draft: '' })
  const own = new AbortController()
  controller = own
  const current = () => state.messages.find(m => m.id === answer.id)
  try {
    if (!api) throw new TedxAssistError('unavailable')
    await api.ask(turns, { signal: own.signal, onEvent(event) {
      const m = current()
      if (!m || controller !== own) return
      if (event.type === 'status') update(answer.id, { status: event.text })
      else if (event.type === 'delta') update(answer.id, { text: m.text + event.text, status: undefined })
      else if (event.type === 'final') update(answer.id, { final: event.text, status: undefined })
      else update(answer.id, { sources: event.sources })
    } })
    if (controller === own) update(answer.id, { state: 'done', status: undefined })
  } catch (error) {
    if (controller !== own) return
    if (own.signal.aborted) update(answer.id, { state: 'stopped', status: undefined })
    else {
      const failure = error instanceof TedxAssistError ? error : new TedxAssistError('unavailable')
      update(answer.id, { state: 'error', status: undefined, error: { code: failure.code, retryAfter: failure.retryAfter } })
    }
  } finally {
    if (controller === own) { controller = null; set({ busy: false }) }
  }
}

/** Ask the last question again after an error. */
export function retryLast(api: TedxAssistApi | undefined): void {
  let failed = -1
  for (let i = state.messages.length - 1; i >= 0 && failed < 0; i--) if (state.messages[i].state === 'error') failed = i
  const question = failed > 0 ? state.messages[failed - 1] : undefined
  if (question?.role === 'user') void ask(api, question.text)
}
