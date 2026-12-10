import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useRouteLoaderData, useSearchParams } from 'react-router'
import { Bug, CircleCheck, Inbox, Lightbulb, Mail, MessageSquareText, Wrench } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { Button, Card, ChoiceCards, Disclosure, Row, RowList, SegmentedTabs, SelectField, SwitchRow, TextAreaField, TextField, announce, focusFirstInvalid, toast } from '../../components/stage'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import { developerContact } from '../../components/TedxLockup'
import { readContactPrefill, type ContactPrefill } from '../developer-message/request'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import {
  FeatureRequestsDenied, FeatureRequestsInvalid, FeatureRequestsLimited, FeatureRequestsUnavailable,
  type FeatureKind, type FeatureRequestDetail, type FeatureRequestsApi, type FeatureUrgency, type MyFeatureRequests, type UploadedImage,
} from './api'
import { deviceSummary } from './images'
import { collectDiagnostics, fitDiagnostics, roleFromCapabilities, type Diagnostics } from '../../lib/diagnostics'
import { DiagnosticsChips, DiagnosticsFacts, DiagnosticsLogs } from '../developer-portal/Diagnostics'
import { FeatureStatusPill, ImagePicker, kindLabel, plural, shortDate, statusLabel, useDraftImages } from './parts'
import './feature-requests.css'

/*
 * "Request a feature": the one place to contact the developer. Every core member sends a bug report
 * (with screenshots), a new feature idea, an improvement or a question, then follows each one in
 * "Your requests". "Message the developer" buttons (error pages, Help, the sidebar) open this page
 * prefilled through openDeveloperMessage() (developer-message/request.ts, carried in location.state).
 * The server decides who may send (read_my_feature_requests.canSubmit); this page only hides the form.
 * Guests cannot use it and get the developer's email instead.
 */

export const FEATURE_REQUESTS_PATH = '/feature-requests'

export const areas = ['Today', 'Tasks and work', 'Calendar', 'Event', 'Team and committees', 'Desk and reviews', 'Requests', 'Finance', 'Publicity',
  'Announcements', 'Files', 'Admin and settings', 'Sign-in and account', 'Notifications', 'Somewhere else']

/** Best guess of the area from the address the person came from (?from=/tasks/123). */
export function areaFromPath(path: string | null): string {
  if (!path) return ''
  const p = path.toLowerCase()
  const rules: Array<[RegExp, string]> = [[/^\/(today)?\/?$/, 'Today'], [/^\/(tasks|work|deliverables)/, 'Tasks and work'], [/^\/calendar/, 'Calendar'],
    [/^\/event/, 'Event'], [/^\/(team|committee)/, 'Team and committees'], [/^\/(desk|reviews|approvals)/, 'Desk and reviews'], [/^\/requests/, 'Requests'],
    [/^\/finance/, 'Finance'], [/^\/publicity/, 'Publicity'], [/^\/announcements/, 'Announcements'], [/^\/(files|resources)/, 'Files'],
    [/^\/admin|^\/settings/, 'Admin and settings'], [/^\/(account|login)/, 'Sign-in and account'], [/^\/notifications/, 'Notifications']]
  return rules.find(([re]) => re.test(p))?.[1] ?? ''
}

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)))

const kindOptions = [
  { value: 'bug' as const, label: <span className="fr-kind"><Bug size={16} aria-hidden="true" />Something is broken</span>, hint: 'A bug: an error, a wrong number, a button that does nothing.' },
  { value: 'feature' as const, label: <span className="fr-kind"><Lightbulb size={16} aria-hidden="true" />A new feature</span>, hint: 'Something the workspace cannot do yet. Allow up to 7 days.' },
  { value: 'improvement' as const, label: <span className="fr-kind"><Wrench size={16} aria-hidden="true" />Make something better</span>, hint: 'Something that works but is slow, confusing or missing a step. Allow up to 7 days.' },
  { value: 'message' as const, label: <span className="fr-kind"><MessageSquareText size={16} aria-hidden="true" />A question or message</span>, hint: 'Ask how something works, or tell the developer anything else.' },
]

const emailDeveloper = <a className="button button--secondary" href={`mailto:${developerContact.email}`}><Mail size={16} aria-hidden="true" />Email the developer</a>

