import { useEffect, useSyncExternalStore } from 'react'
import type { DeveloperPortalApi, DeveloperStatus } from './api'

/*
 * Whether the signed-in person is a developer, and how many tickets need them (new plus waiting for a
 * reply). The shell reads this for the Developer entry in the sidebar, the account menu and search.
 * One shared request per term: checked on mount, every 2 minutes while the tab is visible, on return to
 * the tab, and when notifications or tickets change ('notifications-changed', 'developer-changed').
 * Anyone else gets { developer: false } from the server, and nothing is shown.
 */
export type DeveloperBadge = { developer: boolean; attention: number }

const none: DeveloperBadge = { developer: false, attention: 0 }
let current: { key: string; value: DeveloperBadge } | null = null
const listeners = new Set<() => void>()
let inflight: Promise<void> | null = null

function publish(key: string, status: DeveloperStatus) {
  const value = status.developer ? { developer: true, attention: status.attention } : none
  if (current?.key === key && current.value.developer === value.developer && current.value.attention === value.attention) return
  current = { key, value }
  for (const listener of listeners) listener()
}

/** Re-checks now (for example after a status change in the portal). */
export function refreshDeveloperBadge(): void {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event('developer-changed'))
}

export function useDeveloperBadge(api: DeveloperPortalApi | undefined, termId: string | undefined): DeveloperBadge {
  const key = api && termId ? termId : ''
  const value = useSyncExternalStore(
    listener => { listeners.add(listener); return () => { listeners.delete(listener) } },
    () => (current && current.key === key ? current.value : none),
    () => none,
  )
  useEffect(() => {
    if (!api || !termId) return
    let live = true
    const load = () => {
      if (inflight || document.visibilityState === 'hidden') return
      inflight = api.overview(termId).then(status => { if (live) publish(termId, status) }).catch(() => undefined).finally(() => { inflight = null })
    }
    load()
    const timer = window.setInterval(load, 120_000)
    const onVisible = () => { if (document.visibilityState === 'visible') load() }
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('notifications-changed', load)
    window.addEventListener('developer-changed', load)
    return () => {
      live = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('notifications-changed', load)
      window.removeEventListener('developer-changed', load)
    }
  }, [api, termId])
  return value
}
