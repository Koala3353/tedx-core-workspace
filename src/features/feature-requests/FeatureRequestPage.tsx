import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useRouteLoaderData, useSearchParams } from 'react-router'
import { Bug, CircleCheck, CloudOff, Inbox, Lightbulb, Mail } from 'lucide-react'
import { pageTitleFor } from '../../app/pageTitle'
import { PageHeading } from '../../components/Page'
import { Button, Card, Checkbox, ChoiceCards, Disclosure, SwitchRow, TextAreaField, TextField, announce, focusFirstInvalid, toast } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { developerContact } from '../../components/TedxLockup'
import { appPath } from '../../lib/basePath'
import { cleanPath, collectDiagnostics, deviceLine, fitDiagnostics, roleFromCapabilities, type Diagnostics } from '../../lib/diagnostics'
import { readContactPrefill, type ContactPrefill } from '../developer-message/request'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { DiagnosticsFacts, DiagnosticsLogs } from '../developer-portal/Diagnostics'
import {
  FeatureRequestsDenied, FeatureRequestsInvalid, FeatureRequestsLimited, FeatureRequestsUnavailable,
  type FeatureKind, type FeatureRequestDetail, type FeatureRequestSummary, type FeatureRequestsApi, type MyFeatureRequests, type ReportUpdates, type UploadedImage,
} from './api'
import { clearDraft, readDraft, readDraftImages, writeDraft, writeDraftImages } from './drafts'
import { deviceSummary } from './images'
import { FeatureStatusText, ImagePicker, firstName, isClosed, kindLabel, newKey, plural, shortDate, statusText, useDraftImages } from './parts'
import { isUnread, useSeen } from './seen'
import { areaFromPath, reportTitle, similarReports } from './words'
import './feature-requests.css'

/*
 * Reporting for everyone (/feature-requests): something is broken, or an idea. One box, an optional picture, and the
 * page and device filled in, so it takes under half a minute on a phone. Everything the person sent is beside the
 * form under My reports. "Message the developer" buttons (error pages, Help, the sidebar) open this page prefilled
 * through openDeveloperMessage() (developer-message/request.ts, carried in location.state).
 * Reports are private to the sender and the developer: suggestions only ever come from the person's own reports.
 * Guests cannot use it and get the developer's email instead.
 */

export const FEATURE_REQUESTS_PATH = '/feature-requests'

const emailDeveloper = <a className="button button--secondary" href={`mailto:${developerContact.email}`}><Mail size={16} aria-hidden="true" />Email the developer</a>

type Load = { state: 'loading' } | { state: 'ready'; data: MyFeatureRequests } | { state: 'error'; error: unknown }

export function FeatureRequestPage({ api, basePath = FEATURE_REQUESTS_PATH }: { api?: FeatureRequestsApi; basePath?: string }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const location = useLocation()
  const prefill = useMemo(() => readContactPrefill(location.state), [location.state])
  const heading = <PageHeading title="Report a problem or idea" description="Tell the developer what is broken or what would help. Only you and the developer can see it." />
  if (!context || isGuest(context)) return <div className="fr-page">{heading}<StageEmptyState framed art="noAccess" title="Email the developer instead"
    description="Guests can't send reports here. Email the developer, or ask the person who shared this workspace with you." action={emailDeveloper} /></div>
  // A new "Message the developer" (new location.key with a prefill) starts a fresh form.
  return <ReportBody key={context.termId + (prefill ? location.key : '')} api={api} termId={context.termId} memberId={context.memberId} heading={heading} basePath={basePath} prefill={prefill}
    role={roleFromCapabilities(context.capabilities)} />
}