type Load = { state: 'loading' } | { state: 'ready'; data: MyFeatureRequests } | { state: 'error'; error: unknown }

export function FeatureRequestPage({ api, basePath = FEATURE_REQUESTS_PATH }: { api?: FeatureRequestsApi; basePath?: string }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const location = useLocation()
  const prefill = readContactPrefill(location.state)
  const heading = <PageHeading title="Request a feature" description="Report something broken, ask for something new or send a question. The developer replies here." />
  if (!context || isGuest(context)) return <div className="fr-page">{heading}<StageEmptyState framed art="noAccess" title="Email the developer instead"
    description="Guests can't send requests here. Email the developer, or ask the person who shared this workspace with you." action={emailDeveloper} /></div>
  // A new "Message the developer" (new location.key with a prefill) starts a fresh form.
  return <FeatureRequestBody key={context.termId + (prefill ? location.key : '')} api={api} termId={context.termId} heading={heading} basePath={basePath} prefill={prefill}
    role={roleFromCapabilities(context.capabilities)} />
}

function FeatureRequestBody({ api, termId, heading, basePath, prefill, role }: { api?: FeatureRequestsApi; termId: string; heading: React.JSX.Element; basePath: string; prefill: ContactPrefill | null; role: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [sent, setSent] = useState<FeatureRequestDetail | null>(null)
  const refresh = useCallback(async () => {
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    try { setLoad({ state: 'ready', data: await api.mine(termId) }) } catch (error) { setLoad({ state: 'error', error }) }
  }, [api, termId])
  useEffect(() => { void refresh() }, [refresh])

  if (load.state === 'loading') return <div className="fr-page">{heading}<Skeleton rows={4} label="Loading your requests" /></div>
  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsUnavailable) return <div className="fr-page">{heading}<StageEmptyState framed art="noRequests" title="Not switched on yet"
      description="Requests are not ready in this workspace yet. For now, email the developer." action={emailDeveloper} /></div>
    return <div className="fr-page">{heading}<InlineError title="Your requests did not load" onRetry={refresh} /></div>
  }
  const data = load.data
  const developerName = data.developerName?.split(/\s+/)[0] ?? 'The developer'

  return <div className="fr-page">
    {heading}
    {data.developer ? <Card className="fr-dev-link">
      <Inbox size={20} aria-hidden="true" />
      <p><b>You are the developer.</b> Everyone's requests are in your inbox.</p>
      <Link className="button button--secondary button--sm" to="/developer">Open the developer portal</Link>
    </Card> : null}

    {sent ? <SentCard request={sent} developerName={developerName} basePath={basePath} onAnother={() => { setSent(null); announce('New request form') }} />
      : data.canSubmit ? <RequestForm api={api!} termId={termId} developerName={developerName} prefill={prefill} role={role} onSent={detail => { setSent(detail); void refresh() }} />
      : <StageEmptyState framed art="noAccess" title="Email the developer instead"
          description="Your account can't send requests here right now. Email the developer and they'll reply by email."
          action={emailDeveloper} />}

    <MyRequests items={data.items} basePath={basePath} />
  </div>
}

function SentCard({ request, developerName, basePath, onAnother }: { request: FeatureRequestDetail; developerName: string; basePath: string; onAnother: () => void }) {
  const heading = useRef<HTMLHeadingElement>(null)
  useEffect(() => { heading.current?.focus() }, [])
  return <Card raised className="fr-sent" aria-live="polite">
    <CircleCheck className="fr-sent__icon" size={28} aria-hidden="true" />
    <h2 ref={heading} tabIndex={-1}>Request sent</h2>
    <p>{developerName} will read “{request.title}” and reply here. You'll see the status change in Your requests.</p>
    <div className="fr-actions">
      <Link className="button button--secondary" to={`${basePath}/${request.id}`}>View request</Link>
      <button type="button" className="button button--quiet" onClick={onAnother}>Send another</button>
    </div>
  </Card>
}

type Errors = Partial<Record<'kind' | 'title' | 'details' | 'link', string>>

