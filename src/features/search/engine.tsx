// The search engine shared by the header palette and the /search page:
// debounced, cancelable server search; match highlighting; per-member recents; row wording.
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { BookOpen, CalendarDays, FileText, Inbox, Link2, ListChecks, Megaphone, Package, Paperclip, Users, UsersRound, type LucideIcon } from 'lucide-react'
import { daysBetween, manilaToday, relativeDay } from '../../lib/format'
import type { FindKind, FindReason, FindRow, SearchApi } from './api'

// ---------- wording ----------
export const kindLabel: Record<FindKind, string> = {
  task: 'Task', deliverable: 'Deliverable', request: 'Request', person: 'Person', committee: 'Committee',
  guide: 'Guide', glossary: 'Glossary', announcement: 'Announcement', event: 'Event', file: 'File', link: 'Committee link',
}
/** Group headings, in the order groups appear when their best rows tie. */
export const kindGroup: Record<FindKind, string> = {
  task: 'Tasks', deliverable: 'Deliverables', request: 'Your requests', person: 'People', committee: 'Committees',
  guide: 'Guides', glossary: 'Guides', announcement: 'Announcements', event: 'Calendar', file: 'Files', link: 'Links',
}
export const kindIcon: Record<FindKind, LucideIcon> = {
  task: ListChecks, deliverable: Package, request: Inbox, person: Users, committee: UsersRound,
  guide: BookOpen, glossary: BookOpen, announcement: Megaphone, event: CalendarDays, file: Paperclip, link: Link2,
}
export const fallbackIcon = FileText
export const reasonLabel: Partial<Record<FindReason, string>> = {
  reference: 'Exact match', assigned: 'Assigned to you', collaborating: 'You are helping', created: 'You created this',
  owner: 'You own this', committee: 'Your committee', soon: 'This week',
}

/** Filters for the /search page. Guides and glossary share one filter. */
export const findFilters: { value: string; label: string; kinds: FindKind[] | null }[] = [
  { value: 'all', label: 'All', kinds: null },
  { value: 'task', label: 'Tasks', kinds: ['task'] },
  { value: 'deliverable', label: 'Deliverables', kinds: ['deliverable'] },
  { value: 'person', label: 'People', kinds: ['person'] },
  { value: 'committee', label: 'Committees', kinds: ['committee'] },
  { value: 'event', label: 'Calendar', kinds: ['event'] },
  { value: 'announcement', label: 'Announcements', kinds: ['announcement'] },
  { value: 'guide', label: 'Guides', kinds: ['guide', 'glossary'] },
  { value: 'file', label: 'Files and links', kinds: ['file', 'link'] },
  { value: 'request', label: 'Requests', kinds: ['request'] },
]

const closedStates = new Set(['done', 'cancelled', 'accepted', 'completed', 'rejected'])

/** "Due tomorrow", "2 days late", "Sat 5 Dec" for events. Empty when nothing useful. */
export function whenLabel(row: Pick<FindRow, 'kind' | 'dueOn' | 'state'>, now: Date = new Date()): string {
  if (!row.dueOn) return ''
  if (row.kind === 'event') return cap(relativeDay(row.dueOn, now))
  if (row.kind === 'announcement') return 'Posted ' + relativeDay(row.dueOn, now)
  const offset = daysBetween(manilaToday(now), row.dueOn)
  if (offset < 0 && !(row.state && closedStates.has(row.state))) return offset === -1 ? '1 day late' : `${-offset} days late`
  return 'Due ' + relativeDay(row.dueOn, now)
}
export const isLate = (row: Pick<FindRow, 'dueOn' | 'state' | 'kind'>, now: Date = new Date()) =>
  !!row.dueOn && (row.kind === 'task' || row.kind === 'deliverable') && !(row.state && closedStates.has(row.state)) && daysBetween(manilaToday(now), row.dueOn) < 0
const cap = (s: string) => s ? s[0].toUpperCase() + s.slice(1) : s

/** One meta line: reference, committee or place, and when. */
export function metaLine(row: FindRow, now?: Date): string {
  return [row.reference, row.subtitle, whenLabel(row, now)].filter(Boolean).join(' · ')
}

// ---------- matching and highlighting ----------
const foldChar = (c: string) => c.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
export const fold = (s: string) => Array.from(s).map(foldChar).join('')
export const queryWords = (q: string) => fold(q).split(/\s+/).filter(Boolean).slice(0, 6)

