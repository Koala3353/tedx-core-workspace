import { useSyncExternalStore } from 'react'
import { browserFamily, scrub } from '../../lib/errorReport'

/*
 * Open the "Message the developer" sheet from anywhere: error pages, inline errors, the account
 * menu. The shell mounts <DeveloperMessageHost> once; this module only holds what to open.
 *
 *   openDeveloperMessage({ topic: 'broken', details: { error, doing: 'Opening a task' } })
 *
 * With details, the sheet opens in "Something is broken" mode with the page address, route,
 * error, time, app version and device filled in, shown and editable before anything is sent.
 */

export type DeveloperTopicChoice = 'broken' | 'confusing' | 'idea'

export type DeveloperMessageDetails = {
  /** The error itself: an Error, a message string, or anything thrown. Scrubbed of emails and tokens. */
  error?: unknown
  /** What the person was doing, in plain words: "Opening a task from Today". */
  doing?: string
  /** A short code shown on the error page, e.g. "E-TASK-LOAD" or "404". */
  code?: string
  /** Overrides the route pattern worked out from the address. */
  route?: string
  /** Short title for the email subject, e.g. "Tasks didn't load". */
  title?: string
}

export type DeveloperMessageRequest = {
  id: number
  topic: DeveloperTopicChoice
  details: DeveloperMessageDetails | null
  /** Element to return focus to on close. */
  opener: HTMLElement | null
}

let current: DeveloperMessageRequest | null = null
let nextId = 1
const listeners = new Set<() => void>()
const emit = () => { for (const listener of listeners) listener() }

export function openDeveloperMessage({ topic, details }: { topic?: DeveloperTopicChoice; details?: DeveloperMessageDetails } = {}): void {
  const opener = typeof document !== 'undefined' && document.activeElement instanceof HTMLElement ? document.activeElement : null
  current = { id: nextId++, topic: topic ?? 'broken', details: details ?? null, opener }
  emit()
}

export function closeDeveloperMessage(): void {
  const opener = current?.opener
  current = null
  emit()
  if (opener?.isConnected) window.setTimeout(() => opener.focus({ preventScroll: true }), 0)
}

const subscribe = (listener: () => void) => { listeners.add(listener); return () => { listeners.delete(listener) } }
export function useDeveloperMessageRequest(): DeveloperMessageRequest | null {
  return useSyncExternalStore(subscribe, () => current, () => null)
}

/* ── Technical details ────────────────────────────────────────────────────────── */

export type TechRow = { key: 'page' | 'route' | 'doing' | 'error' | 'time' | 'version' | 'device'; label: string; value: string }

/** Production chunks carry a content hash in their name; the dev server does not. */
export function appVersion(): string {
  const hash = /-([A-Za-z0-9_-]{8})\.js$/.exec(import.meta.url)?.[1]
  return hash ? `Build ${hash}` : 'Development build'
}

function deviceName(agent: string): string {
  const os = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android phone'
    : /Mac/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows PC' : /Linux|CrOS/.test(agent) ? 'Computer' : 'Unknown device'
  return `${os}, ${browserFamily(agent).replace(' mobile', '')}, ${window.innerWidth}×${window.innerHeight}`
}

export function errorText(error: unknown): string {
  if (error == null) return ''
  if (error instanceof Error) return scrub(error.message || error.name, 300)
  if (typeof error === 'string') return scrub(error, 300)
  if (typeof error === 'object' && 'statusText' in error && 'status' in error) {
    const response = error as { status: unknown; statusText: unknown }
    return scrub(`${String(response.status)} ${String(response.statusText ?? '')}`.trim(), 300)
  }
  try { return scrub(JSON.stringify(error) ?? String(error), 300) } catch { return scrub(String(error), 300) }
}

/** "/tasks/:id" from "/tasks/0b7…" and the route params. */
export function routePattern(pathname: string, params: Record<string, string | undefined>): string {
  let pattern = pathname
  for (const [name, value] of Object.entries(params)) {
    if (!value || name === '*') continue
    pattern = pattern.split('/').map(part => part === value || part === encodeURIComponent(value) ? ':' + name : part).join('/')
  }
  // Anything still id-shaped is a parameter too.
  return pattern.replace(/\/[0-9a-f]{8}-[0-9a-f-]{27}(?=\/|$)/gi, '/:id')
}

export function collectTechRows({ pageAddress, pathname, params, details }: {
  pageAddress: string; pathname: string; params: Record<string, string | undefined>; details: DeveloperMessageDetails | null
}): TechRow[] {
  const when = new Date().toLocaleString('en-PH', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })
  const error = details ? [errorText(details.error), details.code ? `(${details.code})` : ''].filter(Boolean).join(' ') : ''
  const rows: TechRow[] = [
    { key: 'page', label: 'Page', value: scrub(pageAddress, 300) },
    { key: 'route', label: 'Route', value: details?.route ?? routePattern(pathname, params) },
  ]
  if (details?.doing) rows.push({ key: 'doing', label: 'Doing', value: details.doing })
  if (error) rows.push({ key: 'error', label: 'Error', value: error })
  rows.push(
    { key: 'time', label: 'Time', value: `${when}, Manila` },
    { key: 'version', label: 'Version', value: appVersion() },
    { key: 'device', label: 'Device', value: deviceName(navigator.userAgent) },
  )
  return rows
}