function RequestForm({ api, termId, developerName, prefill, role, onSent }: { api: FeatureRequestsApi; termId: string; developerName: string; prefill: ContactPrefill | null; role: string; onSent: (d: FeatureRequestDetail) => void }) {
  const [params] = useSearchParams()
  const from = params.get('from')
  const form = useRef<HTMLFormElement>(null)
  // Filled in by "Message the developer" (kind, summary, what happened, page). Not a change the person made.
  const [initial] = useState(() => ({ kind: prefill?.kind ?? null, title: prefill?.title ?? '', details: prefill?.details ?? '' }))
  const [kind, setKind] = useState<FeatureKind | null>(initial.kind)
  const [title, setTitle] = useState(initial.title)
  const [details, setDetails] = useState(initial.details)
  const [expected, setExpected] = useState('')
  const [steps, setSteps] = useState('')
  const [area, setArea] = useState(() => areaFromPath(from))
  const [urgency, setUrgency] = useState<FeatureUrgency>('normal')
  const [link, setLink] = useState('')
  const [pageUrl, setPageUrl] = useState(() => prefill?.pageUrl || (from ? `${window.location.origin}${from.startsWith('/') ? from : '/' + from}` : ''))
  // Free-text device line kept for older readers of bug.device; the structured details are in diagnostics.
  const [device] = useState(() => deviceSummary())
  const [includeLogs, setIncludeLogs] = useState(true)
  const snapshot = useCallback(() => collectDiagnostics({ includeLogs: true, role, trigger: prefill?.error ?? null }), [role, prefill])
  const [preview, setPreview] = useState<Diagnostics>(snapshot)
  const [errors, setErrors] = useState<Errors>({})
  const picker = useDraftImages()
  const key = useRef(newKey())
  const uploaded = useRef(new Map<string, UploadedImage>())
  const dirty = kind !== initial.kind || title !== initial.title || details !== initial.details || !!(expected || steps || link || picker.items.length)
  const bug = kind === 'bug'
  const message = kind === 'message'

  function validate(): Errors {
    const e: Errors = {}
    if (!kind) e.kind = 'Pick what kind of request this is.'
    if (title.trim().length < 3) e.title = 'Give it a short title, at least 3 characters.'
    if (!details.trim()) e.details = bug ? 'Say what happened.' : message ? 'Write your question or message.' : 'Say what would help.'
    if (link.trim() && !/^https:\/\/\S+$/.test(link.trim())) e.link = 'Use a full link that starts with https://'
    return e
  }

  async function submit() {
    const e = validate()
    setErrors(e)
    if (Object.keys(e).length) {
      requestAnimationFrame(() => { if (e.kind) document.getElementById('fr-kind-group')?.querySelector<HTMLElement>('[role="radio"]')?.focus(); else if (form.current) focusFirstInvalid(form.current) })
      announce('Some fields need a look')
      return false
    }
    if (picker.busy) { toast('Wait for the images to finish preparing.', { tone: 'info' }); return false }
    try {
      const images: UploadedImage[] = []
      for (const item of picker.items) {
        let done = uploaded.current.get(item.id)
        if (!done) { done = await api.uploadImage(termId, key.current, item); uploaded.current.set(item.id, done) }
        images.push(done)
      }
      const detail = await api.create({
        termId, key: key.current, kind: kind!, title: title.trim(), details: details.trim(), area: area || null, urgency,
        linkUrl: link.trim() || null, images,
        diagnostics: fitDiagnostics(collectDiagnostics({ includeLogs, role, trigger: prefill?.error ?? null })),
        bug: bug || message ? { expected: bug ? expected.trim() || null : null, steps: bug ? steps.trim() || null : null, device: device.trim() || null, pageUrl: pageUrl.trim() || null } : null,
      })
      form.current?.dispatchEvent(new CustomEvent('workspace-edit-saved', { bubbles: true }))
      key.current = newKey()
      uploaded.current.clear()
      picker.clear()
      setKind(null); setTitle(''); setDetails(''); setExpected(''); setSteps(''); setLink(''); setUrgency('normal')
      onSent(detail)
      return true
    } catch (error) {
      const message = error instanceof FeatureRequestsLimited || error instanceof FeatureRequestsInvalid || error instanceof FeatureRequestsDenied
        ? error.message : 'Your request did not send. Check your connection and try again. Nothing was lost.'
      toast(message, { tone: 'error' })
      throw error
    }
  }

  // Enter in a field (and "Save and go") runs the button, so the pending and sent states show.
  const sendButton = useRef<HTMLButtonElement>(null)
  function onSubmit(event: FormEvent) { event.preventDefault(); sendButton.current?.click() }

  return <Card className="fr-form-card">
    <form ref={form} className="fr-form" noValidate onSubmit={onSubmit} onPaste={picker.paste} data-edit-form="" data-unsaved-changes={dirty ? 'true' : undefined}>
      <h2 className="fr-h2">New request</h2>
      <div id="fr-kind-group" className={errors.kind ? 'fr-invalid-group' : undefined}>
        <ChoiceCards label="What is this about?" value={kind} onChange={v => { setKind(v); setErrors(x => ({ ...x, kind: undefined })) }} options={kindOptions} />
        {errors.kind ? <p className="fr-error" role="alert">{errors.kind}</p> : null}
      </div>
      {kind === 'feature' || kind === 'improvement' ? <p className="fr-lead" role="note">
        <strong>Allow 7 days.</strong> New features and improvements need up to a 7-day lead time. Many are done well before that, and you will get a reply here when it is ready.
      </p> : null}

      <TextField id="fr-title" label={bug ? 'Short summary of the bug' : message ? 'Subject' : 'Title'} value={title} maxLength={140} required
        placeholder={bug ? 'Example: Save button does nothing on the budget form' : message ? 'Example: Where is the stage plot?' : 'Example: Let heads copy a task to another committee'}
        onChange={e => setTitle(e.currentTarget.value)} error={errors.title} />
      <TextAreaField id="fr-details" label={bug ? 'What happened?' : message ? 'Your question or message' : 'What would you like?'} rows={4} maxLength={4000} required value={details}
        hint={bug ? 'Include any error message you saw.' : message ? 'Say what you were trying to do. Replies come here.' : 'Describe it however you like. Add as much detail as you want, every bit helps.'}
        onChange={e => setDetails(e.currentTarget.value)} error={errors.details} />

      {bug ? <>
        <TextAreaField id="fr-expected" label="What did you expect to happen?" rows={2} maxLength={2000} value={expected} onChange={e => setExpected(e.currentTarget.value)} />
        <TextAreaField id="fr-steps" label="Steps to get there" rows={3} maxLength={4000} value={steps} hint="For example: 1. Open Tasks. 2. Tap a task. 3. Tap Mark done."
          onChange={e => setSteps(e.currentTarget.value)} />
      </> : null}

      <ImagePicker picker={picker} label={bug ? 'Screenshots (they help a lot)' : 'Images (optional)'} />

      <SelectField id="fr-area" label="Which part of the workspace?" value={area} onChange={e => setArea(e.currentTarget.value)}>
        <option value="">Not sure</option>
        {areas.map(a => <option key={a} value={a}>{a}</option>)}
      </SelectField>

      <div className="fr-field">
        <p className="fr-picker__label" id="fr-urgency-label">How urgent is it?</p>
        <SegmentedTabs as="radio" size="sm" label="How urgent is it?" value={urgency} onChange={setUrgency}
          options={[{ value: 'low', label: 'Low' }, { value: 'normal', label: 'Normal' }, { value: 'high', label: 'High' }]} />
        <p className="fr-hint">{urgency === 'high' ? 'High: it blocks your committee\'s work right now.' : urgency === 'low' ? 'Low: nice to have, no rush.' : 'Normal: it matters, but people can work around it.'}</p>
      </div>

      {bug || message ? <Disclosure title="Page address" meta="Filled in for you">
        <div className="fr-stack">
          <TextField id="fr-page" label="Page address" value={pageUrl} maxLength={500} onChange={e => setPageUrl(e.currentTarget.value)}
            hint="The page where it happened. Change it if it was somewhere else." placeholder="https://" />
        </div>
      </Disclosure> : <TextField id="fr-link" label="Link (optional)" type="url" inputMode="url" value={link} maxLength={500} placeholder="https://"
        hint="A Drive file, sheet or example that shows what you mean." onChange={e => setLink(e.currentTarget.value)} error={errors.link} />}

      <TechnicalDetails d={preview} includeLogs={includeLogs} developerName={developerName}
        onOpen={() => setPreview(snapshot())} onIncludeLogs={next => { setIncludeLogs(next); setPreview(snapshot()); announce(next ? 'Recent logs will be included' : 'Recent logs will not be included') }} />

      <div className="fr-submit">
        <Button ref={sendButton} block onClick={() => submit()} pendingLabel="Sending…" successLabel="Sent">Send to {developerName}</Button>
      </div>
    </form>
  </Card>
}

