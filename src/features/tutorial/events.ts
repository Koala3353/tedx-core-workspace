/** Fired to walk through the real pages, from the first stop. The tour only runs when someone asks for it. */
export const replayEvent = 'workspace-tour-replay'

export function replayTour(): void { window.dispatchEvent(new Event(replayEvent)) }

/** Saved with "finished the tour", so People and roles can tell which version someone saw. */
export const tutorialVersion = 4

/** Whether a tour bubble is showing or about to. The phone install banner waits for it. */
const activeEvent = 'workspace-tour-active'
let active = false
export function tourActive(): boolean { return active }
export function setTourActive(value: boolean): void {
  if (active === value) return
  active = value
  window.dispatchEvent(new Event(activeEvent))
}
export function onTourActive(listener: () => void): () => void {
  window.addEventListener(activeEvent, listener)
  return () => window.removeEventListener(activeEvent, listener)
}
