import { useEffect, useState } from 'react'
import { Fingerprint } from 'lucide-react'
import { Link, useLoaderData, useLocation, useNavigate } from 'react-router'
import { appPath } from '../../lib/basePath'
import { AccessDenied } from './AccessDenied'
import { EmailCodeSignIn } from './EmailCodeSignIn'
import type { AuthGateway, AuthResult } from './gateway'
import { passkeyUsedHere } from './passkeys'
import { safeReturnPath } from './redirects'
import { GoogleG } from './GoogleG'
import { SignInFrame } from './SignInFrame'

export function LoginPage({ gateway }: { gateway: AuthGateway }) {
  const result = useLoaderData() as AuthResult
  const location = useLocation()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [guestHelp, setGuestHelp] = useState(false)
  const [codeSent, setCodeSent] = useState(false)
  const [usedHere] = useState(passkeyUsedHere)
  const [passkeys, setPasskeys] = useState(false)
  const [keyBusy, setKeyBusy] = useState(false)
  useEffect(() => {
    let live = true
    void gateway.passkeys?.available().then(on => { if (live) setPasskeys(on) })
    return () => { live = false }
  }, [gateway])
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
  const signedIn = () => window.location.replace(appPath(returnTo))
  async function usePasskey() {
    if (keyBusy || !gateway.passkeys) return
    setKeyBusy(true); setError('')
    try { if (await gateway.passkeys.signIn()) { signedIn(); return } } catch (cause) { setError((cause as Error).message) }
    setKeyBusy(false)
  }
  // Someone who has used it on this device sees it first; everyone else finds it under Google.
  const hereFirst = passkeys && usedHere && !guestEntry
  const passkeyButton = (look: string) => <button type="button" className={'si-btn ' + look} aria-disabled={keyBusy || undefined} aria-busy={keyBusy || undefined} onClick={() => void usePasskey()}>
    {keyBusy ? <span className="dot-ring" aria-hidden="true" /> : <Fingerprint size={20} strokeWidth={1.9} aria-hidden="true" />}
    {keyBusy ? 'Follow the prompt…' : 'Face ID or fingerprint'}
  </button>
  return <SignInFrame>
        {result.state === 'denied' && !guestEntry ? <div className="si-card si-card--denied">
          <AccessDenied email={result.email} method={result.method} onSignOut={async () => {
            await gateway.signOut()
            // The login loader runs again and finds no session, so the sign-in choices show.
            await navigate(returnTo === '/' ? '/login' : '/login?returnTo=' + encodeURIComponent(returnTo), { replace: true })
          }} />
        </div> : <div className="si-card">
          {codeSent ? null : <>
            <h1>{guestEntry ? 'Open your invitation' : 'Sign in to the core team workspace'}</h1>
            <p>{guestEntry ? 'Sign in with the Google account your invite was sent to.' : 'Enter your school email, and we\'ll send you a code. There\'s no password to remember.'}</p>
          </>}
          {termProblem ? <p className="si-note" role="status">That term couldn't be opened. Sign in again, or <Link to="/search">go back to your current workspace</Link>.</p> : null}
          {params.get('reason') === 'expired' ? <p className="si-note" role="status">You were signed out after a while. Sign in again to pick up where you left off.</p> : null}
          {error ? <p className="si-note si-note--alert" role="alert">{error}</p> : null}
          {result.state === 'unavailable' ? <p className="si-note si-note--alert" role="alert">Sign-in isn't set up for this address yet. Ask your committee head.</p> : <>
            {denied ? <p className="si-note si-note--alert" role="alert">{guestEntry ? 'We couldn\'t confirm your guest invite. Use the Google account it was sent to, or ask the organizer who invited you.'
              : 'We couldn\'t open the workspace for that account. Sign in with your @student.ateneo.edu address, or ask your PM to check you\'re on this term\'s roster with that exact email.'}</p> : null}
            {result.state === 'error' ? <p className="si-note si-note--alert" role="alert">We couldn't check your access. Try again in a moment.</p> : null}
            {hereFirst && !codeSent ? <>{passkeyButton('si-btn--primary')}<p className="si-or">or</p></> : null}
            {!guestEntry ? <EmailCodeSignIn second={hereFirst} requestCode={email => gateway.requestEmailCode(email)} verifyCode={(email, code) => gateway.verifyEmailCode(email, code)}
              onSignedIn={signedIn} onStep={setCodeSent} /> : null}
            {codeSent ? null : <>
            {!guestEntry ? <p className="si-or">or</p> : null}
            <button type="button" className={guestEntry ? 'si-btn si-btn--primary' : 'si-btn si-btn--line'} aria-disabled={busy || undefined} aria-busy={busy || undefined} onClick={() => void start(denied)}>
              {busy ? <span className="dot-ring" aria-hidden="true" /> : <span className="si-g"><GoogleG /></span>}
              {busy ? 'Opening Google…' : denied ? 'Use another Google account' : 'Continue with Google'}
            </button>
            {passkeys && !hereFirst && !guestEntry ? passkeyButton('si-btn--line') : null}
            {!guestEntry ? <p className="si-hint">Ateneo blocks Google sign-in for some accounts. If yours says "Access blocked", use the email code. It opens the same workspace.</p> : null}
            </>}
          </>}
          {!guestEntry && !codeSent ? <button type="button" className="si-guest" aria-expanded={guestHelp} aria-controls="si-guest-help" onClick={() => setGuestHelp(open => !open)}>Speaker or guest? Here's how to get in.</button> : null}
          {guestHelp && !guestEntry && !codeSent ? <p className="si-note" id="si-guest-help">Open the invite link an organizer sent you, then sign in with the Google account it was sent to. If you lost it, ask the organizer for a new one.</p> : null}
          {import.meta.env.DEV ? <Link className="si-dev" to="/preview">Development shell preview</Link> : null}
        </div>}
  </SignInFrame>
}