/** Every place a query word appears in `text`, merged, as [start, end) ranges on the original text. */
export function matchRanges(text: string, query: string): [number, number][] {
  const words = queryWords(query)
  if (!words.length || !text) return []
  // Fold character by character, remembering where each folded character came from.
  const chars = Array.from(text)
  let folded = ''
  const origin: number[] = []
  let offset = 0
  for (const ch of chars) {
    const f = foldChar(ch)
    for (let i = 0; i < f.length; i++) { folded += f[i]; origin.push(offset) }
    offset += ch.length
  }
  origin.push(offset)
  const ranges: [number, number][] = []
  for (const word of words) {
    let at = folded.indexOf(word)
    while (at >= 0) {
      ranges.push([origin[at], origin[at + word.length] ?? offset])
      at = folded.indexOf(word, at + word.length)
    }
  }
  ranges.sort((a, b) => a[0] - b[0])
  const merged: [number, number][] = []
  for (const r of ranges) {
    const last = merged[merged.length - 1]
    if (last && r[0] <= last[1]) last[1] = Math.max(last[1], r[1])
    else merged.push([r[0], r[1]])
  }
  return merged
}

/** Text with the matched parts wrapped in <mark>. */
export function Highlight({ text, query }: { text: string; query: string }): ReactNode {
  const ranges = matchRanges(text, query)
  if (!ranges.length) return text
  const parts: ReactNode[] = []
  let at = 0
  ranges.forEach(([start, end], i) => {
    if (start > at) parts.push(text.slice(at, start))
    parts.push(<mark className="find-mark" key={i}>{text.slice(start, end)}</mark>)
    at = end
  })
  if (at < text.length) parts.push(text.slice(at))
  return <>{parts}</>
}

/** Edit distance with adjacent swaps, stopping early once it passes `max`. */
export function editDistance(a: string, b: string, max = 2): number {
  if (Math.abs(a.length - b.length) > max) return max + 1
  let prev2: number[] = [], prev = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    const row = [i]
    let best = i
    for (let j = 1; j <= b.length; j++) {
      let v = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1))
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) v = Math.min(v, prev2[j - 2] + 1)
      row.push(v)
      best = Math.min(best, v)
    }
    if (best > max) return max + 1
    prev2 = prev; prev = row
  }
  return prev[b.length]
}
/** Typos allowed for a word of this length: none under 4 letters, one up to 7, then two. */
const allowed = (word: string) => word.length < 4 ? 0 : word.length < 8 ? 1 : 2
/** A typed word matches a word in the text: as a prefix, or as a whole word or prefix with a typo or two. */
export function wordMatches(typed: string, hayWords: string[]): 'exact' | 'prefix' | 'typo' | null {
  let typo = false
  for (const w of hayWords) {
    if (w === typed) return 'exact'
    if (w.startsWith(typed)) return 'prefix'
    const n = allowed(typed)
    if (n && (editDistance(typed, w, n) <= n || (w.length > typed.length && editDistance(typed, w.slice(0, typed.length), n) <= n))) typo = true
  }
  return typo ? 'typo' : null
}

/** How well a local entry (page, setting, action) matches: 0 means no match. Typo tolerant. */
export function localScore(query: string, label: string, keywords = ''): number {
  const words = queryWords(query)
  if (!words.length) return 0
  const l = fold(label), k = fold(keywords), q = words.join(' ')
  if (l === q) return 950
  if (l.startsWith(q)) return 600
  if ((' ' + l).includes(' ' + q)) return 320
  const hay = l + ' ' + k
  if (words.every(w => hay.includes(w))) return words.every(w => l.includes(w)) ? 200 : 110
  const labelWords = l.split(/[^a-z0-9]+/).filter(Boolean), hayWords = hay.split(/[^a-z0-9]+/).filter(Boolean)
  const hits = words.map(w => wordMatches(w, hayWords))
  if (hits.every(Boolean)) return words.every(w => wordMatches(w, labelWords)) ? 90 : 60
  return 0
}

// ---------- server search hook ----------
export type FindState = { query: string; rows: FindRow[]; status: 'idle' | 'loading' | 'ready' | 'error'; denied: boolean }
const idle: FindState = { query: '', rows: [], status: 'idle', denied: false }

/**
 * Debounced, cancelable search. The last good rows stay up while the next answer loads, and an
 * answer for an older query is never shown. `zeroState` asks for the caller's open work when the
 * query is empty.
 */
