import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, Navigate, useParams } from 'react-router'
import { ArrowLeft, CircleCheck, Lock, MessageSquareQuote, Reply, Trash2, Wrench } from 'lucide-react'
import { Avatar, Button, Disclosure, SegmentedTabs, SelectField, Sheet, TextAreaField, announce, focusFirstInvalid, toast } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { stripBase } from '../../lib/basePath'
import { deviceLine } from '../../lib/diagnostics'
import { TicketDiagnostics } from '../developer-portal/Diagnostics'
import {
  FeatureRequestsConflict, FeatureRequestsDenied, FeatureRequestsInvalid, FeatureRequestsUnavailable, featureStatuses,
  type FeatureComment, type FeatureEvent, type FeatureRequestDetail as Detail, type FeatureRequestsApi, type FeatureStatus, type UploadedImage,
} from './api'
import { readReplyDraft, writeReplyDraft } from './drafts'
import { FEATURE_REQUESTS_PATH } from './FeatureRequestPage'
import { FeatureStatusText, ImageGallery, ImagePicker, RichText, UrgencyTag, dateTime, firstName, isClosed, kindLabel, newKey, statusSentence, statusText, useDraftImages, useSignedUrls } from './parts'
import { useSavedReplies } from './savedReplies'
import { markSeen } from './seen'
import './feature-requests.css'

/*
 * One report as a conversation: what was sent, then every reply and status change in order, then the reply box.
 * FeatureRequestDetail is the sender's page. TicketView is the same ticket inside the developer's inbox, where a
 * reply can also set the status, or close the ticket with the reply as the reason.
 * The server decides what each person sees (private notes never reach the sender).
 */

type Load = { state: 'loading' } | { state: 'ready'; data: Detail } | { state: 'error'; error: unknown }
const changed = () => window.dispatchEvent(new Event('developer-changed'))

/** inboxFirst: opened from a developer link, which now opens the ticket inside the inbox. */
export function FeatureRequestDetail({ api, basePath = FEATURE_REQUESTS_PATH, inboxPath = '/developer?view=inbox', inboxFirst = false, requestId: given }: {
  api?: FeatureRequestsApi; basePath?: string; inboxPath?: string; inboxFirst?: boolean; requestId?: string
}) {
  const params = useParams()
  const requestId = given ?? params.requestId ?? ''
  const inbox = `${inboxPath}&ticket=${encodeURIComponent(requestId)}`
  if (inboxFirst) return <Navigate to={inbox} replace />
  return <div className="fr-page fr-page--ticket">
    <Link className="fr-back" to={basePath}><ArrowLeft size={16} aria-hidden="true" />My reports</Link>
    <TicketView key={requestId} api={api} requestId={requestId} inboxPath={inbox} />
  </div>
}

/** inbox: shown in the developer's inbox. inboxPath: where a developer who opened the sender's page is taken instead. */
export function TicketView({ api, requestId, inbox = false, inboxPath, onChange }: {
  api?: FeatureRequestsApi; requestId: string; inbox?: boolean; inboxPath?: string; onChange?: (d: Detail) => void
}) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const refresh = useCallback(async () => {
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    // A failed quiet refresh keeps what is on screen, and the typed reply with it.
    try { setLoad({ state: 'ready', data: await api.read(requestId) }) } catch (error) { setLoad(l => l.state === 'ready' ? l : { state: 'error', error }) }
  }, [api, requestId])
  useEffect(() => {
    void refresh()
    const again = () => { if (document.visibilityState === 'visible') void refresh() }
    document.addEventListener('visibilitychange', again)
    return () => document.removeEventListener('visibilitychange', again)
  }, [refresh])
  const data = load.state === 'ready' ? load.data : null
  const { id, termId, updatedAt } = data ?? {}
  useEffect(() => { if (api && id && termId && updatedAt) markSeen(api, { id, termId, updatedAt }) }, [api, id, termId, updatedAt])

  if (load.state === 'loading') return <SectionLoader rows={5} label="Loading the report" />
  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsDenied) return <StageEmptyState framed art="noAccess" title="You cannot open this report"
      description="Only the person who sent it and the developer can see a report." />
    if (load.error instanceof FeatureRequestsUnavailable) return <StageEmptyState framed art="noRequests" title="Not switched on yet" description="Reports are not ready in this workspace yet." />
    return <InlineError title="This report did not load" onRetry={refresh} />
  }
  if (!inbox && inboxPath && load.data.viewer.developer && !load.data.viewer.requester) return <Navigate to={inboxPath} replace />
  return <TicketBody api={api!} data={load.data} inbox={inbox} inboxPath={inboxPath} onReload={refresh} onChange={next => { setLoad({ state: 'ready', data: next }); onChange?.(next); changed() }} />
}

