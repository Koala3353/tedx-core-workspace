import { useState } from 'react'
import { Link, useLoaderData, useLocation, useNavigate } from 'react-router'
import { eventName, licenseLine } from '../../components/TedxLockup'
import { StageLight } from '../../components/stage'
import { appPath } from '../../lib/basePath'
import { AccessDenied } from './AccessDenied'
import { EmailCodeSignIn } from './EmailCodeSignIn'
import type { AuthGateway, AuthResult } from './gateway'
import { safeReturnPath } from './redirects'
import { GoogleG, SignInCountdown } from './SignInCountdown'
import './signin.css'

const LOGO_ON_DARK = `${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`

export function LoginPage({ gateway }: { gateway: AuthGateway }) {
  const result = useLoaderData() as AuthResult
  const location = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [guestHelp, setGuestHelp] = useState(false)
  const params = new URLSearchParams(location.search)
  const denied = result.state === 'denied' || params.get('reason') === 'denied'
  const returnTo = safeReturnPath(params.get('returnTo'))
  const guestEntry = returnTo === '/shared' || returnTo === '/my-part' || returnTo === '/guest/redeem'
  const termProblem = new URLSearchParams(returnTo.split('?')[1]).has('term')
  async function start(switchAccount = false) {
    if (busy) return
    setBusy(true); setError('')
    try {
      if (switchAccount) await gateway.signOut()
      await gateway.beginGoogle(returnTo)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Sign-in could not start. Try again.'); setBusy(false) }
  }
  return <div className="signin stage">
    <StageLight haze={14} />
    <div className="si-grain" aria-hidden="true" />
    <main className="si-main">
      <div className={result.state === 'denied' && !guestEntry ? 'si si--denied' : 'si'}>
        <div className="si-stagecol">
          <img className="si-logo" src={LOGO_ON_DARK} width={2087} height={322} alt={`${eventName}, x = independently organized TED event`} />
          <SignInCountdown />
        </div>
        {result.state === 'denied' && !guestEntry ? <div className="si-card si-card--denied">
          <AccessDenied email={result.email} method={result.method} onSignOut={async () => {
            await gateway.signOut()
            // The login loader runs again and finds no session, so the sign-in choices show.
            await navigate(returnTo === '/' ? '/login' : '/login?returnTo=' + encodeURIComponent(returnTo), { replace: true })
          }} />
        </div> : <div className="si-card">
          <h1>{guestEntry ? 'Welcome, guest' : 'Welcome backstage'}</h1>
          <p>{guestEntry ? 'Sign in with the Google account your invite was sent to.' : <>Your team is already here. Sign in with your <strong>student.ateneo.edu</strong> Google account.</>}</p>
          {termProblem ? <p className="si-note" role="status">That term couldn't be opened. Sign in again, or <Link to="/search">go back to your current workspace</Link>.</p> : null}
          {params.get('reason') === 'expired' ? <p className="si-note" role="status">You were signed out after a while. Sign in again to pick up where you left off.</p> : null}
          {result.state === 'unavailable' ? <p className="si-note si-note--alert" role="alert">Sign-in isn't set up for this address yet. Ask your committee head.</p> : <>
            {denied ? <p className="si-note si-note--alert" role="alert">{guestEntry ? 'We couldn\'t confirm your guest invite. Use the Google account it was sent to, or ask the organizer who invited you.'
              : 'We couldn\'t open the workspace for that account. Sign in with your @student.ateneo.edu address, or ask your PM to check you\'re on this term\'s roster with that exact email.'}</p> : null}
            {result.state === 'error' ? <p className="si-note si-note--alert" role="alert">We couldn't check your access. Try again in a moment.</p> : null}
            {!guestEntry ? <p className="si-note si-note--heads-up"><strong>Google says "Access blocked"?</strong> Ateneo blocks this app for some student accounts, and only Ateneo IT can change that. If that happens, tap "Use an email code instead" below. <strong>An email code</strong> signs you in to the same workspace.</p> : null}
            <button type="button" className="si-btn si-btn--primary" aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void start(denied)}>
              {busy ? <span className="si-spin" aria-hidden="true" /> : <span className="si-g"><GoogleG /></span>}
              {busy ? 'Opening Google…' : denied ? 'Use another Google account' : 'Continue with Google'}
            </button>
            {!guestEntry ? <EmailCodeSignIn requestCode={email => gateway.requestEmailCode(email)} verifyCode={(email, code) => gateway.verifyEmailCode(email, code)}
              onSignedIn={() => window.location.replace(appPath(returnTo))} /> : null}
          </>}
          {error ? <p className="si-note si-note--alert" role="alert">{error}</p> : null}
          {!guestEntry ? <button type="button" className="si-guest" aria-expanded={guestHelp} aria-controls="si-guest-help" onClick={() => setGuestHelp(open => !open)}>Speaker or guest? Use the link in your invite.</button> : null}
          {guestHelp && !guestEntry ? <p className="si-note" id="si-guest-help">Open the invite link an organizer sent you, then sign in with the Google account it was sent to. If you lost it, ask the organizer for a new one.</p> : null}
          {import.meta.env.DEV ? <Link className="si-dev" to="/preview">Development shell preview</Link> : null}
        </div>}
      </div>
    </main>
    <p className="si-foot">{licenseLine}</p>
  </div>
}
