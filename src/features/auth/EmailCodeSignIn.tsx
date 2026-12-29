import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { CircleAlert, Clock3, MailX } from 'lucide-react'
import { Button } from '../../components/stage'
import { emailCodeErrorFrom, schoolEmail } from './emailCode'
import './EmailCodeSignIn.css'

// Email one-time-code sign-in for students whose school Google account is blocked from the Google consent screen.
// The integrator implements requestCode/verifyCode in gateway.ts with the existing Supabase client and throws
// emailCodeErrorFrom(error) on failure so this component can show the right message.

export type EmailCodeSignInProps = {
  requestCode: (email: string) => Promise<void>
  verifyCode: (email: string, code: string) => Promise<void>
  onSignedIn: () => void
  /** True while the person is entering a code, so the page can clear everything else away. */
  onStep?: (codeSent: boolean) => void
  /** Another way in comes first on this device, so this form's button steps back. */
  second?: boolean
  /** Must match Authentication -> Providers -> Email -> Email OTP length. */
  codeLength?: number
}

const SCHOOL_EMAIL = /^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@student\.ateneo\.edu$/
const RESEND_SECONDS = 60
// Auth refills its hourly email allowance gradually, so a few minutes is usually enough.
const BUSY_SECONDS = 180

// A field notice sits under the code input; a panel notice explains a limit and counts down to the next try.
type Notice = { tone: 'wait' | 'stop' | 'error'; title: string; body: string; hold?: number; field?: boolean }

function emailProblem(value: string) {
  const email = schoolEmail(value)
  if (!email) return 'Enter your school email.'
  if (!SCHOOL_EMAIL.test(email)) return 'Use your @student.ateneo.edu email.'
  return ''
}

function requestNotice(error: unknown): Notice {
  const failure = emailCodeErrorFrom(error)
  switch (failure.kind) {
    case 'busy': return { tone: 'wait', title: 'Sign-in emails are busy', hold: BUSY_SECONDS,
      body: 'Many people are signing in right now, so please try again in a few minutes. You can also use Google sign-in if it works for you.' }
    case 'cooldown': return { tone: 'wait', title: 'A code is already on its way', hold: failure.waitSeconds ?? RESEND_SECONDS,
      body: 'Check your inbox and spam folder for the last code before asking for another.' }
    case 'daily_limit': return { tone: 'stop', title: 'No more sign-in emails today', hold: RESEND_SECONDS,
      body: 'The workspace has sent all the email it can for today. Try again tomorrow, or sign in with Google. If this keeps happening, tell your committee head.' }
    case 'rate_limited': return { tone: 'wait', title: 'Too many requests', hold: RESEND_SECONDS,
      body: 'Too many codes were asked for from this network. Wait a minute and then try again.' }
    case 'not_allowed': return { tone: 'error', title: 'Email codes aren\'t available for this address',
      body: 'Use your @student.ateneo.edu email, or ask your committee head to check you are on this term\'s roster.' }
    default: return { tone: 'error', title: 'We couldn\'t send a code', body: 'Something went wrong on our side. Try again in a minute.' }
  }
}

function verifyNotice(error: unknown): Notice {
  const failure = emailCodeErrorFrom(error)
  if (failure.kind === 'invalid_code') return { tone: 'error', field: true, title: 'That code didn\'t work', body: 'Check the latest email or send a new code.' }
  if (failure.kind === 'rate_limited' || failure.kind === 'busy' || failure.kind === 'cooldown') return { tone: 'wait', title: 'Too many tries', hold: failure.waitSeconds ?? 300,
    body: 'Too many codes were checked from this network. Wait a few minutes and then send a new code.' }
  return { tone: 'error', title: 'We couldn\'t check that code', body: 'Try again in a moment.' }
}