type Entry = { at: string; key: string; comment?: FeatureComment; event?: FeatureEvent }

function TicketBody({ api, data, inbox, inboxPath, onChange, onReload }: {
  api: FeatureRequestsApi; data: Detail; inbox: boolean; inboxPath?: string; onChange: (d: Detail) => void; onReload: () => Promise<void>
}) {
  const [next, setNext] = useState<FeatureStatus | ''>('')
  const paths = useMemo(() => [...data.images, ...data.comments.flatMap(c => c.images)].map(i => i.path), [data])
  const urls = useSignedUrls(api, paths)
  const mine = data.viewer.requester
  const developer = data.comments.find(c => c.author.developer)?.author.name ?? data.events.find(e => e.by.developer)?.by.name
  const developerName = developer ? firstName(developer) : 'The developer'
  const entries = useMemo<Entry[]>(() => [
    ...data.comments.map(c => ({ at: c.createdAt, key: c.id, comment: c })),
    // The first event is the report itself, and the one after an answer only repeats that answer.
    ...data.events.filter(e => e.from !== null && !(e.from === 'needs_info' && e.to === 'new' && !e.note)).map(e => ({ at: e.createdAt, key: e.id, event: e })),
  ].sort((a, b) => a.at.localeCompare(b.at)), [data])
  const composer = () => document.getElementById(`fr-reply-${data.id}`)

  async function quick(status: FeatureStatus) {
    const before = data.status
    try {
      const saved = await api.setStatus({ requestId: data.id, status, version: data.version, note: null })
      onChange(saved)
      toast(`Now ${statusText(status, data.kind, true).toLowerCase()}.`, { action: { label: 'Undo', run: () => {
        void api.setStatus({ requestId: data.id, status: before, version: saved.version, note: null }).then(onChange, () => toast('That could not be undone, because the ticket changed again.', { tone: 'error' }))
      } } })
    } catch (e) {
      if (e instanceof FeatureRequestsConflict) { toast('This changed after you opened it. Here is the latest.', { tone: 'info' }); await onReload(); return false }
      toast('The status did not change. Check your connection and try again.', { tone: 'error' })
      return false
    }
  }
  function closeWithNote() { setNext('done'); requestAnimationFrame(() => composer()?.focus()) }

  const page = pageOf(data)
  const H = inbox ? 'h2' : 'h1'
  return <article className="fr-ticket" aria-labelledby={`fr-title-${data.id}`}>
    <header className="fr-ticket__head">
      <H id={`fr-title-${data.id}`} tabIndex={-1}>{data.title}</H>
      <p className="fr-ticket__meta">
        <FeatureStatusText status={data.status} kind={data.kind} developer={inbox} />
        <UrgencyTag urgency={data.urgency} />
        <span>{[kindLabel[data.kind], inbox ? [data.requester.name, data.committee].filter(Boolean).join(', ') : `Sent ${dateTime(data.createdAt)}`].join(', ')}</span>
      </p>
      {inbox ? <p className="fr-ticket__facts">
        {page ? <>Page: {page.startsWith('/') && !page.includes(':') ? <Link to={page}>{page}</Link> : page}</> : 'No page was sent'}
        {data.diagnostics ? <>. {deviceLine(data.diagnostics.device)}, build {data.diagnostics.app.build}</> : data.bug?.device ? <>. {data.bug.device.split('. ')[0]}</> : null}.
      </p> : <p className="fr-ticket__facts">{statusSentence(data.status, data.kind, developerName)}</p>}
      {inbox ? <div className="fr-ticket__quick">
        <button type="button" className="button button--secondary button--sm" onClick={() => composer()?.focus()}><Reply size={16} aria-hidden="true" />Reply</button>
        {isClosed(data.status) ? <Button variant="secondary" size="sm" icon={<Wrench />} onClick={() => quick('in_progress')}>Reopen</Button> : <>
          {data.status !== 'in_progress' ? <Button variant="secondary" size="sm" icon={<Wrench />} onClick={() => quick('in_progress')}>Looking into it</Button> : null}
          <button type="button" className="button button--secondary button--sm" onClick={closeWithNote}><CircleCheck size={16} aria-hidden="true" />Close with a note</button></>}
      </div> : data.viewer.developer && inboxPath ? <Link className="fr-textbtn" to={inboxPath}>Open in the developer portal</Link> : null}
    </header>

    <ol className="fr-thread" aria-label="Conversation">
      <Message who={mine ? 'You' : data.requester.name} name={data.requester.name} at={data.createdAt} mine={mine}>
        <RichText text={data.details} />
        {data.bug?.expected ? <><h3 className="fr-h3">What should have happened</h3><RichText text={data.bug.expected} /></> : null}
        {data.bug?.steps ? <><h3 className="fr-h3">Steps to get there</h3><RichText text={data.bug.steps} /></> : null}
        <ImageGallery images={data.images} urls={urls} label="Pictures sent with the report" />
        {data.linkUrl ? <p className="fr-link"><a href={data.linkUrl} target="_blank" rel="noreferrer">Open the shared link</a></p> : null}
      </Message>
      {entries.map(({ key, comment: c, event: e }) => c
        ? <Message key={key} who={c.author.id === data.viewer.memberId ? 'You' : c.author.name} name={c.author.name} at={c.createdAt} mine={c.author.id === data.viewer.memberId} internal={c.internal} developer={c.author.developer}>
            {c.body ? <RichText text={c.body} /> : null}
            <ImageGallery images={c.images} urls={urls} label={`Pictures from ${c.author.name}`} />
          </Message>
        : e ? <li key={key} className="fr-event">
            <p><FeatureStatusText status={e.to} kind={data.kind} developer={inbox} /> <span className="fr-muted">{e.by.id === data.viewer.memberId ? 'you' : e.by.name}, {dateTime(e.createdAt)}</span></p>
            {e.note ? <div className="fr-event__note"><RichText text={e.note} /></div> : null}
          </li> : null)}
    </ol>

    <ReplyBox api={api} data={data} inbox={inbox} developerName={developerName} next={next} setNext={setNext} onChange={onChange} onReload={onReload} />

    {data.diagnostics ? <div className="fr-more"><Disclosure title={inbox ? 'Technical details' : 'What was sent with it'} meta={inbox ? diagnosticsMeta(data) : undefined}>
      <TicketDiagnostics d={data.diagnostics} requester={mine && !inbox} />
    </Disclosure></div> : null}
  </article>
}