/** "Technical details included": exactly what goes with the request, with a switch for the logs. */
function TechnicalDetails({ d, includeLogs, developerName, onOpen, onIncludeLogs }: {
  d: Diagnostics; includeLogs: boolean; developerName: string; onOpen: () => void; onIncludeLogs: (next: boolean) => void
}) {
  const parts = [[d.errors.length, 'error', 'errors'], [d.calls.length, 'failed call', 'failed calls'], [d.routes.length, 'page', 'pages'],
    [d.console.length, 'console message', 'console messages']] as const
  const counts = parts.filter(([n]) => n > 0).map(([n, one, many]) => `${n} ${n === 1 ? one : many}`).join(', ') || 'nothing logged yet'
  return <Disclosure title="Technical details included" meta={includeLogs ? 'Device and recent logs' : 'Device only'} onOpenChange={open => { if (open) onOpen() }}>
    <div className="fr-stack fr-tech">
      <p className="fr-hint fr-tech__lead">These help {developerName} see what you saw. Your name and email are not included. In the logs, anything that looks
        like an email, a password or token, or a long id is removed before sending.</p>
      <div className="fr-tech__group">
        <h3 className="fr-h3">Device basics (always sent)</h3>
        <DiagnosticsChips d={d} />
        <DiagnosticsFacts d={d} />
      </div>
      {d.trigger ? <div className="fr-tech__group">
        <h3 className="fr-h3">The error that opened this form</h3>
        <p className="fr-pre fr-wrap fr-tech__trigger">{d.trigger.message}</p>
      </div> : null}
      <SwitchRow title="Include recent logs" checked={includeLogs} onChange={onIncludeLogs}
        onText={`Sending ${counts} from this visit`} offText="Not sending logs. Device basics are still sent." />
      {includeLogs ? <DiagnosticsLogs d={d} /> : null}
    </div>
  </Disclosure>
}

