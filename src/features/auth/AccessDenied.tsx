import { useRef, useState } from 'react'
import { developerContact } from '../../components/TedxLockup'
import type { SignInMethod } from './gateway'

/*
 * Signed in, but resolve_auth_context() opened no workspace. Denial has several causes (not on
 * this term's roster, roster entry not active, a different email on the roster, a personal
 * address, an account conflict), so the page names the likely ones instead of guessing one.
 *
 * "Message the developer" is an email, not the in-app sheet: the developer-message function only
 * accepts workspace members and guests, and this account is neither yet.
 */

const methodLabel = (method?: SignInMethod) => method === 'google' ? 'Google' : method === 'email' ? 'Email code' : 'Not known'

export function developerMailto({ email, method, page }: { email?: string; method?: SignInMethod; page: string }): string {
  const time = new Date().toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', hour12: true, minute: '2-digit', timeZone: 'Asia/Manila' })
  const body = [
    `Hi ${developerContact.name.split(' ')[0]},`,
    '',
    'I signed in to the TEDx workspace, but it said it couldn\'t open the workspace for my account.',
    '',
    `Signed-in email: ${email ?? 'Not shown'}`,
    `Sign-in method: ${methodLabel(method)}`,
    `Time: ${time}, Manila`,
    `Page: ${page}`,
    '',
    'My name and committee: ',
  ].join('\n')
  return `mailto:${developerContact.email}?subject=${encodeURIComponent('Workspace access: account not opening')}&body=${encodeURIComponent(body)}`
}

export function AccessDenied({ email, method, onSignOut }: { email?: string; method?: SignInMethod; onSignOut: () => Promise<void> }) {
  const [busy, setBusy] = useState<'switch' | 'out' | null>(null)
  const [problem, setProblem] = useState('')
  const lock = useRef(false)
  async function leave(kind: 'switch' | 'out') {
    if (lock.current) return
    lock.current = true
    setBusy(kind); setProblem('')
    try { await onSignOut() } catch {
      lock.current = false
      setBusy(null)
      setProblem('Couldn\'t sign you out. Check your connection and try again.')
    }
  }
  const school = email ? /@student\.ateneo\.edu$/i.test(email) : null
  return <section className="si-denied" aria-labelledby="si-denied-title">
    <h1 id="si-denied-title">We couldn't open the workspace for this account</h1>
    <div className="si-denied__who" role="status">
      <span className="si-denied__label">Signed in as</span>
      <strong className="si-denied__email">{email ? <>{email.split('@')[0]}<wbr />{email.includes('@') ? '@' + email.split('@').slice(1).join('@') : ''}</> : 'an account we couldn\'t read'}</strong>
      {method ? <span className="si-denied__method">with {method === 'google' ? 'Google' : 'an email code'}</span> : null}
    </div>
    <div className="si-denied__block">
      <h2>This usually means</h2>
      <ul>
        {school === false ? <li><strong>This isn't a school address.</strong> The workspace only opens for @student.ateneo.edu accounts.</li> : null}
        <li>You're not on this term's roster yet, or your entry isn't active this term.</li>
        <li>The roster has a different email for you.</li>
        {school !== false ? <li>You used a personal address instead of your school one.</li> : null}
        <li>Rarely, the account is linked to another sign-in and needs the developer to fix it.</li>
      </ul>
    </div>
    <div className="si-denied__block">
      <h2>What to do</h2>
      <ol>
        <li>Check you used your <strong>@student.ateneo.edu</strong> address.</li>
        <li>Ask your PM to check you're on this term's roster with this exact email.</li>
        <li>If you are still stuck, message the developer. Your email, the time and how you signed in are filled in for you.</li>
      </ol>
    </div>
    {problem ? <p className="si-note si-note--alert" role="alert">{problem}</p> : null}
    <div className="si-denied__actions">
      <button type="button" className="si-btn si-btn--primary" aria-disabled={busy !== null || undefined} aria-busy={busy === 'switch' || undefined} onClick={() => void leave('switch')}>
        {busy === 'switch' ? <span className="si-spin" aria-hidden="true" /> : null}
        {busy === 'switch' ? 'Signing out…' : 'Try a different account'}
      </button>
      <a className="si-btn si-btn--glass" href={developerMailto({ email, method, page: window.location.href })}>Message the developer</a>
      <button type="button" className="si-guest si-denied__out" aria-disabled={busy !== null || undefined} onClick={() => void leave('out')}>
        {busy === 'out' ? 'Signing out…' : 'Sign out'}
      </button>
    </div>
  </section>
}