/** The page the report is about: older tickets only have the address in the bug details. */
function pageOf(data: Detail): string | null {
  if (data.bug?.pageUrl) {
    try { const u = new URL(data.bug.pageUrl); return u.origin === window.location.origin ? stripBase(u.pathname) + u.search : u.pathname } catch { return data.bug.pageUrl }
  }
  const route = data.diagnostics?.page.route
  return route && !route.startsWith(FEATURE_REQUESTS_PATH) ? route : null
}
function diagnosticsMeta(data: Detail) {
  const d = data.diagnostics!
  const n = d.errors.length + d.calls.length
  return !d.logsIncluded ? 'Device only' : n ? `${n} ${n === 1 ? 'problem' : 'problems'} recorded` : 'No problems recorded'
}

function Message({ who, name, at, mine, internal, developer, children }: {
  who: string; name: string; at: string; mine: boolean; internal?: boolean; developer?: boolean; children: React.ReactNode
}) {
  return <li className={`fr-msg${mine ? ' fr-msg--mine' : ''}${internal ? ' fr-msg--internal' : ''}`}>
    <Avatar name={name} size="sm" />
    <div className="fr-msg__body">
      <p className="fr-msg__who"><b>{who}</b>{developer && !mine ? <span className="fr-muted">Developer</span> : null}<span className="fr-muted">{dateTime(at)}</span></p>
      {internal ? <p className="fr-msg__internal"><Lock size={14} aria-hidden="true" />Private note, only developers see it</p> : null}
      {children}
    </div>
  </li>
}