function MyRequests({ items, basePath }: { items: MyFeatureRequests['items']; basePath: string }) {
  if (items.length === 0) return <section className="fr-section" aria-labelledby="fr-mine">
    <h2 id="fr-mine" className="fr-h2">Your requests</h2>
    <StageEmptyState compact title="Nothing sent yet" description="Requests you send show up here with their status and replies." />
  </section>
  // Open requests first (the ones needing a reply on top); done and declined ones fold into Old requests.
  const closed = (s: string) => s === 'done' || s === 'declined'
  const open = items.filter(i => !closed(i.status)).sort((a, b) => Number(b.status === 'needs_info') - Number(a.status === 'needs_info'))
  const old = items.filter(i => closed(i.status))
  const row = (item: MyFeatureRequests['items'][number]) => <Row key={item.id} to={`${basePath}/${item.id}`}
    title={item.title}
    meta={[kindLabel[item.kind], `Sent ${shortDate(item.createdAt)}`, item.commentCount ? plural(item.commentCount, 'reply', 'replies') : null].filter(Boolean).join(' · ')}
    value={<FeatureStatusPill status={item.status} />}
    label={`${item.title}, ${kindLabel[item.kind]}, ${statusLabel[item.status]}`} />
  return <div className="fr-section">
    {open.length ? <RowList title="Your requests" count={open.length}>{open.map(row)}</RowList>
      : <StageEmptyState compact title="Nothing open" description="Everything you sent is done or closed. Old requests are below." />}
    {old.length ? <Disclosure title="Old requests" meta={`${old.length} done or declined`}><RowList title="Old requests" count={old.length}>{old.map(row)}</RowList></Disclosure> : null}
  </div>
}
