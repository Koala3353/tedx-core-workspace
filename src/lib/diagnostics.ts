/**
 * Technical details for tickets sent to the developer (Request a feature, Message the developer).
 *
 * Started once at boot (main.tsx; the shell also starts it, so harnesses get it too). Keeps small in-memory ring
 * buffers, never written to storage and never sent on its own:
 *   errors   last 20 client errors (the same message and short stack errorReport sends to log_client_error)
 *   calls    last 20 failed network or RPC calls: function or table name, HTTP status, Postgres/PostgREST code and
 *            message. Never request bodies, headers, tokens or query strings.
 *   routes   last 15 pages visited, path only; ids in paths become ":id"
 *   console  last 20 console.error / console.warn messages, truncated
 * collectDiagnostics() takes a snapshot when a ticket is sent: app build, time zone, locale, browser and device
 * basics, display and accessibility settings, connection, storage and notification state, the current page and the
 * person's role (no names or emails), plus the buffers unless the person switched logs off. Every log text goes
 * through redact(): emails, URL queries, tokens, long ids and long numbers are removed. The server scrubs again
 * (migration 20261208210000_ticket_diagnostics.sql) and caps the object at 32 KB.
 */

import { stripBase } from './basePath'

export type DiagnosticError = { at: string; kind: string; message: string; stack: string | null; route: string }
export type DiagnosticCall = { at: string; name: string; status: number; code: string | null; message: string | null; route: string }
export type DiagnosticRoute = { at: string; path: string }
export type DiagnosticConsole = { at: string; level: 'error' | 'warn'; message: string }

export type DiagnosticDevice = {
  browser: string; browserVersion: string | null; os: string; osVersion: string | null; deviceType: 'phone' | 'tablet' | 'desktop'
  userAgent: string
  screen: string; viewport: string; pixelRatio: number; orientation: string | null
  colorScheme: 'dark' | 'light'; reducedMotion: boolean; textScale: number
  standalone: boolean; online: boolean; connection: string | null
  memoryGb: number | null; cores: number | null
  storage: { local: boolean; session: boolean; indexedDb: boolean; cookies: boolean }
  serviceWorker: 'active' | 'installed, not controlling' | 'unsupported'
  notifications: string
}

export type Diagnostics = {
  version: 1
  capturedAt: string
  timezone: string; locale: string
  app: { build: string; mode: string }
  device: DiagnosticDevice
  page: { route: string }
  account: { role: string; committee?: string | null }
  logsIncluded: boolean
  /** The error that opened the form (error page "Message the developer"), if any. */
  trigger: DiagnosticError | null
  errors: DiagnosticError[]
  calls: DiagnosticCall[]
  routes: DiagnosticRoute[]
  console: DiagnosticConsole[]
}

const MAX_ERRORS = 20, MAX_CALLS = 20, MAX_ROUTES = 15, MAX_CONSOLE = 20
const errors: DiagnosticError[] = []
const calls: DiagnosticCall[] = []
const routes: DiagnosticRoute[] = []
const consoleLines: DiagnosticConsole[] = []
let started = false
let lastRoute = ''

const now = () => new Date().toISOString()
const push = <T,>(list: T[], item: T, max: number) => { list.push(item); if (list.length > max) list.splice(0, list.length - max) }