function ReportBody({ api, termId, memberId, heading, basePath, prefill, role }: {
  api?: FeatureRequestsApi; termId: string; memberId: string; heading: React.JSX.Element; basePath: string; prefill: ContactPrefill | null; role: string
}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [updates, setUpdates] = useState<ReportUpdates | null>(null)
  const [sent, setSent] = useState<FeatureRequestDetail | null>(null)
  const refresh = useCallback(async () => {
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    try {
      const [data, news] = await Promise.all([api.mine(termId), api.updates?.(termId) ?? null])
      setLoad({ state: 'ready', data }); setUpdates(news)
    } catch (error) { setLoad(l => l.state === 'ready' ? l : { state: 'error', error }) }
  }, [api, termId])
  useEffect(() => {
    void refresh()
    const again = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [refresh])

  if (load.state === 'loading') return <div className="fr-page">{heading}<SectionLoader rows={4} label="Loading your reports" /></div>
  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsUnavailable) return <div className="fr-page">{heading}<StageEmptyState framed art="noRequests" title="Not switched on yet"
      description="Reports aren't ready in this workspace yet. For now, email the developer." action={emailDeveloper} /></div>
    return <div className="fr-page">{heading}<InlineError title="Your reports did not load" onRetry={refresh} /></div>
  }
  const data = load.data
  const developer = data.developerName ? firstName(data.developerName) : 'The developer'
  return <div className="fr-page">
    {heading}
    <div className="fr-two">
      <div className="fr-two__main">
        {sent ? <SentCard request={sent} developer={developer} basePath={basePath} onAnother={() => { setSent(null); announce('New report') }} />
          : data.canSubmit ? <ReportForm api={api!} termId={termId} memberId={memberId} developer={developer} prefill={prefill} role={role} mine={data.items} basePath={basePath}
              onSent={detail => { setSent(detail); void refresh() }} />
          : <StageEmptyState framed art="noAccess" title="Email the developer instead"
              description="Your account can't send reports here right now. Email the developer and they'll reply by email." action={emailDeveloper} />}
      </div>
      <div className="fr-two__side">
        {data.developer ? <Link className="fr-devlink" to="/developer"><Inbox size={18} aria-hidden="true" /><span>Everyone's reports are in your developer portal.</span></Link> : null}
        <MyReports items={data.items} updates={updates} basePath={basePath} />
      </div>
    </div>
  </div>
}

function SentCard({ request, developer, basePath, onAnother }: { request: FeatureRequestDetail; developer: string; basePath: string; onAnother: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  return <Card raised className="fr-sent">
    <CircleCheck className="fr-sent__icon" size={28} aria-hidden="true" />
    <h2 ref={heading} tabIndex={-1}>{developer} has it</h2>
    <ol className="fr-next">
      <li>Your report is now in {developer}'s inbox, and nobody else can see it.</li>
      <li>{request.kind === 'feature' || request.kind === 'improvement' ? 'New ideas can take up to 7 days, and many are ready sooner.' : 'If something is unclear, you will get a question here.'}</li>
      <li>You get a notification when there is a reply or the status changes. You can follow it under My reports.</li>
    </ol>
    <div className="fr-actions">
      <Link className="button button--secondary" to={`${basePath}/${request.id}`}>Open my report</Link>
      <button type="button" className="button button--quiet" onClick={onAnother}>Report something else</button>
    </div>
  </Card>
}

function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine !== false)
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false)
    window.addEventListener('online', on); window.addEventListener('offline', off)
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off) }
  }, [])
  return online
}

/** The page the person was on before this one: the link they came through, or their last page this visit. */
function cameFrom(from: string | null, prefill: ContactPrefill | null, d: Diagnostics): string {
  const here = (p: string) => /^\/feature-requests/.test(p)
  if (from?.startsWith('/') && !from.startsWith('//') && !here(from)) return from.split('#')[0]
  if (prefill?.pageUrl) { try { const p = new URL(prefill.pageUrl).pathname; if (!here(p)) return p } catch { /* Not an address. */ } }
  return d.routes.slice().reverse().find(r => !here(r.path))?.path ?? ''
}
const pageName = (path: string) => {
  const clean = path.split('?')[0]
  if (!clean) return ''
  const { title } = pageTitleFor(clean.replace(/:id/g, '00000000-0000-0000-0000-000000000000'))
  return title === 'Workspace' ? clean : title
}

const kinds = [
  { value: 'bug' as const, label: <span className="fr-kind"><Bug size={18} aria-hidden="true" />Something is broken</span>, hint: 'An error, a wrong number, or a button that does nothing.' },
  { value: 'feature' as const, label: <span className="fr-kind"><Lightbulb size={18} aria-hidden="true" />I have an idea</span>, hint: 'Something new, or something that could work better.' },
]
const words = {
  bug: { label: 'What happened?', hint: 'Say what you tapped and what you saw. A few words are enough.', sample: 'Example: I tapped Save on a task and nothing happened' },
  idea: { label: 'What would help?', hint: 'Describe it in your own words, and say what you would use it for. New ideas can take up to 7 days.', sample: 'Example: A way to copy a task, so I can reuse it every week' },
  message: { label: 'What would you like to ask?', hint: 'The answer comes here, under My reports.', sample: 'Example: How do I add someone to my committee?' },
}

