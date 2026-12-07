import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { Bug, CircleCheck, Inbox, Lightbulb, Wrench } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { Button, Card, ChoiceCards, Disclosure, Row, RowList, SegmentedTabs, SelectField, TextAreaField, TextField, announce, focusFirstInvalid, toast } from '../../components/stage'
import { InlineError, MessageDeveloperButton, Skeleton, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import {
  FeatureRequestsDenied, FeatureRequestsInvalid, FeatureRequestsLimited, FeatureRequestsUnavailable,
  type FeatureKind, type FeatureRequestDetail, type FeatureRequestsApi, type FeatureUrgency, type MyFeatureRequests, type UploadedImage,
} from './api'
import { deviceSummary } from './images'
import { FeatureStatusPill, ImagePicker, kindLabel, plural, shortDate, useDraftImages } from './parts'
import './feature-requests.css'

/*
 * "Request a feature": committee heads, PMs and admins send the developer a bug report (with
 * screenshots), a new feature idea or an improvement, then follow every request in "Your requests".
 * The server decides who may send (read_my_feature_requests.canSubmit); this page only hides the form.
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
  { value: 'feature' as const, label: <span className="fr-kind"><Lightbulb size={16} aria-hidden="true" />A new feature</span>, hint: 'Something the workspace cannot do yet.' },
  { value: 'improvement' as const, label: <span className="fr-kind"><Wrench size={16} aria-hidden="true" />Make something better</span>, hint: 'Something that works but is slow, confusing or missing a step.' },
]

type Load = { state: 'loading' } | { state: 'ready'; data: MyFeatureRequests } | { state: 'error'; error: unknown }

export function FeatureRequestPage({ api, basePath = FEATURE_REQUESTS_PATH }: { api?: FeatureRequestsApi; basePath?: string }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const heading = <PageHeading title="Request a feature" description="Report something broken or ask for something new. The developer replies here." />
  if (!context || isGuest(context)) return <div className="fr-page">{heading}<StageEmptyState framed art="noAccess" title="Not available for guests" description="Ask the person who shared this workspace with you." /></div>
  return <FeatureRequestBody key={context.termId} api={api} termId={context.termId} heading={heading} basePath={basePath} />
}

function FeatureRequestBody({ api, termId, heading, basePath }: { api?: FeatureRequestsApi; termId: string; heading: React.JSX.Element; basePath: string }) {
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
      description="Feature requests are not ready in this workspace yet. For now, message the developer." action={<MessageDeveloperButton label="Message the developer" className="button button--secondary" />} /></div>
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
      : data.canSubmit ? <RequestForm api={api!} termId={termId} developerName={developerName} onSent={detail => { setSent(detail); void refresh() }} />
      : <StageEmptyState framed art="noAccess" title="Ask your committee head"
          description="Committee heads, PMs and admins send requests here. Tell your head what would help, or message the developer if something is broken."
          action={<MessageDeveloperButton label="Message the developer" className="button button--secondary" />} />}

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

function RequestForm({ api, termId, developerName, onSent }: { api: FeatureRequestsApi; termId: string; developerName: string; onSent: (d: FeatureRequestDetail) => void }) {
  const [params] = useSearchParams()
  const from = params.get('from')
  const form = useRef<HTMLFormElement>(null)
  const [kind, setKind] = useState<FeatureKind | null>(null)
  const [title, setTitle] = useState('')
  const [details, setDetails] = useState('')
  const [expected, setExpected] = useState('')
  const [steps, setSteps] = useState('')
  const [area, setArea] = useState(() => areaFromPath(from))
  const [urgency, setUrgency] = useState<FeatureUrgency>('normal')
  const [link, setLink] = useState('')
  const [pageUrl, setPageUrl] = useState(() => from ? `${window.location.origin}${from.startsWith('/') ? from : '/' + from}` : '')
  const [device, setDevice] = useState(() => deviceSummary())
  const [errors, setErrors] = useState<Errors>({})
  const picker = useDraftImages()
  const key = useRef(newKey())
  const uploaded = useRef(new Map<string, UploadedImage>())
  const dirty = !!(kind || title || details || expected || steps || link || picker.items.length)
  const bug = kind === 'bug'

  function validate(): Errors {
    const e: Errors = {}
    if (!kind) e.kind = 'Pick what kind of request this is.'
    if (title.trim().length < 3) e.title = 'Give it a short title, at least 3 characters.'
    if (!details.trim()) e.details = bug ? 'Say what happened.' : 'Say what would help.'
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
        bug: bug ? { expected: expected.trim() || null, steps: steps.trim() || null, device: device.trim() || null, pageUrl: pageUrl.trim() || null } : null,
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

      <TextField id="fr-title" label={bug ? 'Short summary of the bug' : 'Title'} value={title} maxLength={140} required
        placeholder={bug ? 'Example: Save button does nothing on the budget form' : 'Example: Let heads copy a task to another committee'}
        onChange={e => setTitle(e.currentTarget.value)} error={errors.title} />
      <TextAreaField id="fr-details" label={bug ? 'What happened?' : 'What would help, and why?'} rows={4} maxLength={4000} required value={details}
        hint={bug ? 'Include any error message you saw.' : 'Say who it helps and what you do today instead.'}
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

      {bug ? <Disclosure title="Page and device details" meta="Filled in for you">
        <div className="fr-stack">
          <TextField id="fr-page" label="Page address" value={pageUrl} maxLength={500} onChange={e => setPageUrl(e.currentTarget.value)}
            hint="The page where it happened. Change it if it was somewhere else." placeholder="https://" />
          <TextAreaField id="fr-device" label="Device and browser" rows={3} maxLength={500} value={device} onChange={e => setDevice(e.currentTarget.value)}
            hint="Helps the developer try it on the same kind of device." />
        </div>
      </Disclosure> : <TextField id="fr-link" label="Link (optional)" type="url" inputMode="url" value={link} maxLength={500} placeholder="https://"
        hint="A Drive file, sheet or example that shows what you mean." onChange={e => setLink(e.currentTarget.value)} error={errors.link} />}

      <div className="fr-submit">
        <Button ref={sendButton} block onClick={() => submit()} pendingLabel="Sending…" successLabel="Sent">Send to {developerName}</Button>
      </div>
    </form>
  </Card>
}

function MyRequests({ items, basePath }: { items: MyFeatureRequests['items']; basePath: string }) {
  if (items.length === 0) return <section className="fr-section" aria-labelledby="fr-mine">
    <h2 id="fr-mine" className="fr-h2">Your requests</h2>
    <StageEmptyState compact title="Nothing sent yet" description="Requests you send show up here with their status and replies." />
  </section>
  const sorted = [...items].sort((a, b) => Number(b.status === 'needs_info') - Number(a.status === 'needs_info'))
  return <div className="fr-section">
    <RowList title="Your requests" count={items.length}>
      {sorted.map(item => <Row key={item.id} to={`${basePath}/${item.id}`}
        title={item.title}
        meta={[kindLabel[item.kind], `Sent ${shortDate(item.createdAt)}`, item.commentCount ? plural(item.commentCount, 'reply', 'replies') : null].filter(Boolean).join(' · ')}
        value={<FeatureStatusPill status={item.status} />}
        label={`${item.title}, ${kindLabel[item.kind]}, ${item.status === 'needs_info' ? 'needs your reply' : item.status.replace('_', ' ')}`} />)}
    </RowList>
  </div>
}
