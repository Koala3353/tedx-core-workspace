import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { AlertTriangle, Check, ChevronRight } from 'lucide-react'
import { Button, Checkbox, Sheet, SheetActions, TextAreaField, announce, toast } from '../../components/stage'
import { SlideConfirm } from '../../components/stage/SlideConfirm'
import type { CommentsApi } from '../comments/api'
import type { AuthoringContext, DeliverableCommands } from './commands'
import type { DeliverableDetail } from './api'
import { useRun } from './DeliverableEditor'
import { steps, type Flow, type FlowAction, type Place } from './flow'
import type { Readiness, ReadinessApi, ReadinessCommand } from './readiness-api'

const places: FlowAction[] = ['tasks', 'edit', 'help', 'approvals', 'checks']
const isPlace = (kind: FlowAction): kind is Place => places.includes(kind)

/** Plan it, do the work, get it checked, done: where this one is right now. */
function Track({ step }: { step: number }) {
  return <ol className="dv-track" aria-label="Steps">
    {steps.map((label, i) => {
      const state = i < step || step === 3 ? 'done' : i === step ? 'now' : 'later'
      return <li key={label} data-state={state} aria-current={state === 'now' ? 'step' : undefined}>
        <span className="dv-track__dot" aria-hidden="true">{state === 'done' ? <Check strokeWidth={3} /> : i + 1}</span>
        <span className="dv-track__label">{label}{state === 'done' ? <span className="visually-hidden"> (finished)</span> : null}</span>
      </li>
    })}
  </ol>
}

/** The one card that says what happens next, who does it, and gives that person the button. */
export function NextStep({ flow, item, authoring, commands, readiness, readinessApi, comments, conflict, onGo, onConflict, onReload, onDone, stuck, files }: {
  flow: Flow; item: DeliverableDetail; authoring: AuthoringContext | null; commands?: DeliverableCommands; readiness: Readiness | null; readinessApi?: ReadinessApi; comments?: CommentsApi
  conflict: boolean; onGo: (place: Place) => void; onConflict: () => void; onReload: () => void; onDone: () => void; stuck: string | null; files?: ReactNode
}) {
  const headingId = useId()
  const { run } = useRun(commands)
  const [sheet, setSheet] = useState<'submit' | 'review' | 'take_back' | 'reopen' | null>(null)

  /** Approve and start need no form, so one tap does it. */
  async function quick(action: 'approve_proposal' | 'start') {
    if (!commands || !authoring || authoring.version === null) return false
    const result = await run({ command: 'transition', id: item.id, action, reason: action === 'start' ? 'Started the work' : 'Approved the idea', evidence: null, version: authoring.version })
    if (!result.ok) {
      if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') onConflict(); else toast(result.error.message, { tone: 'error' })
      return false
    }
    const words = action === 'start' ? 'The work has started.' : 'Approved. The work can be planned now.'
    announce(words); toast(words)
    window.setTimeout(onDone, 500)
    return true
  }
  function press(kind: FlowAction) {
    if (isPlace(kind)) { onGo(kind); return undefined }
    if (kind === 'open_task') return undefined
    if (kind === 'approve_proposal' || kind === 'start') return quick(kind)
    setSheet(kind); return undefined
  }
  const finish = (words: string) => {
    setSheet(null)
    announce(words); toast(words); onDone()
  }

  return <section className="dv-next" aria-labelledby={headingId} data-step={flow.step ?? 'none'}>
    {flow.step !== null ? <Track step={flow.step} /> : null}
    {conflict ? <div className="dv-next__body" role="alert"><div className="dv-next__say"><h2 id={headingId}>This just changed</h2><p>Someone updated it while you had it open. Load the latest version and try again.</p></div>
      <div className="dv-next__acts"><Button variant="inverse" onClick={onReload}>Load the latest</Button></div></div>
      : <div className="dv-next__body">
        <div className="dv-next__say" aria-live="polite"><h2 id={headingId}>{flow.title}</h2><p>{flow.text}</p>
          {stuck && !flow.missing.some(m => m.key === 'recordedBlocker') ? <p className="dv-next__stuck"><AlertTriangle aria-hidden="true" />{stuck}</p> : null}</div>
        {flow.action || flow.second ? <div className="dv-next__acts">
          {flow.action?.to ? <Link className="button" to={flow.action.to}>{flow.action.label}</Link> : flow.action ? <Button variant={flow.action.main ? 'primary' : 'secondary'} pendingLabel="Saving…" onClick={() => press(flow.action!.kind)}>{flow.action.label}</Button> : null}
          {flow.second ? <Button variant="quiet" onClick={() => press(flow.second!.kind)}>{flow.second.label}</Button> : null}
        </div> : null}
      </div>}
    {!conflict && flow.missing.length ? <ul className="dv-left">
      {flow.missing.map(m => {
        const text = <span className="dv-left__txt"><b>{m.label}</b><small>{m.hint}</small></span>
        const reachable = m.place && (m.place !== 'edit' || authoring?.editable)
        return <li key={m.key}>{reachable ? <button type="button" className="dv-left__row press press--row" onClick={() => onGo(m.place!)}><i aria-hidden="true" />{text}<ChevronRight aria-hidden="true" /></button>
          : <div className="dv-left__row"><i aria-hidden="true" />{text}</div>}</li>
      })}
    </ul> : null}
    {readinessApi && readiness ? <>
      <SubmitSheet open={sheet === 'submit'} item={item} readiness={readiness} api={readinessApi} onClose={() => setSheet(null)} onConflict={() => { setSheet(null); onConflict() }} onDone={() => finish('Sent for checking.')} />
      <ReviewSheet open={sheet === 'review'} item={item} readiness={readiness} api={readinessApi} comments={comments} files={files} onClose={() => setSheet(null)} onConflict={() => { setSheet(null); onConflict() }}
        onDone={accepted => finish(accepted ? 'Accepted. This one is done.' : 'Sent back to the owner.')} />
      <ReopenSheet open={sheet === 'take_back' || sheet === 'reopen'} takeBack={sheet === 'take_back'} item={item} readiness={readiness} api={readinessApi} comments={comments}
        onClose={() => setSheet(null)} onConflict={() => { setSheet(null); onConflict() }} onDone={() => finish('It is open again.')} />
    </> : null}
  </section>
}

