import { useSyncExternalStore } from 'react'

// Kept apart from FirstRun.tsx so the shell, Settings and head onboarding can read it without
// pulling the welcome cinematic into the first download.
export const replayEvent = 'tedx:welcome-replay'
let settled = false
const listeners = new Set<() => void>()
export const settle = (value: boolean) => { if (settled === value) return; settled = value; for (const l of listeners) l() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => settled

/** True once the welcome has played, been skipped, or isn't needed. */
export function useWelcomeSettled(): boolean { return useSyncExternalStore(subscribe, snapshot, snapshot) }

/** Plays the welcome again (Settings > Getting started). */
export function replayWelcome(): void { window.dispatchEvent(new Event(replayEvent)) }