function clock(seconds: number) { return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}` }

// Must match Supabase Auth > Sign In / Providers > Email OTP length (8 on this project).
export function EmailCodeSignIn({ requestCode, verifyCode, onSignedIn, onStep, second, codeLength = 8 }: EmailCodeSignInProps) {
  const id = useId()
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [sentTo, setSentTo] = useState('')
  const [code, setCode] = useState('')
  const [notice, setNotice] = useState<Notice | null>(null)
  const [busy, setBusy] = useState(false)
  const [resendAt, setResendAt] = useState(0)
  const [now, setNow] = useState(() => Date.now())
  const codeInput = useRef<HTMLInputElement>(null)
  const emailInput = useRef<HTMLInputElement>(null)
  const lastTried = useRef('')

  const waitSeconds = Math.max(0, Math.ceil((resendAt - now) / 1000))
  useEffect(() => {
    if (!resendAt) return
    const timer = window.setInterval(() => {
      const current = Date.now()
      setNow(current)
      if (current >= resendAt) window.clearInterval(timer)
    }, 1000)
    return () => window.clearInterval(timer)
  }, [resendAt])

  useEffect(() => { if (sentTo) codeInput.current?.focus(); onStep?.(!!sentTo) }, [sentTo, onStep])

  function hold(seconds: number) { const current = Date.now(); setNow(current); setResendAt(current + seconds * 1000) }

  async function send(target: string) {
    setBusy(true); setNotice(null)
    try {
      await requestCode(target)
      setSentTo(target); setCode(''); lastTried.current = ''
      hold(RESEND_SECONDS)
    } catch (cause) {
      const next = requestNotice(cause)
      setNotice(next)
      if (next.hold) hold(next.hold)
    } finally { setBusy(false) }
  }

  async function verify(value: string) {
    if (busy || value.length !== codeLength || value === lastTried.current) return
    lastTried.current = value
    setBusy(true); setNotice(null)
    try {
      await verifyCode(sentTo, value)
      onSignedIn()
    } catch (cause) {
      const next = verifyNotice(cause)
      setNotice(next)
      if (next.hold) hold(next.hold)
      window.setTimeout(() => codeInput.current?.select(), 0)
    } finally { setBusy(false) }
  }

  function submitEmail(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    const problem = emailProblem(email)
    setEmailError(problem)
    if (problem) { emailInput.current?.focus(); return }
    void send(schoolEmail(email))
  }

  function submitCode(event: FormEvent) {
    event.preventDefault()
    if (code.length !== codeLength) { setNotice({ tone: 'error', field: true, title: `Enter the ${codeLength}-digit code from the email.`, body: '' }); return }
    lastTried.current = ''
    void verify(code)
  }

  function changeCode(raw: string) {
    // Paste-friendly: keep digits only, so "123 456" or "Code: 12345678" both work.
    const digits = raw.replace(/\D/g, '').slice(0, codeLength)
    setCode(digits)
    if (notice?.field) setNotice(null)
    if (digits.length === codeLength) void verify(digits)
  }

  function changeEmail() {
    setSentTo(''); setCode(''); setNotice(null); setResendAt(0); lastTried.current = ''
    window.setTimeout(() => emailInput.current?.focus(), 0)
  }

  const errorId = `${id}-error`
  const Icon = notice?.tone === 'stop' ? MailX : notice?.tone === 'wait' ? Clock3 : CircleAlert
  const codeInvalid = notice?.field === true
  return <div className="email-code">
      {!sentTo ? <form className="email-code__form" onSubmit={submitEmail} noValidate>
        <div className="form-field">
          <label htmlFor={`${id}-email`}>School email</label>
          <input ref={emailInput} id={`${id}-email`} type="email" inputMode="email" autoComplete="email" autoCapitalize="none" spellCheck={false}
            placeholder="name@student.ateneo.edu" value={email} disabled={busy}
            aria-invalid={emailError ? true : undefined} aria-describedby={emailError ? `${id}-email-error` : notice ? errorId : undefined}
            onChange={(event) => { setEmail(event.target.value); if (emailError) setEmailError('') }}
            onBlur={() => { if (email.trim()) { setEmail(schoolEmail(email)); setEmailError(emailProblem(email)) } }} />
          {emailError ? <p className="field-error" id={`${id}-email-error`}>{emailError}</p> : null}
        </div>
        <button className={second ? 'si-btn si-btn--line' : 'si-btn si-btn--primary'} type="submit" disabled={!busy && waitSeconds > 0} aria-disabled={busy || undefined} aria-busy={busy || undefined}>
          {busy ? <span className="dot-ring" aria-hidden="true" /> : null}
          {busy ? 'Sending your code…' : waitSeconds > 0 ? `Try again in ${clock(waitSeconds)}` : 'Email me a code'}
        </button>
      </form> : <form className="email-code__form" onSubmit={submitCode} noValidate>
        <div className="email-code__sent" role="status"><h1>Check your email</h1>
          <p>We sent an {codeLength}-digit code to <strong>{sentTo}</strong>. It can take a minute, and it sometimes lands in spam.</p></div>
        <div className="form-field">
          <label htmlFor={`${id}-code`}>Your code</label>
          <input ref={codeInput} id={`${id}-code`} className="email-code__code" type="text" inputMode="numeric" autoComplete="one-time-code"
            maxLength={codeLength * 3} placeholder={'0'.repeat(codeLength)} value={code} disabled={busy}
            aria-invalid={codeInvalid ? true : undefined} aria-describedby={notice ? errorId : undefined}
            onChange={(event) => changeCode(event.target.value)} />
          {codeInvalid ? <p className="field-error" id={errorId} role="alert">{notice.title}{notice.body ? '. ' + notice.body : ''}</p> : null}
        </div>
        <button className="si-btn si-btn--primary" type="submit" aria-disabled={busy || undefined} aria-busy={busy || undefined}>
          {busy ? <span className="dot-ring" aria-hidden="true" /> : null}{busy ? 'Checking…' : 'Sign in'}
        </button>
        <div className="email-code__actions">
          <Button variant="quiet" disabled={busy || waitSeconds > 0} onClick={() => { void send(sentTo) }}>
            {waitSeconds > 0 ? `Send a new code in ${clock(waitSeconds)}` : 'Send a new code'}
          </Button>
          <Button variant="quiet" disabled={busy} onClick={changeEmail}>Use a different email</Button>
        </div>
      </form>}
      {notice && !codeInvalid ? <div className={`email-code__notice email-code__notice--${notice.tone}`}>
        <Icon className="email-code__notice-icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        <div>
          {/* Announced once; the ticking countdown sits outside the alert so it isn't read out every second. */}
          <div id={errorId} role="alert"><p className="email-code__notice-title">{notice.title}</p><p>{notice.body}</p></div>
          {notice.hold && waitSeconds > 0 ? <p className="email-code__notice-wait">You can try again in <strong>{clock(waitSeconds)}</strong>.</p>
            : notice.hold ? <p className="email-code__notice-wait">You can try again now.</p> : null}
        </div>
      </div> : null}
  </div>
}