function ReplyBox({ api, data, inbox, developerName, next, setNext, onChange, onReload }: {
  api: FeatureRequestsApi; data: Detail; inbox: boolean; developerName: string; next: FeatureStatus | ''; setNext: (s: FeatureStatus | '') => void
  onChange: (d: Detail) => void; onReload: () => Promise<void>
}) {
  const [mode, setMode] = useState<'reply' | 'internal'>('reply')
  const [body, setBody] = useState(() => readReplyDraft(data.id))
  const [error, setError] = useState<string>()
  const [picking, setPicking] = useState(false)
  const picker = useDraftImages()
  const key = useRef(newKey())
  const uploaded = useRef(new Map<string, UploadedImage>())
  const form = useRef<HTMLFormElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const internal = inbox && mode === 'internal'
  // Choosing the status it already has changes nothing.
  const target = internal || next === data.status ? '' : next
  const text = body.trim()
  const pictures = picker.items.length
  const them = firstName(data.requester.name)

  function write(value: string) { setBody(value); writeReplyDraft(data.id, value); if (error) setError(undefined) }
  function fail(message: string) { setError(message); requestAnimationFrame(() => { if (form.current) focusFirstInvalid(form.current) }); return false }

  async function send() {
    if (target === 'declined' && !text) return fail(`Tell ${them} why, in a sentence.`)
    if (!text && !pictures && !target) return fail(internal ? 'Write the note first.' : 'Write a reply or add a picture first.')
    if (picker.busy) { toast('Wait for the picture to finish loading.', { tone: 'info' }); return false }
    setError(undefined)
    // A short closing reply is stored with the status itself, so it shows as the reason in their list.
    const asReason = !!target && isClosed(target) && !pictures && text.length <= 1000
    let latest = data
    let replied = false
    try {
      if ((text || pictures) && !asReason) {
        const images: UploadedImage[] = []
        for (const item of picker.items) {
          let done = uploaded.current.get(item.id)
          if (!done) { done = await api.uploadImage(data.termId, data.id, item); uploaded.current.set(item.id, done) }
          images.push(done)
        }
        latest = await api.comment({ requestId: data.id, key: key.current, body: text, internal, images })
        replied = true
        key.current = newKey(); uploaded.current.clear(); picker.clear(); write('')
        onChange(latest)
      }
      if (target) {
        latest = await api.setStatus({ requestId: data.id, status: target, version: latest.version, note: asReason && text ? text : target === 'declined' ? 'The reason is in the reply.' : null })
        write(''); setNext('')
        onChange(latest)
      }
      announce(internal ? 'Note saved' : target ? `Status is now ${statusText(target, data.kind, true)}` : 'Reply sent')
      return true
    } catch (e) {
      if (e instanceof FeatureRequestsConflict) {
        toast(replied ? 'Your reply was sent, but the ticket changed in the meantime. Check the status and set it again.' : 'This changed after you opened it. Here is the latest, and your text is still here.', { tone: 'info' })
        await onReload()
        return false
      }
      toast(replied ? 'Your reply was sent, but the status did not change. Press the button again.'
        : e instanceof FeatureRequestsInvalid || e instanceof FeatureRequestsDenied ? e.message : 'That did not send. Your text is saved here, and you can try again.', { tone: 'error' })
      return false
    }
  }

  const word = target ? statusText(target, data.kind, true).toLowerCase() : ''
  const label = internal ? 'Save note' : target ? (text || pictures ? `Send and mark ${word}` : `Mark ${word}`) : 'Send reply'
  return <form ref={form} className={`fr-reply${internal ? ' fr-reply--internal' : ''}`} noValidate onPaste={picker.paste} data-unsaved-changes={pictures ? 'true' : undefined}
    onSubmit={(e: FormEvent) => { e.preventDefault(); button.current?.click() }}
    onKeyDown={e => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); button.current?.click() } }}>
    {inbox ? <SegmentedTabs as="radio" size="sm" label="Who sees this" value={mode} onChange={setMode}
      options={[{ value: 'reply', label: `Reply to ${data.viewer.requester ? 'yourself' : them}` }, { value: 'internal', label: 'Private note' }]} /> : null}
    <TextAreaField placeholder={internal ? 'Example: Only happens on older iPhones' : 'Example: Thank you! This is fixed now. Please refresh the page.'} id={`fr-reply-${data.id}`} label={internal ? 'Private note, only developers see it' : inbox ? 'Your reply' : data.status === 'needs_info' ? `Answer ${developerName}` : `Reply to ${developerName}`}
      rows={3} maxLength={4000} value={body} onChange={e => write(e.currentTarget.value)} error={error} />
    <div className="fr-reply__tools">
      <ImagePicker picker={picker} compact />
      {inbox && !internal ? <button type="button" className="button button--quiet button--sm" onClick={() => setPicking(true)}><MessageSquareQuote size={16} aria-hidden="true" />Saved replies</button> : null}
    </div>
    <div className="fr-reply__bar">
      {inbox && !internal ? <SelectField id={`fr-next-${data.id}`} label="Then set it to" value={next} onChange={e => setNext(e.currentTarget.value as FeatureStatus | '')}>
        <option value="">Leave as {statusText(data.status, data.kind, true).toLowerCase()}</option>
        {featureStatuses.filter(s => s !== data.status).map(s => <option key={s} value={s}>{statusText(s, data.kind, true)}</option>)}
      </SelectField> : null}
      <Button ref={button} variant={internal ? 'secondary' : 'primary'} onClick={() => send()} pendingLabel={internal ? 'Saving…' : 'Sending…'} successLabel={internal ? 'Saved' : 'Sent'}>{label}</Button>
    </div>
    {inbox ? <SavedReplies open={picking} onClose={() => setPicking(false)} current={text} onPick={t => {
      write(text ? `${body.trimEnd()}\n\n${t}` : t); setPicking(false)
      window.setTimeout(() => document.getElementById(`fr-reply-${data.id}`)?.focus(), 80)
    }} /> : null}
  </form>
}

function SavedReplies({ open, onClose, current, onPick }: { open: boolean; onClose: () => void; current: string; onPick: (t: string) => void }) {
  const saved = useSavedReplies()
  return <Sheet open={open} onClose={onClose} title="Saved replies" description="Choose one to put it in your reply, where you can still change it.">
    {current && !saved.list.includes(current) ? <button type="button" className="button button--secondary button--sm fr-saved__add" onClick={() => { saved.add(current); announce('Reply saved') }}>Save what I just wrote</button> : null}
    {saved.list.length ? <ul className="fr-saved">{saved.list.map(t => <li key={t}>
      <button type="button" className="fr-saved__pick" onClick={() => onPick(t)}>{t}</button>
      <button type="button" className="fr-saved__del" aria-label={`Remove: ${t.slice(0, 60)}`} onClick={() => saved.remove(t)}><Trash2 size={16} aria-hidden="true" /></button>
    </li>)}</ul> : <p className="fr-muted">Write a reply first, then save it here to use it again.</p>}
  </Sheet>
}
