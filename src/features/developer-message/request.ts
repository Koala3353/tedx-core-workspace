import { developerContact } from '../../components/TedxLockup'
import { appPath } from '../../lib/basePath'
import { browserFamily, scrub } from '../../lib/errorReport'
import { cleanPath, currentRoute, redact, shortStack, type DiagnosticError } from '../../lib/diagnostics'

/*
 * "Message the developer" from anywhere: error pages, inline errors, the offline page, Help, the sidebar.
 * There is one place to contact the developer: the Request a feature page (/feature-requests). This module
 * opens it prefilled:
 *
 *   openDeveloperMessage({ details: { error, code: 'E-TASK-LOAD', doing: 'Opening a task' } })
 *
 * With details (an error) the page opens as "Something is broken" with the summary, what happened (the
 * error text and code) and the page address filled in. Without details it opens as "A question or message".
 * Everything stays visible and editable before it is sent.
 *
 * The signed-in shell registers how to get there (registerContactDeveloper). Where the workspace cannot
 * open the page (signed out, access denied, guests, the start-up error page, offline), it opens an email
 * to the developer instead, with the same details in the body.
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
  /** Short title, e.g. "Tasks didn't load". */
  title?: string
}

/** What the Request a feature page fills in. Carried in the navigation state, never in the address. */
export type ContactPrefill = {
  kind: 'bug' | 'message' | null
  title: string
  details: string
  pageUrl: string
  /** The error that opened the form, attached to the ticket's technical details (redacted). */
  error: DiagnosticError | null
}

/** Key of the prefill in react-router's location.state. */
export const CONTACT_STATE_KEY = 'contactDeveloper'
export const CONTACT_PATH = '/feature-requests'

type ContactNavigator = {
  /** The current app path (router pathname), e.g. "/tasks/123". */
  path(): string
  go(to: string, state: Record<string, unknown>): void
}
let contact: ContactNavigator | null = null

/** The signed-in shell (core members only) registers navigation to the page. Returns the unregister. */
export function registerContactDeveloper(navigator: ContactNavigator): () => void {
  contact = navigator
  return () => { if (contact === navigator) contact = null }
}

const pageTitle = () => (typeof document === 'undefined' ? '' : document.title.split(' · ')[0] || 'the workspace').trim()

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

/** The prefill for a contact from this page, optionally about an error. */
export function contactPrefill({ details, choose = false, pageUrl }: { details?: DeveloperMessageDetails; choose?: boolean; pageUrl: string }): ContactPrefill {
  if (!details) return { kind: choose ? null : 'message', title: '', details: '', pageUrl, error: null }
  const where = pageTitle()
  const error = [errorText(details.error), details.code ? `(code ${details.code})` : ''].filter(Boolean).join(' ')
  const doing = details.doing ? details.doing.charAt(0).toLowerCase() + details.doing.slice(1) : ''
  const lines = [
    doing ? `I was ${doing} when an error page showed up.` : 'An error page showed up.',
    error ? `Error shown: ${error}` : '',
    details.route ? `Route: ${details.route}` : '',
  ].filter(Boolean)
  return {
    kind: 'bug',
    title: (details.title || (where ? `Error on ${where}` : 'Error page')).slice(0, 140),
    details: lines.join('\n').slice(0, 4000),
    pageUrl,
    error: triggerError(details),
  }
}

/** The error behind an error page, in the diagnostics shape. Null when there is no error text. */
function triggerError(details: DeveloperMessageDetails): DiagnosticError | null {
  const message = [errorText(details.error), details.code ? `(code ${details.code})` : ''].filter(Boolean).join(' ')
  if (!message) return null
  const kind = details.error instanceof Error ? details.error.name : details.code ? 'error page' : 'error'
  return {
    at: new Date().toISOString(), kind: redact(kind, 40) || 'error', message: redact(message, 300),
    stack: details.error instanceof Error ? redact(shortStack(details.error), 800) || null : null,
    route: details.route ? redact(details.route, 200) : contact ? cleanPath(contact.path()) : currentRoute(),
  }
}

function deviceLine(): string {
  if (typeof navigator === 'undefined') return ''
  const agent = navigator.userAgent
  const os = /iPhone/.test(agent) ? 'iPhone' : /iPad/.test(agent) ? 'iPad' : /Android/.test(agent) ? 'Android phone'
    : /Mac/.test(agent) ? 'Mac' : /Windows/.test(agent) ? 'Windows PC' : /Linux|CrOS/.test(agent) ? 'Computer' : 'Unknown device'
  return `${os}, ${browserFamily(agent).replace(' mobile', '')}, ${window.innerWidth}x${window.innerHeight}`
}

/** An email to the developer with the same details, for people who cannot open the page. */
export function developerMessageMailto(prefill: ContactPrefill): string {
  const time = new Date().toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', hour12: true, minute: '2-digit', timeZone: 'Asia/Manila' })
  const subject = prefill.title || (prefill.kind === 'bug' ? 'Something is broken in the TEDx workspace' : 'A question about the TEDx workspace')
  const body = [
    `Hi ${developerContact.name.split(' ')[0]},`,
    '',
    prefill.details || '',
    '',
    `Page: ${prefill.pageUrl}`,
    `Time: ${time}, Manila`,
    `Device: ${deviceLine()}`,
  ].join('\n')
  return `mailto:${developerContact.email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
}

/**
 * Open the Request a feature page prefilled (a bug when there are error details, a question or message
 * otherwise). `choose: true` leaves the kind for the person to pick. Falls back to an email when the page
 * cannot be opened here.
 */
export function openDeveloperMessage({ details, choose }: { topic?: DeveloperTopicChoice; details?: DeveloperMessageDetails; choose?: boolean } = {}): void {
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false
  const from = contact?.path() ?? ''
  const pageUrl = scrub(typeof window === 'undefined' ? from : contact ? window.location.origin + appPath(from) : window.location.href, 500)
  const prefill = contactPrefill({ details, choose, pageUrl })
  if (contact && !offline) {
    contact.go(`${CONTACT_PATH}?from=${encodeURIComponent(from)}`, { [CONTACT_STATE_KEY]: prefill })
    return
  }
  window.location.href = developerMessageMailto(prefill)
}

/** Reads a prefill from react-router's location.state, if it is one. */
export function readContactPrefill(state: unknown): ContactPrefill | null {
  if (!state || typeof state !== 'object' || !(CONTACT_STATE_KEY in state)) return null
  const v = (state as Record<string, unknown>)[CONTACT_STATE_KEY]
  if (!v || typeof v !== 'object') return null
  const p = v as Record<string, unknown>
  const kind = p.kind === 'bug' || p.kind === 'message' ? p.kind : null
  const str = (x: unknown, max: number) => (typeof x === 'string' ? x.slice(0, max) : '')
  const e = p.error && typeof p.error === 'object' ? p.error as Record<string, unknown> : null
  const error: DiagnosticError | null = e && typeof e.message === 'string' && e.message
    ? { at: str(e.at, 40), kind: str(e.kind, 40) || 'error', message: str(e.message, 300), stack: str(e.stack, 1200) || null, route: str(e.route, 200) }
    : null
  return { kind, title: str(p.title, 140), details: str(p.details, 4000), pageUrl: str(p.pageUrl, 500), error }
}
