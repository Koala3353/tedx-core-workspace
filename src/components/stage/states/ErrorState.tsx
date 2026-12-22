import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { MessageSquareText, Search, TriangleAlert } from 'lucide-react'
import { openDeveloperMessage, type DeveloperMessageDetails } from '../../../features/developer-message/request'
import { BrokenLampArt, NoAccessArt, OfflineArt, SignalLostArt } from './StageArt'
import { Button } from '../Button'
import { toast } from '../../Toast'
import { StageEmptyState } from './EmptyState'

/*
 * When something goes wrong (prototype "When something goes wrong"). One family:
 *  - ErrorPage: a whole page failed. Small dark stage, plain words, Try again (the one red
 *    button), Go to Today, Message the developer (prefilled). Render it inside the app shell.
 *  - NotFoundPage: the 404. An empty stage where a spotlight keeps looking for the page.
 *  - InlineError: one section failed; the rest of the page still works.
 *  - OfflineState and NoAccessState: the smaller versions.
 * "Message the developer" opens Request a feature prefilled as a bug report via openDeveloperMessage()
 * (an email where the workspace cannot open it: before sign-in, guests, offline).
 */

/** The tertiary "Message the developer" button. Pass details to prefill the bug report. */
export function MessageDeveloperButton({ details, label = 'Message the developer', className = 'st-tert' }: { details?: DeveloperMessageDetails; label?: string; className?: string }) {
  return <button type="button" className={className} onClick={() => openDeveloperMessage({ topic: 'broken', details })}>
    <MessageSquareText size={16} strokeWidth={1.75} aria-hidden="true" />{label}
  </button>
}

/** A stage light: a lamp on a rig, one soft beam, haze, a pool of light and the carpet glow. Pauses off screen. */
export function StageLight({ swing = false, dim = false, haze = 6, pool = true, rig = false }: { swing?: boolean; dim?: boolean; haze?: number; pool?: boolean; rig?: boolean }) {
  const ref = useRef<HTMLDivElement>(null)
  const dots = useMemo(() => {
    let seed = 7
    const rnd = () => (seed = (seed * 9301 + 49297) % 233280) / 233280
    return Array.from({ length: haze }, () => ({
      left: `${(40 + rnd() * 20).toFixed(1)}%`, top: `${(18 + rnd() * 62).toFixed(1)}%`,
      ['--s' as string]: `${(2 + rnd() * 2.5).toFixed(1)}px`, ['--d' as string]: `${(11 + rnd() * 9).toFixed(1)}s`,
      ['--dl' as string]: `${(-rnd() * 18).toFixed(1)}s`, ['--dx' as string]: `${(rnd() * 24 - 12).toFixed(1)}px`, ['--o' as string]: (.25 + rnd() * .35).toFixed(2),
    }))
  }, [haze])
  useEffect(() => {
    const node = ref.current
    if (!node) return
    // The pool follows the beam's swing: reach = tan(17deg) x scene height.
    const fit = () => node.style.setProperty('--reach', (Math.tan(17 * Math.PI / 180) * node.offsetHeight * .86).toFixed(1) + 'px')
    fit()
    const size = new ResizeObserver(fit)
    size.observe(node)
    const view = new IntersectionObserver(entries => node.classList.toggle('is-paused', !entries.some(e => e.isIntersecting)))
    view.observe(node)
    return () => { size.disconnect(); view.disconnect() }
  }, [])
  return <div ref={ref} className={`st-light${swing ? ' st-light--swing' : ''}${dim ? ' st-light--dim' : ''}`} aria-hidden="true">
    <div className="st-light__carpet" />
    {pool ? <div className="st-light__pool" /> : null}
    <div className="st-light__beam" />
    <div className="st-light__haze">{dots.map((style, i) => <i key={i} style={style} />)}</div>
    <div className="st-light__vig" />
    {rig ? <><div className="st-light__rig" /><div className="st-light__lamp" /></> : null}
  </div>
}