function ReportForm({ api, termId, memberId, developer, prefill, role, mine, basePath, onSent }: {
  api: FeatureRequestsApi; termId: string; memberId: string; developer: string; prefill: ContactPrefill | null; role: string
  mine: FeatureRequestSummary[]; basePath: string; onSent: (d: FeatureRequestDetail) => void
}) {
  const [params] = useSearchParams()
  const form = useRef<HTMLFormElement>(null)
  // A prefilled report keeps its own draft, so it never replaces one the person started themselves.
  const origin = prefill && (prefill.details || prefill.title) ? `${prefill.title}|${prefill.details}` : ''
  const slot = `${memberId}${origin ? ':error' : ''}`
  const snapshot = useCallback(() => collectDiagnostics({ includeLogs: true, role, trigger: prefill?.error ?? null }), [role, prefill])
  const [preview, setPreview] = useState<Diagnostics>(snapshot)
  const [start] = useState(() => {
    const page = cameFrom(params.get('from'), prefill, preview)
    const saved = readDraft(slot, origin)
    return saved ? { ...saved, pagePath: saved.details ? saved.pagePath : page, restored: !!saved.details || saved.uploaded.length > 0 }
      : { key: newKey(), kind: prefill?.kind ?? null, details: prefill?.details ?? '', urgent: false, pagePath: page, includeLogs: true, origin, uploaded: [], at: 0, restored: false }
  })
  const [kind, setKind] = useState<FeatureKind | null>(prefill?.kind ?? start.kind)
  const [details, setDetails] = useState(start.details)
  const [urgent, setUrgent] = useState(start.urgent)
  const [pagePath, setPagePath] = useState(start.pagePath)
  const [includeLogs, setIncludeLogs] = useState(start.includeLogs)
  const [restored, setRestored] = useState(start.restored)
  const [error, setError] = useState<string>()
  const [failed, setFailed] = useState(false)
  const key = useRef(start.key)
  const uploaded = useRef(new Map<string, UploadedImage>(start.uploaded))
  const picker = useDraftImages()
  const { items: pictures, restore } = picker
  const online = useOnline()

  const save = useCallback(() => {
    if (!details.trim() && !pictures.length && !kind) return
    writeDraft(slot, { key: key.current, kind, details, urgent, pagePath, includeLogs, origin, uploaded: [...uploaded.current], at: Date.now() })
  }, [slot, origin, kind, details, urgent, pagePath, includeLogs, pictures.length])
  useEffect(() => { const t = window.setTimeout(save, 300); return () => window.clearTimeout(t) }, [save])
  // Leaving inside those 300 ms still keeps the last words.
  const latest = useRef(save)
  useEffect(() => { latest.current = save }, [save])
  const sent = useRef(false)
  useEffect(() => {
    const keep = () => { if (!sent.current) latest.current() }
    window.addEventListener('pagehide', keep)
    return () => { window.removeEventListener('pagehide', keep); keep() }
  }, [])
  const loadedPictures = useRef(false)
  useEffect(() => {
    let live = true
    void readDraftImages(slot).then(list => { if (!live) return; if (start.at && list.length) { restore(list); setRestored(true) } loadedPictures.current = true })
    return () => { live = false }
  }, [slot, start.at, restore])
  useEffect(() => { if (loadedPictures.current) void writeDraftImages(slot, pictures) }, [slot, pictures])
  const wasOffline = useRef(false)
  useEffect(() => {
    if (!online) wasOffline.current = true
    else if (wasOffline.current) { wasOffline.current = false; if (details.trim()) toast('You are back online, and your report is ready to send.', { tone: 'info' }) }
  }, [online, details])

  const w = kind === 'bug' ? words.bug : kind === 'message' ? words.message : words.idea
  const similar = useMemo(() => similarReports(details, mine), [details, mine])

  function choose(next: FeatureKind) {
    setKind(next)
    requestAnimationFrame(() => document.getElementById('fr-details')?.focus({ preventScroll: false }))
  }
  function startOver() {
    clearDraft(slot); picker.clear(); uploaded.current.clear(); key.current = newKey()
    setKind(null); setDetails(''); setUrgent(false); setRestored(false); setError(undefined); setFailed(false)
    announce('Draft cleared')
  }

  async function submit() {
    if (!kind) return false
    if (details.trim().length < 3) {
      setError(kind === 'bug' ? 'Say what happened first, even in a few words.' : 'Write a few words first.')
      requestAnimationFrame(() => { if (form.current) focusFirstInvalid(form.current) })
      return false
    }
    if (picker.busy) { toast('Wait for the picture to finish loading.', { tone: 'info' }); return false }
    setFailed(false)
    try {
      const images: UploadedImage[] = []
      for (const item of pictures) {
        let done = uploaded.current.get(item.id)
        if (!done) { done = await api.uploadImage(termId, key.current, item); uploaded.current.set(item.id, done); save() }
        images.push(done)
      }
      const page = pagePath.trim()
      const pageUrl = page.startsWith('/') ? window.location.origin + appPath(page) : page
      const facts = collectDiagnostics({ includeLogs, role, trigger: prefill?.error ?? null })
      const detail = await api.create({
        termId, key: key.current, kind, title: reportTitle(details, prefill?.title && details === prefill.details ? prefill.title : null), details: details.trim(),
        area: areaFromPath(page) || null, urgency: urgent ? 'high' : 'normal', linkUrl: null, images,
        // The page the report is about, not this form.
        diagnostics: fitDiagnostics({ ...facts, page: { route: page.startsWith('/') ? cleanPath(page) : facts.page.route } }),
        bug: kind === 'bug' || kind === 'message' ? { expected: null, steps: null, device: deviceSummary() || null, pageUrl: pageUrl.slice(0, 500) || null } : null,
      })
      sent.current = true
      clearDraft(slot)
      onSent(detail)
      return true
    } catch (e) {
      save()
      setFailed(true)
      if (e instanceof FeatureRequestsLimited || e instanceof FeatureRequestsInvalid || e instanceof FeatureRequestsDenied) toast(e.message, { tone: 'error' })
      return false
    }
  }

  // Enter in the page field runs the button, so its pending and sent states show.
  const sendButton = useRef<HTMLButtonElement>(null)
  function onSubmit(event: FormEvent) { event.preventDefault(); sendButton.current?.click() }

  const place = pageName(pagePath)
  const device = preview.device
  return <Card className="fr-form-card">
    <form ref={form} className="fr-form" noValidate onSubmit={onSubmit} onPaste={picker.paste}>
      {kind === 'message' ? <div className="fr-asking"><h2 className="fr-h2">Ask a question</h2>
          <button type="button" className="fr-textbtn" onClick={() => setKind(null)}>Report a problem or idea instead</button></div>
        : <div className="fr-kinds"><ChoiceCards label="What is this about?" value={kind === 'improvement' ? 'feature' : kind} onChange={choose} options={kinds} />
          {kind ? null : <button type="button" className="fr-textbtn" onClick={() => choose('message')}>I have a question instead</button>}</div>}

      {kind ? <>
        {restored ? <p className="fr-callout fr-restored" role="status"><span>Your draft is still here from last time.</span>
          <button type="button" className="fr-textbtn" onClick={startOver}>Start over</button></p> : null}
        <TextAreaField placeholder={w.sample} id="fr-details" label={w.label} hint={w.hint} rows={4} maxLength={4000} value={details} error={error}
          onChange={e => { setDetails(e.currentTarget.value); if (error) setError(undefined) }} />
        {similar.length ? <div className="fr-similar" role="status">
          <p>You already sent something like this. Replying there keeps it in one place.</p>
          <ul>{similar.map(s => <li key={s.id}><Link to={`${basePath}/${s.id}`}>{s.title}</Link> <FeatureStatusText status={s.status} kind={s.kind} /></li>)}</ul>
        </div> : null}
        <ImagePicker picker={picker} label={kind === 'bug' ? 'Add a picture of it (optional)' : 'Add a picture (optional)'} />
        {kind === 'bug' ? <Checkbox label="This is stopping my work right now" checked={urgent} onChange={e => setUrgent(e.currentTarget.checked)} /> : null}

        <Disclosure title="What we attach" meta="See or change" onOpenChange={open => { if (open) setPreview(snapshot()) }}>
          <div className="fr-stack fr-tech">
            <TextField placeholder="Example: Calendar" id="fr-page" label="Page it is about" value={pagePath} maxLength={400} onChange={e => setPagePath(e.currentTarget.value)}
              hint="Change this if it happened somewhere else." />
            <SwitchRow title="Include recent activity" checked={includeLogs} onChange={next => { setIncludeLogs(next); setPreview(snapshot()) }}
              onText={activityLine(preview)} offText="Only the page, device and app version are sent." />
            <p className="fr-hint">Emails, passwords and long ids are removed before anything is sent.</p>
            <DiagnosticsFacts d={{ ...preview, page: { route: pagePath || preview.page.route } }} />
            {includeLogs ? <DiagnosticsLogs d={preview} /> : null}
          </div>
        </Disclosure>
        <p className="fr-attached">Sent with it: {[place ? `the page you were on (${place})` : null, `your device (${device.browser} on ${device.os})`, `the app version (${preview.app.build})`, includeLogs ? 'your recent activity here' : null].filter(Boolean).join(', ')}.</p>

        {!online ? <p className="fr-callout" role="status"><CloudOff size={18} aria-hidden="true" />You are offline. This report stays on this device, and you can send it when you are back.</p>
          : failed ? <p className="fr-callout" role="alert"><CloudOff size={18} aria-hidden="true" />That did not send, but your report is saved on this device. Try again in a moment.</p> : null}
        <div className="fr-submit">
          <Button ref={sendButton} block onClick={() => submit()} disabled={!online} pendingLabel="Sending…" successLabel="Sent">Send to {developer}</Button>
        </div>
      </> : null}
    </form>
  </Card>
}

