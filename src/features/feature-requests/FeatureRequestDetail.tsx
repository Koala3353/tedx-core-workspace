import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { Link, useParams } from 'react-router'
import { ArrowLeft, Lock } from 'lucide-react'
import { Avatar, Button, Card, Disclosure, SegmentedTabs, SelectField, TextAreaField, announce, focusFirstInvalid, toast } from '../../components/stage'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import {
  FeatureRequestsConflict, FeatureRequestsDenied, FeatureRequestsInvalid, FeatureRequestsUnavailable, featureStatuses,
  type FeatureComment, type FeatureRequestDetail as Detail, type FeatureRequestsApi, type FeatureStatus, type UploadedImage,
} from './api'
import { FEATURE_REQUESTS_PATH } from './FeatureRequestPage'
import {
  FeatureStatusPill, ImageGallery, ImagePicker, UrgencyTag, dateTime, kindLabel, shortDate, statusLabel, statusLabelForDeveloper,
  useDraftImages, useSignedUrls,
} from './parts'
import { TicketDiagnostics } from '../developer-portal/Diagnostics'
import './feature-requests.css'

/*
 * One request: what was sent (with bug details and screenshots), the conversation and the status
 * history. The requester can reply; the developer can also change the status and leave internal notes.
 * The server decides what each person sees (internal notes never reach the requester).
 */

type Load = { state: 'loading' } | { state: 'ready'; data: Detail } | { state: 'error'; error: unknown }

const newKey = () => (typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID()
  : 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, () => Math.floor(Math.random() * 16).toString(16)))

/**
 * inboxPath: where the developer's back link goes (the developer portal's inbox by default).
 * inboxFirst: opened from the developer portal, so a developer always goes back to the inbox, even on their own tickets.
 */
export function FeatureRequestDetail({ api, basePath = FEATURE_REQUESTS_PATH, inboxPath = '/developer?view=inbox', inboxFirst = false, requestId: given }: {
  api?: FeatureRequestsApi; basePath?: string; inboxPath?: string; inboxFirst?: boolean; requestId?: string
}) {
  const params = useParams()
  const requestId = given ?? params.requestId ?? ''
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const refresh = useCallback(async () => {
    if (!api) { setLoad({ state: 'error', error: new FeatureRequestsUnavailable('') }); return }
    try { setLoad({ state: 'ready', data: await api.read(requestId) }) } catch (error) { setLoad({ state: 'error', error }) }
  }, [api, requestId])
  useEffect(() => { setLoad({ state: 'loading' }); void refresh() }, [refresh])

  const toInbox = load.state === 'ready' && load.data.viewer.developer && (inboxFirst || !load.data.viewer.requester)
  const back = <Link className="fr-back" to={toInbox ? inboxPath : basePath}>
    <ArrowLeft size={16} aria-hidden="true" />{toInbox ? 'Developer inbox' : 'Your requests'}</Link>

  if (load.state === 'loading') return <div className="fr-page">{back}<Skeleton rows={5} label="Loading request" /></div>
  if (load.state === 'error') {
    if (load.error instanceof FeatureRequestsDenied) return <div className="fr-page">{back}<StageEmptyState framed art="noAccess" title="You cannot open this request"
      description="Only the person who sent it and the developer can see a request." /></div>
    if (load.error instanceof FeatureRequestsUnavailable) return <div className="fr-page">{back}<StageEmptyState framed art="noRequests" title="Not switched on yet" description="Feature requests are not ready in this workspace yet." /></div>
    return <div className="fr-page">{back}<InlineError title="This request did not load" onRetry={refresh} /></div>
  }
  return <DetailBody key={load.data.id} api={api!} data={load.data} back={back} onChange={data => setLoad({ state: 'ready', data })} onReload={refresh} />
}