export type ErrorPageProps = {
  title?: string
  body?: ReactNode
  /** Short code under the actions, e.g. "E-TASK-LOAD". */
  code?: string
  /** The thrown error, for the developer message. */
  error?: unknown
  /** What the person was doing, for the developer message: "Opening a task". */
  doing?: string
  /** Try again. Resolve when the retry finished; the button shows "Trying again…" until then. */
  onRetry?: () => unknown
  /** Where "Go to Today" goes (member-preview pages pass their own prefix). */
  todayHref?: string
  /** Retries already made (when a retry re-mounts this page, pass the count to keep the note). */
  tries?: number
  className?: string
}

/** A whole page failed. Keep it inside the app shell so the header and bottom bar stay. */
export function ErrorPage({ title = "That didn't load.", body = 'Something broke on our side while opening this page, but your work is safe. Try again, and if it keeps happening, tell the developer.', code, error, doing, onRetry, todayHref = '/', tries: initialTries = 0, className }: ErrorPageProps) {
  const id = useId()
  const [tries, setTries] = useState(initialTries)
  const [trying, setTrying] = useState(false)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => { headingRef.current?.focus({ preventScroll: true }) }, [])
  async function retry() {
    if (trying) return
    setTrying(true)
    try { await onRetry?.() } finally {
      setTrying(false)
      setTries(n => n + 1)
    }
  }
  const details: DeveloperMessageDetails = { error, doing, code, title: title.replace(/\.$/, '') }
  const time = new Date().toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })
  return <section className={`st-error${className ? ' ' + className : ''}`} aria-labelledby={id} role="alert">
    <div className="st-error__scene">
      <StageLight dim pool={false} haze={6} />
      <BrokenLampArt width={250} />
    </div>
    <h1 className="st-error__title" id={id} ref={headingRef} tabIndex={-1}>{title}</h1>
    <p className="st-error__body">{body}</p>
    <div className="st-error__actions">
      {onRetry ? <button type="button" className="button" onClick={() => void retry()} disabled={trying} aria-busy={trying || undefined}>
        {trying ? <><span className="pending-spinner" aria-hidden="true" />Trying again…</> : 'Try again'}
      </button> : null}
      <Link className={onRetry ? 'button button--secondary' : 'button'} to={todayHref}>Go to Today</Link>
      <MessageDeveloperButton details={details} />
    </div>
    <p className="st-error__meta" aria-live="polite">{tries ? `Tried ${tries === 1 ? 'once more' : `${tries} more times`} at ${time}. Still not loading.` : code ? `Error ${code}` : null}</p>
  </section>
}

export type NotFoundProps = {
  /** The address that was asked for, shown small under the actions. */
  address?: string
  /** Opens workspace search (the shell's ⌘K palette). Without it the Search button is left out. */
  onSearch?: () => void
  todayHref?: string
  className?: string
}

/** The 404. Phone: a dark stage card on top, words and buttons below. Wide: the words sit on the stage. */
export function NotFoundPage({ address, onSearch, todayHref = '/', className }: NotFoundProps) {
  const id = useId()
  const host = useRef<HTMLElement>(null)
  const [wide, setWide] = useState(false)
  useEffect(() => {
    const node = host.current
    if (!node) return
    const measure = () => setWide(node.clientWidth >= 704)
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(node)
    return () => observer.disconnect()
  }, [])
  const copy = <div className="st-404__copy">
    <span className="st-404__chip">Error 404</span>
    <h1 className="st-error__title" id={id}>This page left the stage.</h1>
    <p className="st-error__body">The link may be old, or the page moved, but nothing is wrong with your account.</p>
    <div className="st-error__actions">
      <Link className="button" to={todayHref}>Back to Today</Link>
      {onSearch ? <button type="button" className="button button--secondary" onClick={onSearch}><Search size={18} strokeWidth={1.75} aria-hidden="true" />Search the workspace</button> : null}
      <MessageDeveloperButton details={{ code: '404', title: 'A page was not found', error: address ? `No page at ${address}` : 'Page not found' }} />
    </div>
    {address ? <p className="st-error__meta">Error 404 · {address}</p> : null}
  </div>
  return <section ref={host} className={`st-404${wide ? ' st-404--wide' : ''}${className ? ' ' + className : ''}`} aria-labelledby={id}>
    <div className="st-404__frame">
      <div className="st-404__scene"><StageLight swing rig haze={wide ? 10 : 6} /></div>
      {wide ? copy : null}
    </div>
    {wide ? null : copy}
  </section>
}

