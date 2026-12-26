import { useEffect, useSyncExternalStore } from 'react'
import { useLocation } from 'react-router'
import { safeStorage } from '../../lib/clientState'

/**
 * Pages a new person has opened, kept in this browser. Start here ticks its "open this once" items
 * from here and then saves them to the person's own progress on the server, so they stay ticked on
 * their other devices.
 */
export type Visit = 'files' | 'ask' | 'approve' | 'committees' | 'setup' | 'people'
const pages: [Visit, RegExp][] = [
  ['files', /^\/files(?:\/|$)/],
  ['ask', /^\/(?:help|requests|people|team\/ask)(?:\/|$)/],
  ['approve', /^\/(?:approve|reviews)(?:\/|$)/],
  ['committees', /^\/committees(?:\/|$)/],
  ['setup', /^\/admin(?:\/|$)/],
  ['people', /^\/team\/setup(?:\/|$)/],
]

const key = (who: string) => 'tedx-first-visits:' + who
const listeners = new Set<() => void>()
const none: readonly Visit[] = []
const cache = new Map<string, { raw: string | null; value: readonly Visit[] }>()

function read(who: string): readonly Visit[] {
  const raw = safeStorage.get(key(who)), known = cache.get(who)
  if (known && known.raw === raw) return known.value
  const value = raw ? raw.split(',').filter((v): v is Visit => pages.some(([id]) => id === v)) : none
  cache.set(who, { raw, value })
  return value
}

/** Notes the first time each of those pages is open. Mounted once, with the setup wizard. */
export function useNoteVisits(who: string): void {
  const { pathname } = useLocation()
  useEffect(() => {
    const hit = pages.filter(([, pattern]) => pattern.test(pathname)).map(([id]) => id)
    const seen = read(who), fresh = hit.filter(id => !seen.includes(id))
    if (!fresh.length) return
    safeStorage.set(key(who), [...seen, ...fresh].join(','))
    for (const listener of listeners) listener()
  }, [pathname, who])
}

export function useVisits(who: string): readonly Visit[] {
  return useSyncExternalStore(listener => { listeners.add(listener); return () => { listeners.delete(listener) } }, () => read(who), () => none)
}