function DetailBody({ api, data, back, onChange, onReload }: { api: FeatureRequestsApi; data: Detail; back: React.JSX.Element; onChange: (d: Detail) => void; onReload: () => Promise<void> }) {
  const developer = data.viewer.developer
  const paths = useMemo(() => [...data.images, ...data.comments.flatMap(c => c.images)].map(i => i.path), [data])
  const urls = useSignedUrls(api, paths)
  const labels = developer ? statusLabelForDeveloper : statusLabel
  const who = data.viewer.requester ? 'You' : data.requester.name

  return <div className="fr-page fr-detail">
    {back}
    <header className="fr-detail__head">
      <p className="fr-eyebrow">{kindLabel[data.kind]}{data.area ? ` · ${data.area}` : ''}</p>
      <h1>{data.title}</h1>
      <p className="fr-detail__meta">
        <FeatureStatusPill status={data.status} developer={developer} />
        <UrgencyTag urgency={data.urgency} />
        <span>{who} sent this {shortDate(data.createdAt)}{data.committee ? ` · ${data.committee}` : ''}</span>
      </p>
    </header>

    <div className="fr-detail__grid">
      <div className="fr-detail__main">
        <Card className="fr-sent-content" aria-label="What was sent">
          <h2 className="fr-h3">{data.kind === 'bug' ? 'What happened' : 'Details'}</h2>
          <p className="fr-pre">{data.details}</p>
          {data.bug?.expected ? <><h3 className="fr-h3">{data.viewer.requester ? 'What you expected' : 'What they expected'}</h3><p className="fr-pre">{data.bug.expected}</p></> : null}
          {data.bug?.steps ? <><h3 className="fr-h3">Steps to get there</h3><p className="fr-pre">{data.bug.steps}</p></> : null}
          <ImageGallery images={data.images} urls={urls} label="Images sent with the request" />
          {data.linkUrl ? <p className="fr-link"><a href={data.linkUrl} target="_blank" rel="noreferrer">{data.viewer.requester ? 'Open the link you shared' : 'Open the link they shared'}</a></p> : null}
          {data.bug && (data.bug.pageUrl || data.bug.device) ? <Disclosure title="Page and device" meta={data.bug.pageUrl ? 'Page, device' : 'Device'}>
            <dl className="fr-dl">
              {data.bug.pageUrl ? <><dt>Page</dt><dd className="fr-wrap">{data.bug.pageUrl}</dd></> : null}
              {data.bug.device ? <><dt>Device</dt><dd className="fr-wrap">{data.bug.device}</dd></> : null}
            </dl>
          </Disclosure> : null}
        </Card>

        {data.diagnostics ? <TicketDiagnostics d={data.diagnostics} requester={data.viewer.requester && !developer} /> : null}

        <section className="fr-section" aria-labelledby="fr-thread">
          <h2 id="fr-thread" className="fr-h2">Conversation</h2>
          {data.comments.length === 0 ? <p className="fr-muted">{developer ? 'No replies yet.' : 'No replies yet. The developer will reply here.'}</p>
            : <ol className="fr-thread">{data.comments.map(c => <Message key={c.id} comment={c} mine={c.author.id === data.viewer.memberId} urls={urls} />)}</ol>}
          <ReplyBox api={api} data={data} onChange={onChange} />
        </section>
      </div>

      <aside className="fr-detail__rail" aria-label="Status">
        {developer ? <StatusChanger api={api} data={data} onChange={onChange} onReload={onReload} /> : null}
        <Card className="fr-timeline-card">
          <h2 className="fr-h3">Status history</h2>
          <ol className="fr-timeline">
            {data.events.map(e => <li key={e.id}>
              <span className="fr-timeline__dot" data-status={e.to} aria-hidden="true" />
              <div>
                <b>{e.from === null ? 'Sent' : labels[e.to]}</b>
                <span className="fr-muted"> by {e.by.name} · {dateTime(e.createdAt)}</span>
                {e.note ? <p className="fr-pre fr-timeline__note">{e.note}</p> : null}
              </div>
            </li>)}
          </ol>
        </Card>
      </aside>
    </div>
  </div>
}

function Message({ comment, mine, urls }: { comment: FeatureComment; mine: boolean; urls: Record<string, string> }) {
  return <li className={`fr-msg${mine ? ' fr-msg--mine' : ''}${comment.internal ? ' fr-msg--internal' : ''}`}>
    <Avatar name={comment.author.name} size="sm" />
    <div className="fr-msg__body">
      <p className="fr-msg__who"><b>{comment.author.name}</b>{comment.author.developer ? <span className="fr-tag">Developer</span> : null}
        <span className="fr-muted">{dateTime(comment.createdAt)}</span></p>
      {comment.internal ? <p className="fr-msg__internal"><Lock size={14} aria-hidden="true" />Internal note. Only developers see this.</p> : null}
      {comment.body ? <p className="fr-pre">{comment.body}</p> : null}
      <ImageGallery images={comment.images} urls={urls} label={`Images from ${comment.author.name}`} />
    </div>
  </li>
}

