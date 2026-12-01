import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link, useLocation, useNavigate, useRouteLoaderData } from 'react-router'
import { CalendarDays, Check, ClipboardList, FileText, Link2, ListChecks, Mail, MapPin, Send } from 'lucide-react'
import { Avatar, Button, Card, CopyButton, HeroCard, ProgressBar, prefersReducedMotion, Row, RowList, SegmentedTabs, StageEmptyState, toast } from '../../components/stage'
import { Status } from '../../components/Status'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { eventName } from '../../components/TedxLockup'
import { addDaysTo, eventWhen, formatDayLabel, formatTime, manilaToday, relativeDue } from '../../lib/format'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { MyPart, PortalEvent, Requirement, SpeakerPortalApi } from './api'
import { requirementStatusLabel } from './labels'
import './speaker-portal.css'
import { EmptyStage, NoAccess } from '../../components/illustrations'

type Load = { state: 'loading' } | { state: 'ready'; part: MyPart } | { state: 'missing' } | { state: 'error' }

/**
 * A speaker's home: what we need from them, when and where to be, and who to ask.
 * Route "/my-part". Guests should land here after accepting their invitation.
 */
export function MyPartPage({ api }: { api?: SpeakerPortalApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || !isGuest(context)) {
    return <div className="speaker-page">
      <EmptyState illustration={<NoAccess />} title="This page is for invited speakers" description="Speakers see their checklist, rehearsal times and their contact here. To follow every speaker, open the speaker tracker."
        action={<Link className="button button--secondary" to="/event/speakers">Open speaker tracker</Link>} />
    </div>
  }
  if (!api) return <div className="speaker-page"><Unavailable /></div>
  return <MyPartContent key={context.termId + ':' + context.guestAccessId} api={api} termId={context.termId} />
}

function Unavailable() {
  return <EmptyState illustration={<EmptyStage />} title="Your page isn't ready yet" description="We're still setting things up for speakers. Check back soon, or email the person who invited you." />
}

function MyPartContent({ api, termId }: { api: SpeakerPortalApi; termId: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  // "/my-part" and "/my-part/info" are the guest's two places; the tabs follow the address.
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const tab: 'part' | 'info' = /\/info\/?$/.test(pathname) ? 'info' : 'part'
  const setTab = (next: 'part' | 'info') => { void navigate(next === 'info' ? '/my-part/info' : '/my-part', { replace: true }) }
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    let active = true
    void api.readMyPart(termId)
      .then(part => { if (active) setLoad(part ? { state: 'ready', part } : { state: 'missing' }) })
      .catch(() => { if (active) setLoad({ state: 'error' }) })
    return () => { active = false }
  }, [api, termId, revision])
  const replace = useCallback((item: Requirement) => setLoad(current => current.state === 'ready'
    ? { state: 'ready', part: { ...current.part, requirements: current.part.requirements.map(r => r.id === item.id ? item : r) } }
    : current), [])

  if (load.state === 'loading') return <div className="speaker-page"><LoadingState title="Opening your page" /></div>
  if (load.state === 'missing') return <div className="speaker-page"><Unavailable /></div>
  if (load.state === 'error') return <div className="speaker-page"><ErrorState title="Couldn't open your page" description="Check your connection and try again. If it keeps happening, email the person who invited you."
    action={<button className="button button--secondary" type="button" onClick={() => { setLoad({ state: 'loading' }); setRevision(v => v + 1) }}>Try again</button>} /></div>

  const { part } = load
  const firstName = part.speaker?.name.split(/\s+/).find(word => !/\.$/.test(word)) ?? null
  return <div className="speaker-page">
    <SegmentedTabs label="Your pages" idPrefix="mypart" value={tab} onChange={setTab} options={[{ value: 'part', label: 'My part' }, { value: 'info', label: 'Event info' }]} />
    <header className="speaker-head">
      <p className="speaker-head__event">{eventName}</p>
      <h1>{firstName ? `Hi ${firstName}` : 'Welcome'}</h1>
      {part.speaker?.talkTitle ? <p className="speaker-head__talk">Your talk: <strong>{part.speaker.talkTitle}</strong></p>
        : <p className="speaker-head__talk">Thank you for joining us. Everything we need from you is on this page.</p>}
    </header>
    <div role="tabpanel" id={`mypart-panel-${tab}`} aria-labelledby={`mypart-tab-${tab}`} className="speaker-panel">
    {tab === 'part' ? <>
      <Checklist api={api} termId={termId} part={part} onSaved={replace} />
      <ContactCard part={part} />
      {part.shared.length ? <RowList title="Also shared with you" count={part.shared.length}>
        {part.shared.map(item => <Row key={item.id} icon={item.kind === 'task' ? <ListChecks /> : <FileText />} title={item.title}
          meta={relativeDue({ dueOn: item.dueOn, dueAt: item.dueAt })} value={<Status state={sharedState(item.state)} label={item.stateLabel} />}
          to={(item.kind === 'task' ? '/tasks/' : '/deliverables/') + item.id} />)}
      </RowList> : null}
    </> : <>
      <WhereAndWhen part={part} />
      <ContactCard part={part} />
    </>}
    </div>
  </div>
}

