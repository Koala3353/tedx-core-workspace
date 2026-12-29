import { useEffect, useState } from 'react'

/**
 * Stale-while-revalidate memory for page reads.
 *
 * A page that was open a moment ago shows its last result at once on a return visit, while a
 * fresh read runs in the background and replaces it when it arrives. A link the pointer rests
 * on (or a finger lands on) can start the read early, so the page often opens with data.
 *
 * Safety rules:
 *  - memory only. The one exception is lastVisit.ts, which keeps a few everyday lists on the device
 *    so the app reopens on them; its own rules are written there;
 *  - every entry belongs to one owner (member or guest id plus term). The workspace loader sets
 *    the owner after each access check; a different owner, a sign-out or a denied check empties
 *    the cache, and a read that finishes after the owner changed is dropped;
 *  - a write anywhere in the app (see requestDedupe's onWrite) marks every entry stale, so a
 *    read after a save never reuses a result from before it (the old value may still be shown
 *    while the fresh one loads, exactly like a background refresh);
 *  - the server still checks access on every read; this only decides what to show meanwhile.
 */
type Entry = { value?: { v: unknown }; at: number; generation: number; pending?: Promise<unknown>; pendingGeneration?: number }

const MAX_ENTRIES = 80
const entries = new Map<string, Entry>()
let owner = ''
let generation = 0

/** Sets who the cached reads belong to; anyone else's entries are dropped. '' clears. */
export function setReadCacheOwner(id: string): void {
  if (id === owner) return
  owner = id
  entries.clear()
  generation++
}
export function clearReadCache(): void { setReadCacheOwner('') }

/** Called after any write: nothing cached is fresh any more, and in-flight reads aren't joined. */
export function markReadCacheStale(): void { generation++ }

const keyOf = (name: string, args: readonly unknown[]) => owner + '\u0001' + name + '\u0001' + JSON.stringify(args)

function remember(key: string, entry: Entry) {
  entries.delete(key)
  entries.set(key, entry)
  while (entries.size > MAX_ENTRIES) entries.delete(entries.keys().next().value as string)
}

/** The results shown lately, newest first, for lastVisit.ts. */
export function recentReads(maxAgeMs = 86_400_000): [name: string, args: string, value: unknown][] {
  return [...entries].reverse().flatMap(([key, entry]) => {
    const [, name, args] = key.split('\u0001')
    return entry.value && entry.at > 0 && Date.now() - entry.at < maxAgeMs ? [[name, args, entry.value.v] as [string, string, unknown]] : []
  })
}
/** Puts back results from the last visit. They count as stale: shown at once, then read again. */
export function restoreReads(reads: readonly (readonly [name: string, args: string, value: unknown])[]): void {
  for (const [name, args, value] of [...reads].reverse()) remember(owner + '\u0001' + name + '\u0001' + args, { value: { v: value }, at: 0, generation: -1 })
}

/** The last successful result for this read, however old (undefined when none). */
export function peekRead<T>(name: string, args: readonly unknown[]): T | undefined {
  if (!owner) return undefined
  return entries.get(keyOf(name, args))?.value?.v as T | undefined
}

/**
 * Runs `load` unless a result younger than `maxAgeMs` (with no write since) is cached, or the
 * same read is already in flight (started after the last write). Without an owner it just loads.
 */