/* ── Sending, checking and reopening ──────────────────────── */

type SheetProps = { open: boolean; item: DeliverableDetail; readiness: Readiness; api: ReadinessApi; onClose: () => void; onConflict: () => void }

/** One send at a time. When the connection drops, the same request is sent again, so it never applies twice. */
function useCheck(api: ReadinessApi, readiness: Readiness, onConflict: () => void) {
  const pending = useRef<{ command: ReadinessCommand; key: string } | null>(null)
  const [error, setError] = useState('')
  async function send(kind: 'submit' | 'accept' | 'reopen', evidence: string, reason: string) {
    if (!readiness.fingerprint) { onConflict(); return false }
    const command: ReadinessCommand = { kind, id: readiness.id, version: readiness.version, criteriaRevision: readiness.criteriaRevision, fingerprint: readiness.fingerprint, evidence, reason }
    const request = pending.current && JSON.stringify(pending.current.command) === JSON.stringify(command) ? pending.current : { command, key: crypto.randomUUID() }
    pending.current = request; setError('')
    const result = await api.run(request.command, request.key)
    if (result.ok) { pending.current = null; return true }
    if (!result.error.retryable) pending.current = null
    if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') { onConflict(); return false }
    setError(result.error.message); return false
  }
  return { send, error, setError }
}

/** Reasons are only useful where people read them, so they also go into the updates. */
async function postUpdate(comments: CommentsApi | undefined, workId: string, body: string) {
  if (!comments) return
  const result = await comments.execute({ workId, body, mentions: [], draft: false, action: 'edit', reason: '' }, crypto.randomUUID()).catch(() => null)
  if (!result?.ok) toast('It was sent, but your note wasn\'t posted. Add it under Updates so the owner sees it.', { tone: 'error' })
}

function Criteria({ item }: { item: DeliverableDetail }) {
  return <div className="dv-crit"><h3>What counts as done</h3><p className="record-text">{item.details?.acceptanceCriteria ?? 'This isn\'t set yet.'}</p></div>
}
const ErrorLine = ({ text }: { text: string }) => text ? <p className="field-error" role="alert"><AlertTriangle aria-hidden="true" />{text}</p> : null

