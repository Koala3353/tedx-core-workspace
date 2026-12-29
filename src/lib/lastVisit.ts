/**
 * Instant reopen: what the person last saw, kept on this device so the app opens on it while the
 * access check and the fresh reads run behind it.
 *
 * Safety rules:
 *  - it only decides what to show for the second or so before the server answers. Every read and
 *    every save is still checked by the server, and a refused check goes to the sign-in page;
 *  - it needs the marker of a live sign-in, belongs to one person and term, and is erased on
 *    sign-out, on a refused check and when the app itself changes (a new build);
 *  - only the everyday lists below are kept, for three days, and never past a fixed size.
 */
type Kept = [name: string, args: string, value: unknown]
export type LastVisit<C> = { context: C; owner: string; reads: Kept[] }
type Stored<C> = LastVisit<C> & { at: number; build: string }

const KEY = 'tedx-last-visit', MAX_AGE_MS = 3 * 86_400_000, MAX_CHARS = 400_000
const KEPT_READS = new Set(['overview.read', 'announcements.list', 'calendar.read', 'calendar.team', 'task.list', 'units.mine', 'links.mine', 'today.okDeliverables', 'committee.part', 'committee.upcoming', 'committees.board', 'deliverables.owned', 'deliverables.list', 'deliverables.progress',
  'task.open', 'timeline.read', 'links.unit', 'links.choices', 'announcements.search', 'announcements.options', 'requests.mine', 'inbox.list', 'handoffs.list', 'synergies.list', 'resources.read', 'progress.read', 'reports.insights'])

/** Newest first. Stops before the size limit, so the most recent pages win. */
export function keepLastVisit<C>(visit: LastVisit<C>, build: string, storage: Storage = localStorage, now = Date.now()): void {
  const reads: Kept[] = []
  let size = JSON.stringify(visit.context).length
  for (const read of visit.reads) {
    if (!KEPT_READS.has(read[0]) || !plain(read[2])) continue
    const length = JSON.stringify(read).length
    if (size + length > MAX_CHARS) continue
    size += length
    reads.push(read)
  }
  const stored: Stored<C> = { ...visit, reads, at: now, build }
  try { storage.setItem(KEY, JSON.stringify(stored)) } catch { forgetLastVisit(storage) }
}

export function readLastVisit<C>(build: string, storage: Storage = localStorage, now = Date.now()): LastVisit<C> | null {
  try {
    const stored = JSON.parse(storage.getItem(KEY) ?? 'null') as Stored<C> | null
    if (!stored) return null
    if (stored.build === build && stored.owner && stored.context && Array.isArray(stored.reads) && now - stored.at >= 0 && now - stored.at < MAX_AGE_MS) return stored
  } catch { /* Unreadable: treated as nothing kept. */ }
  forgetLastVisit(storage)
  return null
}

export function forgetLastVisit(storage?: Storage): void { try { (storage ?? localStorage).removeItem(KEY) } catch { /* Storage optional. */ } }

/** Only values that come back from storage exactly as they went in. */
function plain(value: unknown): boolean {
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true
  if (typeof value === 'number') return Number.isFinite(value)
  if (Array.isArray(value)) return value.every(plain)
  if (typeof value !== 'object') return false
  const proto: unknown = Object.getPrototypeOf(value)
  return (proto === Object.prototype || proto === null) && Object.values(value).every(item => item === undefined || plain(item))
}

// The real access check behind an instant reopen. The app checks again with its answer (AuthRevalidator).
let behind: Promise<unknown> | null = null
export function checkBehind(check: Promise<unknown>): void { behind = check.catch(() => undefined) }
export function takeCheckBehind(): Promise<unknown> | null { const check = behind; behind = null; return check }
