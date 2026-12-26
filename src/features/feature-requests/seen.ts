import { useSyncExternalStore } from 'react'
import { safeStorage } from '../../lib/clientState'
import type { FeatureRequestSummary, FeatureRequestsApi, ReportUpdates } from './api'

/*
 * What this person has opened. The server knows through their notifications (read_my_report_updates); this device
 * also remembers the version it last showed, so the mark goes away at once and still works before that function exists.
 */
const KEY = 'tedx-reports-seen'
const listeners = new Set<() => void>()
let cache: Record<string, string> | null = null

function all(): Record<string, string> {
  if (!cache) { try { cache = JSON.parse(safeStorage.get(KEY) ?? '{}') as Record<string, string> } catch { cache = {} } }
  return cache ?? {}
}
export function useSeen(): Record<string, string> {
  return useSyncExternalStore(l => { listeners.add(l); return () => { listeners.delete(l) } }, all, all)
}
function remember(item: { id: string; updatedAt: string }) {
  if (all()[item.id] === item.updatedAt) return
  // The newest 300 are plenty, and the list never grows without end.
  cache = Object.fromEntries([[item.id, item.updatedAt], ...Object.entries(all()).filter(([id]) => id !== item.id)].slice(0, 300))
  safeStorage.set(KEY, JSON.stringify(cache))
  for (const l of listeners) l()
}

/** The person has this report open: forget its unread mark here and in the bell. */
export function markSeen(api: FeatureRequestsApi, item: { id: string; termId: string; updatedAt: string }): void {
  remember(item)
  void api.updates?.(item.termId).then(u => { const ids = u?.unread[item.id]; if (ids?.length) return api.markRead?.(item.termId, ids) })
}

/** Something on the person's own report they have not opened. */
export function isUnread(item: FeatureRequestSummary, updates: ReportUpdates | null, seen: Record<string, string>): boolean {
  if (seen[item.id] === item.updatedAt) return false
  if (updates) return !!updates.unread[item.id]?.length
  return item.lastReplyFromDeveloper === true && !['done', 'declined'].includes(item.status)
}