function SubmitSheet({ open, item, readiness, api, onClose, onConflict, onDone }: SheetProps & { onDone: () => void }) {
  const id = useId()
  const { send, error, setError } = useCheck(api, readiness, onConflict)
  const [text, setText] = useState('')
  async function go() {
    if (!text.trim()) { setError('Say what you finished, and add the links if there are any.'); return false }
    if (!await send('submit', text.trim(), 'Sent for checking')) return false
    window.setTimeout(() => { setText(''); onDone() }, 500)
    return true
  }
  return <Sheet open={open} onClose={onClose} title="Send for checking" description={`${item.leadUnit ? `A head of ${item.leadUnit.name} or a PM` : 'A head or a PM'} compares it with what counts as done.`}
    footer={<SheetActions><Button block pendingLabel="Sending…" successLabel="Sent" onClick={go}>Send for checking</Button><Button block variant="quiet" onClick={onClose}>Not yet</Button></SheetActions>}>
    <div className="dv-sheet"><Criteria item={item} />
      <TextAreaField placeholder="Example: The poster is final and uploaded to our folder" id={id} label="What did you finish?" hint="Paste the links here, with a short line about each one." maxLength={4000} value={text} onChange={e => { setText(e.target.value); setError('') }} />
      <ErrorLine text={error} /></div>
  </Sheet>
}

function ReviewSheet({ open, item, readiness, api, comments, files, onClose, onConflict, onDone }: SheetProps & { comments?: CommentsApi; files?: ReactNode; onDone: (accepted: boolean) => void }) {
  const id = useId()
  const { send, error, setError } = useCheck(api, readiness, onConflict)
  const [checked, setChecked] = useState(false), [back, setBack] = useState(false), [note, setNote] = useState('')
  useEffect(() => { if (open) { setChecked(false); setBack(false); setError('') } }, [open, setError])
  async function accept() {
    if (!checked) { setError('Tick the box after you have checked the work.'); return false }
    return send('accept', 'Checked against what counts as done', 'Accepted')
  }
  async function sendBack() {
    const words = note.trim()
    if (!words) { setError('Tell the owner what needs to change.'); return false }
    if (!await send('reopen', words, words)) return false
    await postUpdate(comments, item.id, 'Sent back: ' + words)
    window.setTimeout(() => { setNote(''); onDone(false) }, 500)
    return true
  }
  return <Sheet open={open} onClose={onClose} title={back ? 'Send it back' : 'Check the work'} description={back ? 'It goes back to work, and your note shows under Updates.' : item.title}
    footer={back ? <SheetActions><Button block pendingLabel="Sending…" successLabel="Sent back" onClick={sendBack}>Send it back</Button><Button block variant="quiet" onClick={() => { setBack(false); setError('') }}>Go back to checking</Button></SheetActions>
      : <SheetActions><SlideConfirm action="accept" doneLabel="Accepted" onConfirm={accept} onDone={() => onDone(true)} /><Button block variant="secondary" onClick={() => { setBack(true); setError('') }}>Send it back</Button></SheetActions>}>
    <div className="dv-sheet">
      {back ? <TextAreaField placeholder="Example: Please use the new logo and add the date" id={id} label="What needs to change?" maxLength={2000} value={note} onChange={e => { setNote(e.target.value); setError('') }} />
        : <><Criteria item={item} />
          <div className="dv-crit"><h3>What {item.owner.name} sent</h3><p className="record-text">{readiness.submittedEvidence ?? 'They didn\'t leave a note, but you can look at the files and updates.'}</p></div>
          {files}
          <Checkbox checked={checked} onChange={e => { setChecked(e.target.checked); setError('') }} label="I checked the work against everything that counts as done." /></>}
      <ErrorLine text={error} />
    </div>
  </Sheet>
}

function ReopenSheet({ open, takeBack, item, readiness, api, comments, onClose, onConflict, onDone }: SheetProps & { takeBack: boolean; comments?: CommentsApi; onDone: () => void }) {
  const id = useId()
  const { send, error, setError } = useCheck(api, readiness, onConflict)
  const [note, setNote] = useState('')
  async function go() {
    const words = note.trim()
    if (!words) { setError('Say why in a few words. The others will want to know.'); return false }
    if (!await send('reopen', words, words)) return false
    await postUpdate(comments, item.id, (takeBack ? 'Taken back: ' : 'Reopened: ') + words)
    window.setTimeout(() => { setNote(''); onDone() }, 500)
    return true
  }
  const label = takeBack ? 'Take it back' : 'Reopen it'
  return <Sheet open={open} onClose={onClose} title={label} description="It goes back to being worked on, and then someone checks it again."
    footer={<SheetActions><Button block pendingLabel="Saving…" successLabel="Open again" onClick={go}>{label}</Button><Button block variant="quiet" onClick={onClose}>Leave it as it is</Button></SheetActions>}>
    <div className="dv-sheet"><TextAreaField placeholder="Example: The plan changed, so we no longer need this" id={id} label="Why?" hint="This also shows under Updates." maxLength={2000} value={note} onChange={e => { setNote(e.target.value); setError('') }} /><ErrorLine text={error} /></div>
  </Sheet>
}