function sharedState(category: string) {
  return ({ completed: 'done', approved: 'approved', needs_revision: 'changes_requested', rejected: 'rejected', cancelled: 'cancelled', draft: 'draft' } as Record<string, string>)[category] ?? 'in_progress'
}

function actionLabel(item: Requirement) {
  return item.kind === 'rehearsal_rsvp' ? (item.status === 'submitted' ? 'Change my answer' : 'Reply') : item.status === 'submitted' ? 'Send a new version' : 'Mark as sent'
}

function Checklist({ api, termId, part, onSaved }: { api: SpeakerPortalApi; termId: string; part: MyPart; onSaved: (item: Requirement) => void }) {
  const [open, setOpen] = useState<string | null>(null)
  const items = part.requirements
  const todo = items.filter(r => r.status === 'not_started' || r.status === 'changes_requested')
  const done = items.filter(r => r.status === 'done' || r.status === 'submitted').length
  const next = todo[0]
  if (!items.length) return <section className="speaker-section" aria-labelledby="speaker-needs">
    <h2 id="speaker-needs" className="speaker-section__title">What we need from you</h2>
    <StageEmptyState art="allDone" level={3} compact title="Nothing needed from you yet" description="Your contact will add what we need here, like your bio, photo or slides, with a date for each." />
  </section>
  return <section className="speaker-needs" aria-labelledby="speaker-needs">
    <HeroCard headingLevel={2} label={<><ClipboardList size={14} aria-hidden="true" /> What we need from you</>}
      title={<span id="speaker-needs">{next ? next.label : 'You\'re all caught up. Thank you.'}</span>}
      subtitle={next ? `${relativeDue({ dueOn: next.dueOn })}${todo.length > 1 ? ` · ${todo.length - 1} more after this` : ''}` : 'We\'ll add anything new here, with a date.'}
      actions={next && open !== next.id ? <Button onClick={() => setOpen(next.id)} icon={<Send />}>{next.kind === 'rehearsal_rsvp' ? 'Reply' : 'Send it'}</Button> : undefined}>
      <ProgressBar value={done} max={items.length} label={`${done} of ${items.length} sent`} />
      <p className="speaker-muted speaker-progress">{done} of {items.length} sent</p>
    </HeroCard>
    <ul className="speaker-list">{items.map(item => <li key={item.id} className="speaker-row" data-done={item.status === 'done' || undefined}>
      <div className="speaker-row__line">
        <span className="speaker-row__mark" aria-hidden="true" data-state={item.status}>{item.status === 'done' || item.status === 'submitted' ? <Check size={14} strokeWidth={2.6} /> : null}</span>
        <div className="speaker-row__text">
          <span className="speaker-row__title">{item.label}</span>
          <span className={`speaker-row__meta${item.status !== 'done' && item.dueOn && item.dueOn < manilaToday() ? ' speaker-row__late' : ''}`}>
            {item.status === 'done' ? 'Done' : relativeDue({ dueOn: item.dueOn })}
          </span>
        </div>
        <Status state={item.status} label={requirementStatusLabel(item.status, 'speaker')} />
      </div>
      {item.note ? <p className="speaker-row__note">From the team: {item.note}</p> : null}
      {item.linkUrl ? <p className="speaker-row__note"><Link2 className="icon" size={14} strokeWidth={1.75} aria-hidden="true" /> <a href={item.linkUrl} target="_blank" rel="noreferrer noopener">Your link</a></p> : null}
      {item.status !== 'done' ? open === item.id
        ? <SubmitForm api={api} termId={termId} item={item} onCancel={() => setOpen(null)} onSaved={saved => { onSaved(saved); setOpen(null); toast(saved.kind === 'rehearsal_rsvp' ? 'Thanks. We have your reply.' : 'Sent. Thank you.') }} />
        : item.id !== next?.id ? <div className="speaker-row__actions"><Button size="sm" variant="secondary" onClick={() => setOpen(item.id)}>{actionLabel(item)}</Button></div> : null : null}
    </li>)}</ul>
  </section>
}

