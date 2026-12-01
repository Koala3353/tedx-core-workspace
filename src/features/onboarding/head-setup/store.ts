import { useEffect, useSyncExternalStore } from 'react'
import { useShellServices } from '../../../app/shellServices'
import { onPageReturn } from '../../../lib/pageReturn'
import { SetupDenied, SetupUnavailable, type CommitteeSetupApi, type MyCommitteeSetup } from './api'

/**
 * One shared copy of the caller's committee setup, so the onboarding's last step and the Today card
 * show the same thing and refresh together. Reads go through the server each time (it computes every
 * item live and closes tasks that are now done); the copy here only avoids a flash between views.
 */
export type SetupSnapshot = {
  status: 'idle' | 'loading' | 'ready' | 'error' | 'off'
  data: MyCommitteeSetup | null
  error: string | null
}

const empty: SetupSnapshot = { status: 'idle', data: null, error: null }
const snapshots = new Map<string, SetupSnapshot>()
const inflight = new Map<string, Promise<MyCommitteeSetup | null>>()
const listeners = new Set<() => void>()
const ensuredKey = (termId: string) => 'tedx-head-setup-ensured:' + termId

function set(termId: string, next: SetupSnapshot) { snapshots.set(termId, next); for (const l of listeners) l() }
function subscribe(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener) } }

/** The gateway member added with this feature (see the wiring note in index.ts). */
export function useCommitteeSetupApi(): CommitteeSetupApi | undefined {
  const { gateway } = useShellServices()
  return (gateway as { committeeSetup?: CommitteeSetupApi } | undefined)?.committeeSetup
}

/**
 * Loads (or reloads) the setup. ensure: create the missing setup tasks first. That runs at most once
 * per browser session per term unless forced, since the server already makes it idempotent.
 */
export function loadSetup(api: CommitteeSetupApi, termId: string, { ensure = false } = {}): Promise<MyCommitteeSetup | null> {
  const running = inflight.get(termId)
  if (running && !ensure) return running
  let shouldEnsure = ensure
  if (!shouldEnsure) {
    try { shouldEnsure = window.sessionStorage.getItem(ensuredKey(termId)) !== '1' } catch { shouldEnsure = false }
  }
  const current = snapshots.get(termId) ?? empty
  if (!current.data) set(termId, { ...current, status: 'loading', error: null })
  const work = (async () => {
    try {
      const data = shouldEnsure ? await api.ensure(termId).catch(error => {
        // Creating tasks can be refused (for example the term is read-only); the list still shows.
        if (error instanceof SetupUnavailable) throw error
        return api.mine(termId)
      }) : await api.mine(termId)
      if (shouldEnsure) { try { window.sessionStorage.setItem(ensuredKey(termId), '1') } catch { /* Storage optional. */ } }
      set(termId, { status: 'ready', data, error: null })
      return data
    } catch (error) {
      if (error instanceof SetupUnavailable || error instanceof SetupDenied) { set(termId, { status: 'off', data: null, error: null }); return null }
      const previous = snapshots.get(termId)
      set(termId, { status: previous?.data ? 'ready' : 'error', data: previous?.data ?? null, error: error instanceof Error ? error.message : 'Committee setup could not load.' })
      return previous?.data ?? null
    } finally { inflight.delete(termId) }
  })()
  inflight.set(termId, work)
  return work
}

/** The shared snapshot for a term. Loads on first use and again when the person comes back to the tab. */
export function useCommitteeSetup(api: CommitteeSetupApi | undefined, termId: string | null): SetupSnapshot & { reload: () => void } {
  const snap = useSyncExternalStore(subscribe, () => (termId ? snapshots.get(termId) : undefined) ?? empty, () => empty)
  useEffect(() => {
    if (!api || !termId) return
    if ((snapshots.get(termId) ?? empty).status === 'idle') void loadSetup(api, termId)
    return onPageReturn(() => { void loadSetup(api, termId) })
  }, [api, termId])
  return { ...snap, reload: () => { if (api && termId) void loadSetup(api, termId) } }
}