function activityLine(d: Diagnostics): string {
  const parts = ([[d.errors.length, 'error', 'errors'], [d.calls.length, 'failed action', 'failed actions'], [d.routes.length, 'page visited', 'pages visited']] as const)
    .filter(([n]) => n > 0).map(([n, one, many]) => plural(n, one, many))
  return parts.length ? `Sends ${parts.join(', ')} from this visit.` : `Nothing recorded yet on ${deviceLine(d.device).split(' (')[0]}.`
}

/* ── My reports ─────────────────────────────────────── */

function MyReports({ items, updates, basePath }: { items: FeatureRequestSummary[]; updates: ReportUpdates | null; basePath: string }) {
  const seen = useSeen()
  const unread = (i: FeatureRequestSummary) => isUnread(i, updates, seen)
  const rank = (i: FeatureRequestSummary) => unread(i) ? 0 : i.status === 'needs_info' ? 1 : 2
  const open = items.filter(i => !isClosed(i.status) || unread(i)).sort((a, b) => rank(a) - rank(b) || b.updatedAt.localeCompare(a.updatedAt))
  const old = items.filter(i => !open.includes(i))
  const news = items.filter(unread).length
  const row = (item: FeatureRequestSummary) => {
    const isNew = unread(item)
    const note = updates?.notes[item.id]
    return <li key={item.id}><Link className="fr-row" to={`${basePath}/${item.id}`} data-unread={isNew || undefined}>
      <span className="fr-row__title">{isNew ? <span className="visually-hidden">New: </span> : null}{item.title}</span>
      <span className="fr-row__meta"><FeatureStatusText status={item.status} kind={item.kind} />
        <span>{[kindLabel[item.kind], shortDate(item.createdAt), item.commentCount ? plural(item.commentCount, 'reply', 'replies') : null].filter(Boolean).join(', ')}</span></span>
      {note && item.status !== 'new' ? <span className="fr-row__note">{note}</span> : null}
      {isNew ? <span className="fr-row__new">{item.lastReplyFromDeveloper ? 'New reply' : `Now ${statusText(item.status, item.kind)}`}</span> : null}
    </Link></li>
  }
  return <section className="fr-section" aria-labelledby="fr-mine">
    <div className="fr-section__head"><h2 id="fr-mine" className="fr-h2">My reports</h2>{news ? <span className="fr-news">{plural(news, 'has news', 'have news')}</span> : null}</div>
    {items.length === 0 ? <StageEmptyState compact title="Nothing sent yet" description="You can follow what you send here, with its status and the replies." />
      : <>{open.length ? <ul className="fr-rows">{open.map(row)}</ul> : <p className="fr-muted">Everything you sent is finished.</p>}
        {old.length ? <Disclosure title="Finished" meta={String(old.length)} flush><ul className="fr-rows fr-rows--plain">{old.map(row)}</ul></Disclosure> : null}</>}
  </section>
}