export function cachedRead<T>(name: string, args: readonly unknown[], load: () => Promise<T>, { maxAgeMs = 0 }: { maxAgeMs?: number } = {}): Promise<T> {
  if (!owner) return load()
  const key = keyOf(name, args), startedOwner = owner, startedGeneration = generation
  const entry = entries.get(key)
  if (entry?.value && entry.generation === generation && Date.now() - entry.at < maxAgeMs) return Promise.resolve(entry.value.v as T)
  if (entry?.pending && entry.pendingGeneration === generation) return entry.pending as Promise<T>
  const pending = load()
  const current: Entry = entry ?? { at: 0, generation: -1 }
  current.pending = pending
  current.pendingGeneration = startedGeneration
  remember(key, current)
  pending.then(value => {
    if (current.pending === pending) { current.pending = undefined; current.pendingGeneration = undefined }
    // The person or term changed while this was loading: never keep it.
    if (owner !== startedOwner) return
    // Keep the newest result; one from before a write is still shown, but not counted as fresh.
    if (!current.value || startedGeneration >= current.generation) { current.value = { v: value }; current.at = Date.now(); current.generation = startedGeneration }
  }, () => { if (current.pending === pending) { current.pending = undefined; current.pendingGeneration = undefined } })
  return pending
}

/** Starts a read early (link intent). Failures are ignored; the page reads again itself. */
export function prefetchRead<T>(name: string, args: readonly unknown[], load: () => Promise<T>): void {
  if (!owner) return
  void cachedRead(name, args, load, { maxAgeMs: PREFETCH_FRESH_MS }).catch(() => undefined)
}

/** A prefetched or just-loaded result this young is used without reading again on mount. */
export const PREFETCH_FRESH_MS = 10_000

/**
 * For pages that keep their own state: hands `onValue` the last result at once (a return visit),
 * then the fresh one. `epoch` > 0 is a refresh: it always reads from the server and never replays
 * an older result over what is on screen. When a refresh fails after a cached result was shown,
 * that result stays; `onError` runs only when there was nothing to show. Returns the cleanup.
 */
export function followRead<T>(name: string, args: readonly unknown[], load: () => Promise<T>, onValue: (value: T) => void, onError: (error: unknown) => void, epoch = 0): () => void {
  let live = true
  const last = epoch > 0 ? undefined : peekRead<T>(name, args)
  const kept = last !== undefined && last !== null
  if (kept) onValue(last)
  cachedRead(name, args, load, { maxAgeMs: epoch > 0 ? 0 : PREFETCH_FRESH_MS }).then(
    value => { if (live && (!kept || value !== last)) onValue(value) },
    (error: unknown) => { if (live && !kept) onError(error) })
  return () => { live = false }
}

export type CachedState<T> = { value: T | undefined; error: boolean }

/**
 * Loads `name(args)` with stale-while-revalidate: renders the cached result immediately, then
 * replaces it with the fresh one. `epoch` > 0 (a refresh) always reads from the server. `args`
 * null skips loading. Errors keep the cached value when there is one.
 */
export function useCachedRead<T>(name: string, args: readonly unknown[] | null, load: () => Promise<T>, epoch = 0): CachedState<T> {
  const signature = args ? JSON.stringify(args) : null
  const [state, setState] = useState<{ signature: string | null; value: T | undefined; error: boolean }>(() => ({ signature, value: args ? peekRead<T>(name, args) : undefined, error: false }))
  const latest = useLatest(load)
  useEffect(() => {
    if (signature === null) return
    let live = true
    const parsed = JSON.parse(signature) as unknown[]
    // A new scope (other term or record) shows its own cached result, or nothing, at once.
    setState(previous => previous.signature === signature ? previous : { signature, value: peekRead<T>(name, parsed), error: false })
    cachedRead(name, parsed, () => latest.current(), { maxAgeMs: epoch > 0 ? 0 : PREFETCH_FRESH_MS })
      .then(value => { if (live) setState({ signature, value, error: false }) },
        () => { if (live) setState(previous => ({ signature, value: previous.signature === signature ? previous.value : undefined, error: true })) })
    return () => { live = false }
  }, [name, signature, epoch, latest])
  return state.signature === signature ? { value: state.value, error: state.error } : { value: signature === null ? undefined : peekRead<T>(name, JSON.parse(signature) as unknown[]), error: false }
}

function useLatest<T>(value: T): { current: T } {
  const [ref] = useState(() => ({ current: value }))
  useEffect(() => { ref.current = value })
  return ref
}