/** Removes anything that looks like an email, URL query, token, long id or long number. */
export function redact(text: string, limit: number): string {
  return String(text)
    .replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, '[email]')
    .replace(/((?:https?:\/\/|\/)[^\s?#'"()]*)[?#][^\s'"()]*/g, '$1')
    .replace(/eyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+){0,2}/g, '[token]')
    .replace(/\b(?:Bearer|apikey|token|key|secret|password)[=:\s]+\S+/gi, '[token]')
    .replace(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi, '[id]')
    .replace(/[A-Za-z0-9_+/=-]{32,}/g, '[token]')
    .replace(/\b(?=[A-Za-z0-9_-]*\d)(?=[A-Za-z0-9_-]*[A-Za-z])[A-Za-z0-9_-]{20,}\b/g, '[id]')
    .replace(/\d{7,}/g, '[number]')
    .trim().slice(0, limit)
}

/** A path with ids swapped for ":id" and no query or hash. */
export function cleanPath(path: string): string {
  const base = (path.split(/[?#]/)[0] || '/').slice(0, 200)
  return base.split('/').map(part => /^[0-9a-f]{8}-[0-9a-f]{4}-/i.test(part) || /^\d{3,}$/.test(part) || (part.length >= 16 && /\d/.test(part) && /[a-z]/i.test(part)) ? ':id' : part).join('/')
}

/** The current page as diagnostics record it (path only, ids hidden). */
export function currentRoute(): string { return routeNow() }

function routeNow(): string {
  if (lastRoute) return lastRoute
  return typeof window === 'undefined' ? '' : cleanPath(stripBase(window.location.pathname))
}

/** One client error (errorReport.reportError calls this for every error it sees). */
export function recordError(kind: string, message: string, stack?: string | null): void {
  try {
    const clean = redact(message, 300)
    if (!clean) return
    const last = errors[errors.length - 1]
    if (last && last.message === clean && Date.now() - Date.parse(last.at) < 2000) return
    push(errors, { at: now(), kind, message: clean, stack: stack ? redact(stack, 800) || null : null, route: routeNow() }, MAX_ERRORS)
  } catch { /* Never break the page. */ }
}

/** One failed network or RPC call. Name is the function or table, never a full URL. */
export function recordFailedCall(name: string, status: number, code?: string | null, message?: string | null): void {
  try {
    push(calls, { at: now(), name: redact(name, 80) || 'unknown', status, code: code ? redact(code, 40) : null, message: message ? redact(message, 200) || null : null, route: routeNow() }, MAX_CALLS)
  } catch { /* Never break the page. */ }
}

/** The page the person is on. Repeats are ignored. */
export function recordRoute(pathname: string): void {
  const path = cleanPath(pathname)
  lastRoute = path
  if (routes[routes.length - 1]?.path === path) return
  push(routes, { at: now(), path }, MAX_ROUTES)
}

/** What a Supabase URL was for: "rpc create_feature_request", "table tasks", "function send-email", "storage", "auth token". */
export function callName(url: string): string {
  try {
    const u = new URL(url, typeof window === 'undefined' ? 'http://localhost' : window.location.href)
    const p = u.pathname
    let m = /\/rest\/v1\/rpc\/([\w-]+)/.exec(p); if (m) return `rpc ${m[1]}`
    m = /\/rest\/v1\/([\w-]+)/.exec(p); if (m) return `table ${m[1]}`
    m = /\/functions\/v1\/([\w-]+)/.exec(p); if (m) return `function ${m[1]}`
    m = /\/storage\/v1\/object\/(?:sign\/|public\/|upload\/sign\/)?([\w-]+)/.exec(p); if (m) return `storage ${m[1]}`
    m = /\/auth\/v1\/([\w-]+)/.exec(p); if (m) return `auth ${m[1]}`
    return `${u.host === (typeof window === 'undefined' ? '' : window.location.host) ? '' : u.host}${cleanPath(p)}`.slice(0, 80)
  } catch { return 'unknown' }
}

/** Wraps fetch so failed responses (status 400+) and network failures land in the calls buffer. */
export function trackFailedCalls(inner: typeof fetch): typeof fetch {
  return async (input, init) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url
    try {
      const response = await inner(input, init)
      if (response.status >= 400) {
        const name = callName(url)
        if ((response.headers.get('content-type') ?? '').includes('json')) {
          response.clone().json()
            .then((body: { code?: unknown; message?: unknown; error?: unknown; error_code?: unknown }) => {
              const code = typeof body?.code === 'string' ? body.code : typeof body?.error_code === 'string' ? body.error_code : null
              const message = typeof body?.message === 'string' ? body.message : typeof body?.error === 'string' ? body.error : null
              recordFailedCall(name, response.status, code, message)
            })
            .catch(() => recordFailedCall(name, response.status))
        } else recordFailedCall(name, response.status)
      }
      return response
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) recordFailedCall(callName(url), 0, 'NETWORK', error instanceof Error ? error.message : null)
      throw error
    }
  }
}

function consoleText(args: unknown[]): string {
  return args.map(a => a instanceof Error ? `${a.name}: ${a.message}` : typeof a === 'string' ? a : (() => { try { return JSON.stringify(a) } catch { return String(a) } })())
    .join(' ').replace(/%[sdoOc]/g, '')
}

/** Starts the buffers. Safe to call more than once. */
export function startDiagnostics(): void {
  if (started || typeof window === 'undefined') return
  started = true
  for (const level of ['error', 'warn'] as const) {
    const original = console[level].bind(console)
    console[level] = (...args: unknown[]) => {
      try { push(consoleLines, { at: now(), level, message: redact(consoleText(args), 300) }, MAX_CONSOLE) } catch { /* ignore */ }
      original(...args)
    }
  }
  window.addEventListener('error', event => {
    const e = event.error
    recordError('error', e instanceof Error ? `${e.name}: ${e.message}` : String(event.message ?? ''), e instanceof Error ? shortStack(e) : null)
  })
  window.addEventListener('unhandledrejection', event => {
    const e = event.reason
    recordError('rejection', e instanceof Error ? `${e.name}: ${e.message}` : typeof e === 'string' ? e : 'Unhandled rejection', e instanceof Error ? shortStack(e) : null)
  })
}

export function shortStack(error: Error): string {
  // Chrome frames start with "at "; Firefox and Safari frames look like "name@url:line:col".
  return (error.stack ?? '').split('\n').map(line => line.trim()).filter(line => /^at /.test(line) || /^[^\s@]*@\S+:\d+(?::\d+)?$/.test(line)).slice(0, 5).join('\n')
}

function buildId(): string {
  return /-([A-Za-z0-9_-]{8})\.js$/.exec(import.meta.url)?.[1] ?? 'dev'
}

/** Browser, OS and device type from the user agent (and client hints when there). */
export function parseAgent(agent: string): Pick<DiagnosticDevice, 'browser' | 'browserVersion' | 'os' | 'osVersion' | 'deviceType'> {
  const browsers: Array<[string, RegExp]> = [['Edge', /Edg(?:A|iOS)?\/([\d.]+)/], ['Opera', /OPR\/([\d.]+)/], ['Samsung Internet', /SamsungBrowser\/([\d.]+)/],
    ['Chrome', /(?:Chrome|CriOS)\/([\d.]+)/], ['Firefox', /(?:Firefox|FxiOS)\/([\d.]+)/], ['Safari', /Version\/([\d.]+).*Safari/]]
  let browser = 'Other', browserVersion: string | null = null
  for (const [name, re] of browsers) { const m = re.exec(agent); if (m) { browser = name; browserVersion = m[1].split('.').slice(0, 2).join('.'); break } }
  let os = 'Other', osVersion: string | null = null
  let m: RegExpExecArray | null
  if ((m = /(?:iPhone|iPad|iPod).*? OS ([\d_]+)/.exec(agent))) { os = 'iOS'; osVersion = m[1].replace(/_/g, '.') }
  else if ((m = /Android ([\d.]+)/.exec(agent))) { os = 'Android'; osVersion = m[1] }
  else if ((m = /Mac OS X ([\d_.]+)/.exec(agent))) {
    // iPadOS asks for desktop sites and looks like a Mac, but has touch.
    const touch = typeof navigator !== 'undefined' && navigator.maxTouchPoints > 1
    os = touch ? 'iPadOS' : 'macOS'; osVersion = m[1].replace(/_/g, '.')
  }
  else if ((m = /Windows NT ([\d.]+)/.exec(agent))) { os = 'Windows'; osVersion = m[1] === '10.0' ? '10 or 11' : m[1] }
  else if (/CrOS/.test(agent)) os = 'ChromeOS'
  else if (/Linux/.test(agent)) os = 'Linux'
  const tablet = /iPad|Tablet/.test(agent) || os === 'iPadOS' || (/Android/.test(agent) && !/Mobile/.test(agent))
  const phone = !tablet && /Mobi|iPhone|iPod|Android/.test(agent)
  return { browser, browserVersion, os, osVersion, deviceType: phone ? 'phone' : tablet ? 'tablet' : 'desktop' }
}

function can(test: () => void): boolean { try { test(); return true } catch { return false } }
const media = (q: string) => typeof window.matchMedia === 'function' && window.matchMedia(q).matches

export function deviceDetails(): DiagnosticDevice {
  const nav = navigator as Navigator & { deviceMemory?: number; connection?: { effectiveType?: string; type?: string; saveData?: boolean }; standalone?: boolean }
  const agent = nav.userAgent
  const rootSize = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16
  const connection = nav.connection ? [nav.connection.type, nav.connection.effectiveType, nav.connection.saveData ? 'data saver' : ''].filter(Boolean).join(', ') || null : null
  const notifications = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission
  return {
    ...parseAgent(agent),
    userAgent: redact(agent, 300),
    screen: `${window.screen.width}x${window.screen.height}`,
    viewport: `${window.innerWidth}x${window.innerHeight}`,
    pixelRatio: Math.round((window.devicePixelRatio || 1) * 100) / 100,
    orientation: window.screen.orientation?.type ?? (media('(orientation: portrait)') ? 'portrait' : 'landscape'),
    colorScheme: document.documentElement.dataset.theme === 'light' || (!document.documentElement.dataset.theme && media('(prefers-color-scheme: light)')) ? 'light' : 'dark',
    reducedMotion: media('(prefers-reduced-motion: reduce)'),
    textScale: Math.round((rootSize / 16) * 100) / 100,
    standalone: media('(display-mode: standalone)') || nav.standalone === true,
    online: nav.onLine !== false,
    connection,
    memoryGb: typeof nav.deviceMemory === 'number' ? nav.deviceMemory : null,
    cores: typeof nav.hardwareConcurrency === 'number' ? nav.hardwareConcurrency : null,
    storage: {
      local: can(() => { localStorage.setItem('__diag', '1'); localStorage.removeItem('__diag') }),
      session: can(() => { sessionStorage.setItem('__diag', '1'); sessionStorage.removeItem('__diag') }),
      indexedDb: typeof indexedDB !== 'undefined',
      cookies: nav.cookieEnabled === true,
    },
    serviceWorker: !('serviceWorker' in nav) ? 'unsupported' : nav.serviceWorker.controller ? 'active' : 'installed, not controlling',
    notifications,
  }
}

/** Role from capabilities only. Names, emails and ids are never included. */
export function roleFromCapabilities(capabilities: readonly string[], guest = false): string {
  if (guest) return 'guest'
  if (capabilities.includes('admin.configure')) return 'admin'
  if (capabilities.includes('committee.manage')) return 'head'
  return 'member'
}

/** The snapshot sent with a ticket. Logs (errors, calls, routes, console) only when includeLogs. */
export function collectDiagnostics({ includeLogs, role, trigger = null }: { includeLogs: boolean; role: string; trigger?: DiagnosticError | null }): Diagnostics {
  const intl = Intl.DateTimeFormat().resolvedOptions()
  return {
    version: 1,
    capturedAt: now(),
    timezone: intl.timeZone || 'unknown',
    locale: navigator.language || intl.locale,
    app: { build: buildId(), mode: import.meta.env.MODE },
    device: deviceDetails(),
    page: { route: routeNow() },
    account: { role },
    logsIncluded: includeLogs,
    trigger,
    errors: includeLogs ? errors.slice() : [],
    calls: includeLogs ? calls.slice() : [],
    routes: includeLogs ? routes.slice() : [],
    console: includeLogs ? consoleLines.slice() : [],
  }
}

/** Keeps the JSON under the server's 32 KB cap by dropping the oldest log lines first. */
export function fitDiagnostics(d: Diagnostics, maxChars = 30000): Diagnostics {
  const out = { ...d, errors: d.errors.slice(), calls: d.calls.slice(), routes: d.routes.slice(), console: d.console.slice() }
  const lists = [out.console, out.errors, out.calls, out.routes]
  while (JSON.stringify(out).length > maxChars && lists.some(l => l.length)) {
    for (const l of lists) if (l.length) { l.shift(); break }
  }
  return out
}

const time = (iso: string) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? iso : d.toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', second: '2-digit' }) }

/** One-line device summary: "Chrome 141 on macOS 15.1 (desktop), viewport 1280x720 at 2x". */
export function deviceLine(d: DiagnosticDevice): string {
  return `${d.browser}${d.browserVersion ? ' ' + d.browserVersion : ''} on ${d.os}${d.osVersion ? ' ' + d.osVersion : ''} (${d.deviceType}), viewport ${d.viewport} at ${d.pixelRatio}x`
}

/** Plain-text version, for the developer's "Copy as text". */
export function diagnosticsText(d: Diagnostics): string {
  const v = d.device
  const lines = [
    `Captured ${d.capturedAt} (${d.timezone}, ${d.locale})`,
    `App build ${d.app.build} (${d.app.mode})`,
    `Role ${d.account.role}${d.account.committee ? ', committee ' + d.account.committee : ''}`,
    `Page ${d.page.route}`,
    `Device ${deviceLine(v)}`,
    `Screen ${v.screen}, ${v.orientation ?? 'orientation unknown'}, ${v.colorScheme} theme, text ${Math.round(v.textScale * 100)}%${v.reducedMotion ? ', reduced motion' : ''}`,
    `${v.standalone ? 'Installed app' : 'In the browser'}, ${v.online ? 'online' : 'offline'}${v.connection ? ' (' + v.connection + ')' : ''}`,
    `Memory ${v.memoryGb ?? '?'} GB, ${v.cores ?? '?'} cores`,
    `Storage local ${v.storage.local ? 'yes' : 'no'}, session ${v.storage.session ? 'yes' : 'no'}, IndexedDB ${v.storage.indexedDb ? 'yes' : 'no'}, cookies ${v.storage.cookies ? 'yes' : 'no'}`,
    `Service worker ${v.serviceWorker}, notifications ${v.notifications}`,
    `User agent ${v.userAgent}`,
  ]
  if (d.trigger) lines.push('', 'Error that opened the form', `  ${time(d.trigger.at)} ${d.trigger.route} ${d.trigger.message}`, ...(d.trigger.stack ? d.trigger.stack.split('\n').map(s => '    ' + s) : []))
  if (!d.logsIncluded) lines.push('', 'Logs were not included.')
  else {
    lines.push('', `Errors (${d.errors.length})`, ...d.errors.map(e => `  ${time(e.at)} [${e.kind}] ${e.route} ${e.message}`))
    lines.push('', `Failed calls (${d.calls.length})`, ...d.calls.map(c => `  ${time(c.at)} ${c.name} ${c.status ? 'HTTP ' + c.status : c.code === 'NETWORK' ? 'no response' : 'failed'}${c.code ? ' ' + c.code : ''}${c.message ? ' ' + c.message : ''} (on ${c.route})`))
    lines.push('', `Pages (${d.routes.length})`, ...d.routes.map(r => `  ${time(r.at)} ${r.path}`))
    lines.push('', `Console (${d.console.length})`, ...d.console.map(c => `  ${time(c.at)} ${c.level} ${c.message}`))
  }
  return lines.join('\n')
}

const str = (v: unknown, max = 1000): string | null => (typeof v === 'string' ? v.slice(0, max) : null)
const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const isObj = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v)
const list = <T,>(v: unknown, parse: (x: Record<string, unknown>) => T | null, max: number): T[] =>
  Array.isArray(v) ? v.filter(isObj).map(parse).filter((x): x is T => !!x).slice(-max) : []

function parseError(x: Record<string, unknown>): DiagnosticError | null {
  const message = str(x.message, 400)
  return message ? { at: str(x.at, 40) ?? '', kind: str(x.kind, 20) ?? 'error', message, stack: str(x.stack, 1200), route: str(x.route, 200) ?? '' } : null
}

/** Reads a stored diagnostics object defensively (it came from a browser). Null when it is not one. */
export function parseDiagnostics(v: unknown): Diagnostics | null {
  if (!isObj(v) || !isObj(v.device)) return null
  const d = v.device, s = isObj(d.storage) ? d.storage : {}
  const app = isObj(v.app) ? v.app : {}, page = isObj(v.page) ? v.page : {}, account = isObj(v.account) ? v.account : {}
  return {
    version: 1,
    capturedAt: str(v.capturedAt, 40) ?? '', timezone: str(v.timezone, 80) ?? 'unknown', locale: str(v.locale, 40) ?? 'unknown',
    app: { build: str(app.build, 40) ?? 'unknown', mode: str(app.mode, 20) ?? '' },
    device: {
      browser: str(d.browser, 40) ?? 'Other', browserVersion: str(d.browserVersion, 20), os: str(d.os, 40) ?? 'Other', osVersion: str(d.osVersion, 20),
      deviceType: d.deviceType === 'phone' || d.deviceType === 'tablet' ? d.deviceType : 'desktop', userAgent: str(d.userAgent, 400) ?? '',
      screen: str(d.screen, 20) ?? '?', viewport: str(d.viewport, 20) ?? '?', pixelRatio: num(d.pixelRatio) ?? 1, orientation: str(d.orientation, 40),
      colorScheme: d.colorScheme === 'light' ? 'light' : 'dark', reducedMotion: d.reducedMotion === true, textScale: num(d.textScale) ?? 1,
      standalone: d.standalone === true, online: d.online !== false, connection: str(d.connection, 60),
      memoryGb: num(d.memoryGb), cores: num(d.cores),
      storage: { local: s.local === true, session: s.session === true, indexedDb: s.indexedDb === true, cookies: s.cookies === true },
      serviceWorker: d.serviceWorker === 'active' || d.serviceWorker === 'unsupported' ? d.serviceWorker : 'installed, not controlling',
      notifications: str(d.notifications, 20) ?? 'unknown',
    },
    page: { route: str(page.route, 200) ?? '' },
    account: { role: str(account.role, 20) ?? 'unknown', committee: str(account.committee, 40) },
    logsIncluded: v.logsIncluded === true,
    trigger: isObj(v.trigger) ? parseError(v.trigger) : null,
    errors: list(v.errors, parseError, MAX_ERRORS),
    calls: list(v.calls, x => {
      const name = str(x.name, 80)
      return name ? { at: str(x.at, 40) ?? '', name, status: num(x.status) ?? 0, code: str(x.code, 40), message: str(x.message, 300), route: str(x.route, 200) ?? '' } : null
    }, MAX_CALLS),
    routes: list(v.routes, x => { const path = str(x.path, 200); return path ? { at: str(x.at, 40) ?? '', path } : null }, MAX_ROUTES),
    console: list(v.console, x => { const message = str(x.message, 400); return message ? { at: str(x.at, 40) ?? '', level: x.level === 'warn' ? 'warn' as const : 'error' as const, message } : null }, MAX_CONSOLE),
  }
}

/** For tests and harnesses. */
export function diagnosticsBuffers() { return { errors: errors.slice(), calls: calls.slice(), routes: routes.slice(), console: consoleLines.slice() } }
