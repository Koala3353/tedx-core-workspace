import { useEffect, useState, useSyncExternalStore } from 'react'
import { useRouteLoaderData } from 'react-router'
import { useShellServices } from '../../app/shellServices'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { WelcomeCinematic } from './WelcomeCinematic'
import { useWelcomeSeen } from './useWelcomeSeen'

/*
 * First-run welcome: plays the cinematic once per person per device, the first time they open the
 * workspace (before the tour and setup). People who already finished setup on the server are treated
 * as returning and never see it unless they choose "Watch the welcome again" in Settings.
 * The tour waits for `useWelcomeSettled()` so the two never overlap.
 */
const replayEvent = 'tedx:welcome-replay'
let settled = false
const listeners = new Set<() => void>()
const settle = (value: boolean) => { if (settled === value) return; settled = value; for (const l of listeners) l() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => settled

/** True once the welcome has played, been skipped, or isn't needed. */
export function useWelcomeSettled(): boolean { return useSyncExternalStore(subscribe, snapshot, snapshot) }

/** Plays the welcome again (Settings > Getting started). */
export function replayWelcome(): void { window.dispatchEvent(new Event(replayEvent)) }

export function FirstRunWelcome() {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const guest = !context || isGuest(context)
  useEffect(() => { if (guest) settle(true) }, [guest])
  if (!context || isGuest(context)) return null
  return <Gate key={context.termId + context.memberId} memberKey={context.memberId} name={context.displayName} />
}

function Gate({ memberKey, name }: { memberKey: string; name: string }) {
  const { clientState } = useShellServices()
  const { seen, markSeen } = useWelcomeSeen(memberKey)
  const [phase, setPhase] = useState<'checking' | 'show' | 'done'>(seen ? 'done' : 'checking')
  const [info, setInfo] = useState<{ committee?: string | null; position?: string | null }>({})

  useEffect(() => {
    if (phase !== 'checking') return
    let live = true
    void (async () => {
      const server = clientState ? await clientState.read().catch(() => null) : null
      if (!live) return
      if (server) setInfo({ committee: server.committee, position: server.position })
      // Returning people (setup already done) skip the welcome; it stays available in Settings.
      if (server?.setupDone) { markSeen(); setPhase('done') } else setPhase('show')
    })()
    return () => { live = false }
  }, [phase, clientState, markSeen])

  useEffect(() => {
    const replay = () => setPhase('show')
    window.addEventListener(replayEvent, replay)
    return () => window.removeEventListener(replayEvent, replay)
  }, [])

  useEffect(() => { settle(phase === 'done') }, [phase])

  if (phase !== 'show') return null
  const first = name.trim().split(/\s+/)[0] || name
  return <WelcomeCinematic name={first} committee={info.committee ?? null} role={info.position ?? null}
    onDone={() => { markSeen(); setPhase('done') }} />
}
