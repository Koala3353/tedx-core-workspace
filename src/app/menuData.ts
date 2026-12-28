import { useEffect, useState } from 'react'
import type { AuthGateway } from '../features/auth/gateway'
import type { MyUnit } from '../features/shared/serverList'
import { buildSections } from '../features/today/model'
import { okDeliverablesRead, overviewRead, usePageRead } from '../features/today/reads'
import { moreTimeRead } from '../features/tasks/moreTime'
import { onPageReturn } from '../lib/pageReturn'
import { cachedRead, PREFETCH_FRESH_MS } from '../lib/readCache'
import type { MenuUnits } from './navigation'

/** The viewer's committees, for naming the menu's committee group. The last answer shows at once on the next visit. */
export function useShellUnits(read: ((termId: string) => Promise<MyUnit[]>) | undefined, termId?: string, memberId?: string): MenuUnits {
  const key = `nav-units:${termId ?? ''}:${memberId ?? ''}`
  const [state, setState] = useState<{ key: string; units: { name: string }[] } | null>(null)
  useEffect(() => {
    if (!read || !termId) return
    let live = true
    // The same cached answer the pages use to pick your committee, so they never wait for it again.
    cachedRead('units.mine', [termId], () => read(termId), { maxAgeMs: PREFETCH_FRESH_MS }).then(list => {
      const units = list.map(unit => ({ name: unit.name }))
      try { sessionStorage.setItem(key, JSON.stringify(units)) } catch { /* storage off: read again next time */ }
      if (live) setState({ key, units })
    }, () => undefined)
    return () => { live = false }
  }, [read, termId, key])
  if (state?.key === key) return state.units
  try {
    const kept = JSON.parse(sessionStorage.getItem(key) ?? 'null') as unknown
    return Array.isArray(kept) && kept.every(unit => typeof (unit as { name?: unknown })?.name === 'string') ? kept as { name: string }[] : null
  } catch { return null }
}

/**
 * How many things wait for this person's OK. Uses the reads Today and To approve already make, so on
 * those pages it costs nothing extra; it refreshes when the person changes page or comes back.
 */
export function useApproveCount(gateway: AuthGateway | undefined, termId: string | undefined, path: string): number {
  const [epoch, setEpoch] = useState(0)
  useEffect(() => onPageReturn(() => setEpoch(n => n + 1)), [])
  // Leaving a review, a task or a deliverable is when the number changes.
  const [seen, setSeen] = useState(path)
  if (seen !== path) { setSeen(path); if (/^\/(?:reviews|tasks|deliverables)\/|^\/approve/.test(seen)) setEpoch(n => n + 1) }
  const work = usePageRead(gateway?.overview && termId ? overviewRead(gateway.overview, termId) : null, epoch)
  const extra = usePageRead(gateway?.deliverables && termId ? okDeliverablesRead(gateway.deliverables, termId) : null, epoch)
  const dates = usePageRead(gateway?.tasks?.moreTime && termId ? moreTimeRead(gateway.tasks, termId) : null, epoch)
  return (work.value ? buildSections(work.value.items, [], []).reviews.length : 0) + (extra.value?.length ?? 0) + (dates.value?.length ?? 0)
}
