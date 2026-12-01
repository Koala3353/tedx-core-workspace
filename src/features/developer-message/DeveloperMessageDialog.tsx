import { useEffect, useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react'
import { CircleAlert, Clock3, WifiOff, X } from 'lucide-react'
import { useLocation, useParams } from 'react-router'
import { celebrate, submitterOf } from '../../components/celebrate'
import { PendingButton } from '../../components/PendingButton'
import { toast } from '../../components/Toast'
import { appPath } from '../../lib/basePath'
import { DeveloperMessageError, type DeveloperMessage, type DeveloperMessageApi, type DeveloperTopic } from './api'
import { closeDeveloperMessage, collectTechRows, useDeveloperMessageRequest, type DeveloperMessageDetails, type DeveloperMessageRequest, type DeveloperTopicChoice, type TechRow } from './request'
import './developer-message.css'

/*
 * "Message the developer": a sheet that rises from the bottom on phones and sits centred on wide
 * screens. Opened from the account menu (blank) or from an error (prefilled "Something is broken"
 * with the page, route, error, time, version and device shown and editable). Nothing is sent that
 * the person cannot see first. The server adds name, email and role from the session.
 */

const topics: Array<{ id: DeveloperTopicChoice; label: string; server: DeveloperTopic; placeholder: string }> = [
  { id: 'broken', label: 'Something is broken', server: 'bug', placeholder: 'What were you doing when it happened?' },
  { id: 'confusing', label: 'Something is confusing', server: 'question', placeholder: 'What were you trying to do?' },
  { id: 'idea', label: 'An idea', server: 'idea', placeholder: 'What would help, and who would use it?' },
]
const MAX_MESSAGE = 4000
const draftKey = 'tedx-developer-message-draft'

type Notice = { tone: 'wait' | 'error' | 'offline'; title: string; body: string }

function readDraft(): { topic?: DeveloperTopicChoice; note?: string } {
  try { const value = JSON.parse(sessionStorage.getItem(draftKey) ?? 'null'); return value && typeof value === 'object' ? value : {} } catch { return {} }
}
function saveDraft(value: { topic: DeveloperTopicChoice; note: string } | null) {
  try { if (value && value.note) sessionStorage.setItem(draftKey, JSON.stringify(value)); else sessionStorage.removeItem(draftKey) } catch { /* Storage optional. */ }
}

function failureNotice(error: unknown): Notice {
  const failure = error instanceof DeveloperMessageError ? error : new DeveloperMessageError('unavailable')
  const minutes = failure.retryAfter ? Math.max(1, Math.ceil(failure.retryAfter / 60)) : null
  switch (failure.code) {
    case 'limited': return { tone: 'wait', title: "You've sent 5 messages this hour", body: `You can send another ${minutes ? `in about ${minutes} minute${minutes === 1 ? '' : 's'}` : 'later'}. Your message is still here.` }
    case 'busy': return { tone: 'wait', title: 'Email is busy right now', body: 'Try again in a minute. Your message is still here.' }
    case 'quota': return { tone: 'wait', title: 'No more email today', body: "The workspace has used today's email allowance. Try again tomorrow." }
    case 'offline': return { tone: 'offline', title: 'You seem to be offline', body: "Your message is still here. Send it when you're back online." }
    case 'denied': return { tone: 'error', title: 'Your session has ended', body: 'Sign in again, then send. Your message stays in this tab.' }
    case 'invalid': return { tone: 'error', title: 'Add a few more words', body: 'Write at least a short sentence about what happened.' }
    default: return { tone: 'error', title: "Messages can't be sent right now", body: 'Try again later. Your message is still here.' }
  }
}

const pageTitle = () => (document.title.split(' · ')[0] || 'the workspace').trim()

/** Mount once in the shell: renders the sheet whenever openDeveloperMessage() is called. */
export function DeveloperMessageHost({ api }: { api?: DeveloperMessageApi }) {
  const request = useDeveloperMessageRequest()
  if (!request) return null
  return <DeveloperMessageSheet key={request.id} api={api} request={request} onClose={closeDeveloperMessage} />
}

/** The blank sheet, for places that manage their own open state (sign-in page, older callers). */
export function DeveloperMessageDialog({ api, onClose }: { api: DeveloperMessageApi; onClose: () => void }) {
  const [request] = useState<DeveloperMessageRequest>(() => ({ id: 0, topic: 'broken', details: null, opener: document.activeElement instanceof HTMLElement ? document.activeElement : null }))
  return <DeveloperMessageSheet api={api} request={request} onClose={onClose} />
}

function DeveloperMessageSheet({ api, request, onClose }: { api?: DeveloperMessageApi; request: DeveloperMessageRequest; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const noteRef = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const location = useLocation()
  const params = useParams()
  const prefilled = !!request.details
  const draft = prefilled ? {} : readDraft()
  const [topic, setTopic] = useState<DeveloperTopicChoice>(prefilled ? request.topic : draft.topic ?? request.topic)
  const [note, setNote] = useState(prefilled ? '' : draft.note ?? '')
  const [include, setInclude] = useState(true)
  const [rows, setRows] = useState<TechRow[]>(() => collectTechRows({
    pageAddress: window.location.origin + appPath(location.pathname), pathname: location.pathname, params, details: request.details,
  }))
  const [noteError, setNoteError] = useState<string | null>(null)
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [closing, setClosing] = useState(false)
  const current = topics.find(t => t.id === topic) ?? topics[0]

  useLayoutEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) dialog.showModal()
    // Focus the heading so screen readers hear the title, not the first field (keeps the keyboard down on phones).
    dialog?.querySelector<HTMLElement>('[data-autofocus]')?.focus({ preventScroll: true })
    return () => { if (dialog?.open) dialog.close() }
  }, [])
  useEffect(() => { if (!prefilled) saveDraft({ topic, note }) }, [prefilled, topic, note])

  function close(force = false) {
    if ((busy && !force) || closing) return
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduced) { onClose(); return }
    setClosing(true)
    window.setTimeout(onClose, 200)
  }

  function compose(details: DeveloperMessageDetails | null): Pick<DeveloperMessage, 'subject' | 'message'> {
    const where = details?.title ?? pageTitle()
    const subject = `${current.label}: ${where}`.slice(0, 120)
    const lead = note.trim() || (details ? `${where} didn't work. I opened the message from the error screen.` : '')
    const tech = include ? ['', 'Technical details', ...rows.map(row => `${row.label}: ${row.value.trim()}`)] : []
    return { subject, message: [lead, ...tech].join('\n').slice(0, MAX_MESSAGE) }
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    const button = submitterOf(event)
    const { subject, message } = compose(request.details)
    if (!prefilled && note.trim().length < 10) {
      setNoteError('Write a short sentence, at least 10 characters.')
      noteRef.current?.focus()
      noteRef.current?.scrollIntoView({ block: 'center', behavior: 'smooth' })
      return
    }
    if (!api) { setNotice(failureNotice(new DeveloperMessageError('unavailable'))); return }
    setBusy(true); setNotice(null)
    try {
      await api.send({
        requestId: crypto.randomUUID(), topic: current.server, subject, message,
        context: include ? {
          path: location.pathname, userAgent: navigator.userAgent.slice(0, 300), viewport: `${window.innerWidth}x${window.innerHeight}`,
          theme: document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Manila',
        } : null,
      })
      void celebrate(button, 'send')
      saveDraft(null)
      setBusy(false)
      toast('Sent. Replies come to the email you signed in with.')
      close(true)
    } catch (cause) { setNotice(failureNotice(cause)); setBusy(false) }
  }

  const NoticeIcon = notice?.tone === 'wait' ? Clock3 : notice?.tone === 'offline' ? WifiOff : CircleAlert
  const titleId = `${id}-title`, techId = `${id}-tech`, noteId = `${id}-note`
  return <dialog ref={ref} className={`dev-sheet${closing ? ' is-closing' : ''}`} aria-labelledby={titleId}
    onCancel={event => { event.preventDefault(); close() }} onClick={event => { if (event.target === event.currentTarget) close() }}>
    <div className="dev-sheet__panel">
      <div className="dev-sheet__grab" aria-hidden="true" />
      <div className="dev-sheet__head">
        <h2 id={titleId} tabIndex={-1} data-autofocus>Message the developer</h2>
        <button type="button" className="dev-sheet__close" onClick={() => close()} aria-label="Close" disabled={busy}><X size={20} strokeWidth={1.75} aria-hidden="true" /></button>
      </div>
      <form className="dev-sheet__body" onSubmit={submit} noValidate>
        <p className="dev-sheet__lead">{include ? 'You can see everything that will be sent. Nothing private is added.' : 'Only your words, your name and your email are sent.'}</p>
        <fieldset className="dev-sheet__topics" disabled={busy}>
          <legend>Topic</legend>
          <div className="dev-sheet__chips">
            {topics.map(t => <label key={t.id} className="dev-sheet__chip">
              <input type="radio" name={`${id}-topic`} value={t.id} checked={topic === t.id} onChange={() => setTopic(t.id)} />
              <span>{t.label}</span>
            </label>)}
          </div>
        </fieldset>

        <div className="dev-sheet__switch-row">
          <span className="dev-sheet__switch-text"><span id={`${id}-sw`}>Include technical details</span><span className="dev-sheet__switch-state" aria-hidden="true">{include ? 'On, shown below' : 'Off. Only your words are sent.'}</span></span>
          <button type="button" role="switch" className="dev-sheet__switch" aria-checked={include} aria-labelledby={`${id}-sw`} aria-controls={techId}
            disabled={busy} onClick={() => setInclude(on => !on)}><i aria-hidden="true" /></button>
        </div>
        <div className={`dev-sheet__tech${include ? '' : ' is-off'}`} id={techId} inert={!include}>
          <div>
            <dl className="dev-sheet__kv">
              {rows.map((row, index) => <div key={row.key} className="dev-sheet__kv-row">
                <dt><label htmlFor={`${id}-kv-${row.key}`}>{row.label}</label></dt>
                <dd><textarea id={`${id}-kv-${row.key}`} value={row.value} disabled={busy} autoComplete="off" spellCheck={false}
                  rows={Math.min(4, Math.max(1, Math.ceil(row.value.length / 30)))}
                  onChange={event => { const value = event.target.value.replace(/\n/g, ' '); setRows(list => list.map((r, i) => i === index ? { ...r, value } : r)) }} /></dd>
              </div>)}
            </dl>
          </div>
        </div>

        <div className="dev-sheet__field">
          <label htmlFor={noteId}>{prefilled ? <>Anything else? <span className="dev-sheet__optional">Optional</span></> : "What's going on?"}</label>
          <textarea ref={noteRef} id={noteId} rows={prefilled ? 3 : 5} maxLength={1500} value={note} disabled={busy}
            placeholder={prefilled && request.details?.doing ? `I was ${request.details.doing.charAt(0).toLowerCase() + request.details.doing.slice(1)} when it happened.` : current.placeholder}
            aria-invalid={noteError ? true : undefined} aria-describedby={noteError ? `${noteId}-error` : undefined}
            onChange={event => { setNote(event.target.value); if (noteError) setNoteError(null) }} />
          {noteError ? <p className="field-error" id={`${noteId}-error`}>{noteError}</p> : null}
        </div>

        {notice ? <div className={`dev-sheet__notice dev-sheet__notice--${notice.tone}`} role="alert">
          <NoticeIcon size={20} strokeWidth={1.75} aria-hidden="true" />
          <div><p className="dev-sheet__notice-title">{notice.title}</p><p>{notice.body}</p></div>
        </div> : null}

        <PendingButton type="submit" className="button dev-sheet__send" pending={busy} pendingLabel="Sending…">Send to the developer</PendingButton>
      </form>
    </div>
  </dialog>
}