function SubmitForm({ api, termId, item, onCancel, onSaved }: { api: SpeakerPortalApi; termId: string; item: Requirement; onCancel: () => void; onSaved: (item: Requirement) => void }) {
  const id = useId()
  const rsvp = item.kind === 'rehearsal_rsvp'
  const [link, setLink] = useState('')
  const [note, setNote] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<{ key: string; id: string } | null>(null)
  const formRef = useRef<HTMLFormElement>(null)
  // Opened from the hero or a row: bring the form into view and put the cursor in it.
  useEffect(() => {
    const form = formRef.current
    if (!form) return
    form.scrollIntoView({ block: 'center', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
    form.querySelector<HTMLElement>('input, textarea')?.focus({ preventScroll: true })
  }, [])
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (link.trim() && !/^https:\/\/\S+$/.test(link.trim())) { setError('Paste a link that starts with https://, or leave it empty.'); return }
    const key = JSON.stringify([item.id, item.version, link.trim(), note.trim()])
    if (request.current?.key !== key) request.current = { key, id: crypto.randomUUID() }
    setBusy(true); setError('')
    const result = await api.submit(termId, item, rsvp ? '' : link, note, request.current.id)
    setBusy(false)
    if (result.ok) { request.current = null; onSaved(result.value) }
    else setError(result.error.kind === 'stale_version' ? 'This item was just updated. Refresh the page to see the latest.' : 'Couldn\'t send that. Check your connection and try again.')
  }
  return <form ref={formRef} className="speaker-form" onSubmit={event => void submit(event)}>
    {rsvp ? <p className="speaker-muted">Let us know you can make the rehearsal. Add a note if your timing is tight.</p> : <div className="form-field">
      <label htmlFor={id + '-link'}>Link to your file</label>
      <p id={id + '-link-hint'} className="field-hint">A Google Drive or Docs link we can open. Leave it empty if you emailed it instead.</p>
      <input id={id + '-link'} type="url" inputMode="url" autoComplete="off" value={link} placeholder="https://" aria-describedby={id + '-link-hint'} onChange={event => setLink(event.target.value)} />
    </div>}
    <div className="form-field">
      <label htmlFor={id + '-note'}>{rsvp ? 'Note (optional)' : 'Anything we should know? (optional)'}</label>
      <textarea id={id + '-note'} rows={2} maxLength={500} value={note} onChange={event => setNote(event.target.value)} />
    </div>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="speaker-form__actions">
      <Button type="submit" pending={busy} pendingLabel="Sending…" icon={<Send />}>{rsvp ? 'I\'ll be there' : 'Send'}</Button>
      <Button variant="quiet" disabled={busy} onClick={onCancel}>Cancel</Button>
    </div>
  </form>
}

function WhereAndWhen({ part }: { part: MyPart }) {
  // Without calendar entries, still show the two dates every speaker needs.
  const fallback: PortalEvent[] = [
    { id: 'rehearsal', title: 'Rehearsal and dry run', location: '', allDay: true, startOn: addDaysTo(part.eventDate, -1), endOn: part.eventDate, startsAt: null, endsAt: null },
    { id: 'event', title: 'Event day', location: '', allDay: true, startOn: part.eventDate, endOn: addDaysTo(part.eventDate, 1), startsAt: null, endsAt: null },
  ]
  const events = part.events.length ? part.events : fallback
  return <div className="speaker-section">
    <RowList title="Where and when">
      {events.map(event => <Row key={event.id} icon={<CalendarDays />} title={event.title}
        meta={<>{whenLabel(event)}{event.location ? <span className="speaker-where"><MapPin size={13} strokeWidth={1.75} aria-hidden="true" /> {event.location}</span> : null}</>} />)}
    </RowList>
    {!part.events.length ? <p className="speaker-muted speaker-footnote">Exact times and the venue will appear here once they're set.</p> : null}
  </div>
}

function whenLabel(event: PortalEvent) {
  if (event.allDay || !event.startsAt) return event.startOn ? formatDayLabel(event.startOn) : ''
  const start = eventWhen(event)
  return event.endsAt ? `${start} to ${formatTime(event.endsAt)}` : start
}

function ContactCard({ part }: { part: MyPart }) {
  const contact = part.contact
  return <Card raised className="speaker-contact" aria-labelledby="speaker-contact">
    <h2 id="speaker-contact" className="speaker-section__title">Your contact</h2>
    {contact ? <div className="speaker-contact__who">
      <Avatar name={contact.name} size="lg" />
      <div className="speaker-contact__txt">
        <p className="speaker-contact__name">{contact.name}</p>
        {contact.position ? <p className="speaker-muted">{contact.position}</p> : null}
        <p className="speaker-contact__email"><span className="speaker-selectable">{contact.email}</span></p>
      </div>
    </div> : <p className="speaker-muted">Reply to the email your invitation came with, and we'll get back to you.</p>}
    {contact ? <div className="speaker-row__actions">
      <a className="button button--secondary button--sm" href={`mailto:${contact.email}`}><Mail className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Email {contact.name.split(/\s+/)[0]}</a>
      <CopyButton value={contact.email} label="Copy email" ariaLabel={`Copy ${contact.name}'s email`} spoken="Email copied" />
    </div> : null}
  </Card>
}
