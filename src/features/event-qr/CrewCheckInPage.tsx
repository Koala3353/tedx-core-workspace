import { useRef, useState } from 'react'
import { Link, useParams } from 'react-router'
import { CircleCheck } from 'lucide-react'
import { EventHead } from '../speaker-portal/event-ui'
import { ErrorState } from '../../components/FeedbackState'
import { Button } from '../../components/stage'
import { formatTime } from '../../lib/format'
import { validToken, type CheckInReceipt, type EventQrApi } from './api'
import './event-qr.css'

/** Opened from the crew door QR code: one big "I'm here" button. */
export function CrewCheckInPage({ api }: { api: EventQrApi }) {
  const { token } = useParams()
  const [busy, setBusy] = useState(false)
  const [receipt, setReceipt] = useState<CheckInReceipt | null>(null)
  const [error, setError] = useState('')
  const done = useRef<HTMLHeadingElement>(null)

  if (!validToken(token)) return <div className="eqr-checkin ev-page">
    <EventHead title="Crew check-in" />
    <ErrorState title="This check-in code doesn't work" description="It may be old or cut off, so scan the code at the crew door again." />
  </div>

  async function checkIn(value: string) {
    setBusy(true); setError('')
    const result = await api.checkIn(value)
    setBusy(false)
    if (!result.ok) { setError(result.error.message); return }
    setReceipt(result.value)
    requestAnimationFrame(() => done.current?.focus())
  }

  return <div className="eqr-checkin ev-page">
    <EventHead title="Crew check-in" description="Tap once when you arrive so the PMs know you’re here." />
    {receipt ? <section className="eqr-checkin__done" aria-labelledby="eqr-checkin-done">
      <CircleCheck size={48} strokeWidth={1.75} aria-hidden="true" />
      <h2 id="eqr-checkin-done" ref={done} tabIndex={-1}>
        {receipt.already ? `You’re already checked in, ${receipt.name}.` : `You’re checked in, ${receipt.name}.`}
      </h2>
      <p>{receipt.already ? 'You checked in' : 'Arrived'} at {formatTime(receipt.checkedInAt)}.</p>
      <Link className="button button--secondary" to="/event/run-of-show">Open the run of show</Link>
    </section> : <>
      <Button block className="eqr-checkin__button" variant="primary" pending={busy} pendingLabel="Checking you in…" onClick={() => void checkIn(token)}>I’m here</Button>
      {error ? <p className="field-error" role="alert">{error}</p> : null}
    </>}
  </div>
}