export type InlineErrorProps = {
  title: string
  description?: ReactNode
  /** Try again. The button shows "Loading…" until the promise settles. */
  onRetry?: () => unknown
  /** Extra or replacement actions (shown before Message the developer). */
  action?: ReactNode
  /** Prefill for the developer message; pass the thrown error when you have it. */
  details?: DeveloperMessageDetails
  /** Leave out "Message the developer" (e.g. for a permissions message that is not a bug). */
  noDeveloper?: boolean
  className?: string
}

/** One section failed. The rest of the page still works. */
export function InlineError({ title, description = 'The rest of the page still works, and only this part didn\'t load.', onRetry, action, details, noDeveloper = false, className }: InlineErrorProps) {
  const id = useId()
  const [busy, setBusy] = useState(false)
  async function retry() {
    if (busy) return
    setBusy(true)
    try { await onRetry?.() } finally { setBusy(false) }
  }
  return <section className={`st-inline${className ? ' ' + className : ''}`} role="alert" aria-labelledby={id}>
    <div className="st-inline__top">
      <span className="st-inline__icon" aria-hidden="true"><TriangleAlert size={20} strokeWidth={1.75} /></span>
      <div><h3 className="st-inline__title" id={id}>{title}</h3>{description ? <p className="st-inline__body">{description}</p> : null}</div>
    </div>
    {onRetry || action || !noDeveloper ? <div className="st-inline__actions">
      {onRetry ? <button type="button" className="button button--secondary" onClick={() => void retry()} disabled={busy} aria-busy={busy || undefined}>
        {busy ? <><span className="pending-spinner" aria-hidden="true" />Loading…</> : 'Try again'}
      </button> : null}
      {action}
      {noDeveloper ? null : <MessageDeveloperButton details={{ title, error: details?.error ?? (typeof description === 'string' ? description : undefined), ...details }} />}
    </div> : null}
  </section>
}

/** You're offline. Say what is still showing and what waits on the phone. */
export function OfflineState({ savedAt, waiting = 0, onRetry, level = 2 }: { savedAt?: string; waiting?: number; onRetry?: () => void; level?: 2 | 3 }) {
  return <StageEmptyState level={level} art={<OfflineArt />} title="You're offline"
    description={`${savedAt ? `Showing what was saved at ${savedAt}.` : 'You can still read what\'s here.'} Anything you change waits on this phone and sends when you're back.`}
    action={<>{waiting > 0 ? <span className="st-chip">{waiting} {waiting === 1 ? 'change' : 'changes'} waiting</span> : null}
      {onRetry ? <button type="button" className="button button--secondary" onClick={onRetry}>Try again</button> : null}</>} />
}

export type OfflinePageProps = {
  /** Checks the connection again. Resolve true when back online. */
  onRetry: () => Promise<boolean>
  /** "Go to Today": shows the saved copy of Today. Leave out outside the app shell. */
  onToday?: () => void
  /** Last time the app talked to the server, if known. */
  lastSyncedAt?: number | null
  /** Tertiary "Sign out of this browser" link. */
  onSignOut?: () => void
  signingOut?: boolean
  /** Shown under the actions, e.g. a sign-out error. */
  note?: ReactNode
  headingRef?: React.Ref<HTMLHeadingElement>
  className?: string
}

const syncedLabel = (at: number) => {
  const now = Date.now()
  const time = new Date(at).toLocaleTimeString('en-PH', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })
  const minutes = Math.round((now - at) / 60_000)
  if (minutes < 1) return 'Last synced just now.'
  if (minutes < 60) return `Last synced ${minutes} ${minutes === 1 ? 'minute' : 'minutes'} ago, at ${time}.`
  const sameDay = new Date(at).toDateString() === new Date(now).toDateString()
  return sameDay ? `Last synced at ${time}.` : `Last synced ${new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' })}, ${time}.`
}