function ReplyBox({ api, data, onChange }: { api: FeatureRequestsApi; data: Detail; onChange: (d: Detail) => void }) {
  const developer = data.viewer.developer
  const [mode, setMode] = useState<'reply' | 'internal'>('reply')
  const [body, setBody] = useState('')
  const [error, setError] = useState<string | undefined>()
  const picker = useDraftImages()
  const key = useRef(newKey())
  const uploaded = useRef(new Map<string, UploadedImage>())
  const form = useRef<HTMLFormElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const internal = developer && mode === 'internal'
  const waiting = data.status === 'needs_info' && data.viewer.requester

  async function send() {
    if (!body.trim() && picker.items.length === 0) {
      setError(internal ? 'Write the note first.' : 'Write a reply or add an image.')
      requestAnimationFrame(() => { if (form.current) focusFirstInvalid(form.current) })
      return false
    }
    if (picker.busy) { toast('Wait for the images to finish preparing.', { tone: 'info' }); return false }
    setError(undefined)
    try {
      const images: UploadedImage[] = []
      for (const item of picker.items) {
        let done = uploaded.current.get(item.id)
        if (!done) { done = await api.uploadImage(data.termId, data.id, item); uploaded.current.set(item.id, done) }
        images.push(done)
      }
      const next = await api.comment({ requestId: data.id, key: key.current, body: body.trim(), internal, images })
      form.current?.dispatchEvent(new CustomEvent('workspace-edit-saved', { bubbles: true }))
      key.current = newKey(); uploaded.current.clear(); picker.clear(); setBody('')
      onChange(next)
      announce(internal ? 'Note saved' : 'Reply sent')
      return true
    } catch (e) {
      toast(e instanceof FeatureRequestsInvalid || e instanceof FeatureRequestsDenied ? e.message : 'Your reply did not send. Check your connection and try again.', { tone: 'error' })
      throw e
    }
  }

  return <form ref={form} className={`fr-reply${internal ? ' fr-reply--internal' : ''}`} noValidate onPaste={picker.paste}
    onSubmit={(e: FormEvent) => { e.preventDefault(); button.current?.click() }} data-edit-form="" data-unsaved-changes={body.trim() || picker.items.length ? 'true' : undefined}>
    {developer ? <SegmentedTabs as="radio" size="sm" label="Who sees this" value={mode} onChange={setMode}
      options={[{ value: 'reply', label: data.viewer.requester ? 'Reply' : `Reply to ${data.requester.name.split(/\s+/)[0]}` }, { value: 'internal', label: 'Internal note' }]} /> : null}
    {waiting ? <p className="fr-callout" role="note">The developer asked for more information. Your reply sends the request back to them.</p> : null}
    <TextAreaField id={`fr-reply-${data.id}`} label={internal ? 'Internal note (only developers see it)' : developer && !data.viewer.requester ? 'Reply' : 'Your reply'} rows={3} maxLength={4000}
      value={body} onChange={e => { setBody(e.currentTarget.value); if (error) setError(undefined) }} error={error}
      hint={internal ? undefined : 'Paste a screenshot here to attach it.'} />
    <div className="fr-reply__bar">
      <ImagePicker picker={picker} compact />
      <Button ref={button} variant={internal ? 'secondary' : 'primary'} onClick={() => send()} pendingLabel={internal ? 'Saving…' : 'Sending…'} successLabel={internal ? 'Saved' : 'Sent'}>
        {internal ? 'Save note' : 'Send reply'}
      </Button>
    </div>
  </form>
}

function StatusChanger({ api, data, onChange, onReload }: { api: FeatureRequestsApi; data: Detail; onChange: (d: Detail) => void; onReload: () => Promise<void> }) {
  const [status, setStatus] = useState<FeatureStatus>(data.status)
  const [note, setNote] = useState('')
  const changed = status !== data.status || note.trim().length > 0
  async function save() {
    if (!changed) { toast('Pick a different status or add a note first.', { tone: 'info' }); return false }
    try {
      const next = await api.setStatus({ requestId: data.id, status, version: data.version, note: note.trim() || null })
      setNote('')
      onChange(next)
      announce(`Status is now ${statusLabelForDeveloper[next.status]}`)
      return true
    } catch (e) {
      if (e instanceof FeatureRequestsConflict) { toast('This changed after you opened it, so here is the latest.', { tone: 'info' }); await onReload(); return false }
      toast('The status did not change. Check your connection and try again.', { tone: 'error' })
      throw e
    }
  }
  return <Card className="fr-status-card">
    <h2 className="fr-h3">Status</h2>
    <SelectField id={`fr-status-${data.id}`} label="Set status" value={status} onChange={e => setStatus(e.currentTarget.value as FeatureStatus)}>
      {featureStatuses.map(s => <option key={s} value={s}>{s === 'needs_info' ? 'Needs info from them' : statusLabel[s]}</option>)}
    </SelectField>
    <TextAreaField id={`fr-status-note-${data.id}`} label="Note for them (optional)" rows={2} maxLength={1000} value={note}
      hint="This shows in their status history." onChange={e => setNote(e.currentTarget.value)} />
    <Button variant="secondary" block onClick={() => save()} pendingLabel="Updating…" successLabel="Updated">Update status</Button>
  </Card>
}