export function useFind(api: SearchApi | undefined, term: string | undefined, query: string,
  { kinds, limit = 20, zeroState = false, delay = 160, enabled = true, attempt = 0 }: { kinds?: readonly FindKind[] | null; limit?: number; zeroState?: boolean; delay?: number; enabled?: boolean; /** Bump to search again (Try again). */ attempt?: number } = {}): FindState {
  const [state, setState] = useState<FindState>(idle)
  const q = query.trim().slice(0, 120)
  const kindKey = kinds?.join(',') ?? ''
  const wanted = enabled && !!api?.find && !!term && (q.length >= 2 || (zeroState && q.length === 0))
  const last = useRef(state)
  last.current = state
  useEffect(() => {
    if (!wanted || !api?.find || !term) return
    const controller = new AbortController()
    let live = true
    const run = () => {
      setState(s => ({ ...s, status: 'loading' }))
      api.find!(term, q, { limit, kinds: kindKey ? kindKey.split(',') as FindKind[] : undefined, signal: controller.signal })
        .then(rows => { if (live) setState({ query: q, rows, status: 'ready', denied: false }) },
          (error: unknown) => {
            if (!live || controller.signal.aborted) return
            setState({ query: q, rows: [], status: 'error', denied: !!(error as { denied?: boolean })?.denied })
          })
    }
    // The zero state and repeat queries go at once; typing waits for a short pause.
    const timer = window.setTimeout(run, q.length === 0 || last.current.query === q ? 0 : delay)
    return () => { live = false; window.clearTimeout(timer); controller.abort() }
  }, [wanted, api, term, q, kindKey, limit, delay, attempt])
  return wanted ? state : idle
}

// ---------- recents, per member, in this browser only ----------
export type RecentItem = { kind: FindKind | 'page'; id: string; title: string; href: string; meta: string; at: number; count?: number }
type RecentStore = { items: RecentItem[]; queries: string[] }
const recentKey = (member: string) => 'tedx.find.v1.' + member
const emptyStore = (): RecentStore => ({ items: [], queries: [] })

export function readRecents(member: string | null | undefined): RecentStore {
  if (!member) return emptyStore()
  try {
    const raw = window.localStorage.getItem(recentKey(member))
    if (!raw) return emptyStore()
    const v = JSON.parse(raw) as Partial<RecentStore>
    const items = Array.isArray(v.items) ? v.items.filter(i => i && typeof i.title === 'string' && typeof i.href === 'string' && /^\/(?!\/)/.test(i.href) && typeof i.id === 'string' && typeof i.at === 'number').slice(0, 30) : []
    const queries = Array.isArray(v.queries) ? v.queries.filter(q => typeof q === 'string' && q.trim().length >= 2).slice(0, 5) : []
    return { items, queries }
  } catch { return emptyStore() }
}
function writeRecents(member: string, store: RecentStore) {
  try { window.localStorage.setItem(recentKey(member), JSON.stringify(store)) } catch { /* Private mode or full storage: recents are a convenience. */ }
}
export function rememberItem(member: string | null | undefined, item: Omit<RecentItem, 'at'>) {
  if (!member) return
  const store = readRecents(member)
  const before = store.items.find(i => i.href === item.href)
  // Keep up to 30 so "opened often" survives a busy week; the palette shows the newest few.
  store.items = [{ ...item, at: Date.now(), count: Math.min((before?.count ?? 0) + 1, 99) }, ...store.items.filter(i => i.href !== item.href)].slice(0, 30)
  writeRecents(member, store)
}

/** Extra rank for something this person opened recently or often (at most about 70). */
export function familiarity(item: RecentItem | undefined, now = Date.now()): number {
  if (!item) return 0
  const days = Math.max(0, (now - item.at) / 86400000)
  return Math.min(item.count ?? 1, 5) * 8 + 30 * Math.exp(-days / 7)
}

/** Server rows re-ranked with this person's own opening history; ties keep the server's order. */
export function personalize(rows: FindRow[], recents: RecentItem[], now = Date.now()): (FindRow & { familiar: boolean })[] {
  const byHref = new Map(recents.map(r => [r.href, r]))
  return rows
    .map((row, index) => { const seen = byHref.get(row.href); return { row, index, score: row.rank + familiarity(seen, now), familiar: !!seen } })
    .sort((a, b) => b.score - a.score || a.index - b.index)
    .map(x => ({ ...x.row, familiar: x.familiar }))
}
export function rememberQuery(member: string | null | undefined, query: string) {
  const q = query.trim().slice(0, 120)
  if (!member || q.length < 2) return
  const store = readRecents(member)
  store.queries = [q, ...store.queries.filter(x => x.toLowerCase() !== q.toLowerCase())].slice(0, 5)
  writeRecents(member, store)
}
export function forgetRecents(member: string | null | undefined) {
  if (!member) return
  try { window.localStorage.removeItem(recentKey(member)) } catch { /* nothing to clear */ }
}