/**
 * The whole app lost its connection. Same family as ErrorPage: a small dark stage, plain words,
 * one red "Try again". Retries by itself the moment the browser says it is back online, then
 * shows a "Back online" toast. Render it inside the app shell so the header and bottom bar stay.
 */
export function OfflinePage({ onRetry, onToday, lastSyncedAt, onSignOut, signingOut, note, headingRef, className }: OfflinePageProps) {
  const id = useId()
  const [tries, setTries] = useState(0)
  const [still, setStill] = useState(false)
  const [auto, setAuto] = useState(false)
  const busy = useRef(false)
  const retryRef = useRef(onRetry)
  useEffect(() => { retryRef.current = onRetry }, [onRetry])
  async function attempt(): Promise<boolean> {
    if (busy.current) return false
    busy.current = true
    try {
      const ok = await retryRef.current()
      setStill(!ok); setTries(n => n + 1)
      if (ok) toast('Back online.')
      return ok
    } finally { busy.current = false }
  }
  const attemptRef = useRef(attempt)
  useEffect(() => { attemptRef.current = attempt })
  useEffect(() => {
    // The browser says the network is back: try straight away, no tap needed.
    const back = () => { setAuto(true); void attemptRef.current().finally(() => setAuto(false)) }
    window.addEventListener('online', back)
    return () => window.removeEventListener('online', back)
  }, [])
  return <section className={`st-error st-offline${className ? ' ' + className : ''}`} aria-labelledby={id}>
    <div className="st-error__scene st-offline__scene">
      <StageLight dim pool={false} haze={5} />
      <SignalLostArt />
    </div>
    <h1 className="st-error__title" id={id} ref={headingRef} tabIndex={-1}>You're offline.</h1>
    <p className="st-error__body">This device lost its internet connection. Your work here is safe, and we'll reconnect as soon as you're back.</p>
    <div className="st-error__actions">
      <Button variant="primary" onClick={() => attempt()} pending={auto || undefined} pendingLabel="Reconnecting…" successLabel="Back online">Try again</Button>
      {onToday ? <button type="button" className="button button--secondary" onClick={onToday}>Go to Today</button> : null}
      <MessageDeveloperButton details={{ title: 'The app says I am offline', doing: 'Using the workspace', error: `navigator.onLine=${typeof navigator === 'undefined' ? 'unknown' : String(navigator.onLine)}` }} />
    </div>
    <p className="st-error__meta st-offline__meta" aria-live="polite">
      {still ? `Still offline${tries > 1 ? ` after ${tries} tries` : ''}. Check your Wi-Fi or mobile data. ` : ''}
      {lastSyncedAt ? syncedLabel(lastSyncedAt) : null}
    </p>
    {note ? <div className="st-offline__note" role="alert">{note}</div> : null}
    {onSignOut ? <p className="st-offline__leave">On a shared computer? <button type="button" className="st-offline__link" disabled={signingOut} onClick={onSignOut}>{signingOut ? 'Signing out…' : 'Sign out of this browser'}</button></p> : null}
  </section>
}

/** A page this person can't open: who it is for, and who to ask. */
export function NoAccessState({ title = "You don't have access to this page", description, contact, todayHref = '/', level = 2 }: {
  title?: string
  /** Who the page is for, in plain words: "Budget requests are for Finance (FIN) and the PMs." */
  description: ReactNode
  /** The person to ask; `href` is a mailto: or a workspace link. */
  contact?: { name: string; href: string }
  todayHref?: string
  level?: 2 | 3
}) {
  const first = contact?.name.split(' ')[0]
  return <StageEmptyState level={level} art={<NoAccessArt />} title={title} description={description}
    action={<>{contact ? contact.href.startsWith('/') ? <Link className="button button--secondary" to={contact.href}>Message {first}</Link>
      : <a className="button button--secondary" href={contact.href}>Message {first}</a> : null}
      <Link className="button button--quiet" to={todayHref}>Go to Today</Link></>} />
}

