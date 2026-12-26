import { safeStorage } from '../../lib/clientState'

/**
 * Shared first-login state between the welcome, the setup wizard and the install banner.
 * First login is one line: the welcome plays, then the wizard opens (see welcome/settled).
 *
 * - 'unknown': the wizard has not checked yet.
 * - 'open': setup isn't finished: it is waiting for the welcome, showing, or put off with "Finish later".
 *   The install banner waits.
 * - 'closed': setup is done.
 */
export type SetupGate = { status: 'unknown' | 'open' | 'closed' }

const changeEvent = 'workspace-setup-gate'
const openEvent = 'workspace-setup-open'
let gate: SetupGate = { status: 'unknown' }

export function readSetupGate(): SetupGate { return gate }

export function setSetupGate(next: SetupGate): void {
  gate = next
  window.dispatchEvent(new Event(changeEvent))
}

export function onSetupGate(listener: () => void): () => void {
  window.addEventListener(changeEvent, listener)
  return () => window.removeEventListener(changeEvent, listener)
}

/** Steps another page can open the wizard at: 'places' is the try-it demo, 'lead' the part for heads and PMs. */
export type SetupStart = 'places' | 'lead'

/**
 * Opens the wizard: "Set up again" in Settings, "Finish setting up" on Start here. An unfinished
 * setup continues where it stopped; a finished one starts from the first step, or from `at`.
 */
export function openSetup(at?: SetupStart | unknown): void {
  window.dispatchEvent(new CustomEvent<SetupStart | null>(openEvent, { detail: at === 'places' || at === 'lead' ? at : null }))
}
export const setupOpenEvent = openEvent

/** The step saved in this browser, for before the server answers and for guests, who have no server state. */
export type LocalSetup = { step: number; done: boolean }
export const setupKey = (who: string) => 'tedx-setup:' + who
export function readLocalSetup(who: string): LocalSetup | null {
  try {
    const value = JSON.parse(safeStorage.get(setupKey(who)) ?? 'null') as LocalSetup | null
    return value && Number.isSafeInteger(value.step) && typeof value.done === 'boolean' ? value : null
  } catch { return null }
}
