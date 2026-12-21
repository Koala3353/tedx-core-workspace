import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Bell, BellRing, Check, Copy, Mail, Minus, MonitorSmartphone, Moon, Send, Sun } from 'lucide-react'
import { Button, Switch } from '../../components/stage'
import { TelegramConnect } from '../integrations/telegram/TelegramConnect'
import { useTelegramStatus } from '../reach/useTelegramStatus'
import { PendingButton } from '../../components/PendingButton'
import { toast } from '../../components/Toast'
import { celebrate } from '../../components/celebrate/celebrate'
import { TextField } from '../../components/TextField'
import { setThemeChoice, useTheme, type ThemeChoice } from '../../app/shellServices'
import { installPlatform, isStandalone, useInstallPrompt } from '../../app/InstallWorkspace'
import { appPath } from '../../lib/basePath'
import { profileFields, type OwnProfile, type ProfileGateway, type ProfileValues } from '../account/gateway'
import { profileDirty, saveProfile } from '../account/ProfileEditor'
import { contactError } from '../people/contacts'
import type { NotificationsApi } from '../notifications/api'
import type { DeviceState } from '../notifications/push'
import { modeOptions, recommendedPending, useAlertChannels, type AlertMode, type RecommendedResult } from '../notifications/channels'
import { InstallSteps, isPhone, rememberInstallAccepted } from '../install/InstallBanner'
import '../shared/shared.css'

/** A step may save before moving on. Resolve false to stay on the step (the step shows why). */
export type Commit = () => Promise<boolean>
export type StepProps = { headingId: string; registerCommit: (commit: Commit | null) => void }

function StepHeading({ id, children, lead }: { id: string; children: ReactNode; lead?: ReactNode }) {
  return <div className="setup-step__head">
    <h2 id={id} tabIndex={-1}>{children}</h2>
    {lead ? <p className="setup-step__lead">{lead}</p> : null}
  </div>
}

/* 1. Welcome */
export function WelcomeStep({ headingId, name, committee, position, guest }: StepProps & { name: string; committee?: string | null; position?: string | null; guest: boolean }) {
  const role = [position, committee && committee !== position ? committee : null].filter(Boolean).join(' · ')
  return <>
    <StepHeading id={headingId}>Welcome to the <span className="setup-x">TEDx</span>AteneodeManilaU {guest ? 'workspace' : 'core workspace'}</StepHeading>
    <div className="setup-identity">
      <span className="setup-identity__initial" aria-hidden="true">{name.trim().charAt(0).toUpperCase() || '?'}</span>
      <span className="setup-identity__text">
        <strong>{name}</strong>
        <span>{guest ? 'Guest access' : role || 'Core team'}</span>
      </span>
    </div>
    <p>{guest ? 'This is where you see the work the team shared with you, and send back what they need.'
      : 'This is where the core team keeps tasks, deadlines and asks between committees, so nothing gets lost in group chats.'}</p>
    <p className="muted">Setup takes about a minute, and you can change all of it later in Settings.</p>
  </>
}

/* 2. Profile: the same fields and commands as the Account page (features/account). */
const emptyValues: ProfileValues = { course: null, yearLevel: null, messenger: null, telegram: null }
const pickValues = (p: ProfileValues): ProfileValues => ({ course: p.course, yearLevel: p.yearLevel, messenger: p.messenger, telegram: p.telegram })

export function ProfileStep({ headingId, registerCommit, api, termId }: StepProps & { api?: ProfileGateway; termId?: string }) {
  const [current, setCurrent] = useState<OwnProfile | null>(null)
  const [values, setValues] = useState<ProfileValues>(emptyValues)
  const [state, setState] = useState<'loading' | 'ready' | 'unavailable'>(api && termId ? 'loading' : 'ready')
  const [error, setError] = useState('')
  const [touched, setTouched] = useState(false)
  const latest = useRef({ current, values })
  useEffect(() => { latest.current = { current, values } })

  useEffect(() => {
    if (!api || !termId) return
    let live = true
    void api.read(termId).then(result => {
      if (!live) return
      setCurrent(result); setValues(pickValues(result)); setState('ready')
    }).catch(() => { if (live) setState('unavailable') })
    return () => { live = false }
  }, [api, termId])

  useEffect(() => {
    registerCommit(async () => {
      const { current: base, values: v } = latest.current
      if (!api || !termId || !base) return true
      if (contactError('messenger', v.messenger) || contactError('telegram', v.telegram)) {
        setTouched(true)
        return false
      }
      if (!profileDirty(base, v)) return true
      setError('')
      try {
        const next = await saveProfile(api, termId, base, v, () => crypto.randomUUID())
        setCurrent(next); setValues(pickValues(next))
        return true
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Couldn\'t save your profile. Try again, or skip and finish it in Settings.')
        return false
      }
    })
    return () => registerCommit(null)
  }, [api, termId, registerCommit])

  const fields = profileFields.filter(field => !current || current.contactsAvailable || (field.value !== 'messenger' && field.value !== 'telegram'))
  return <>
    <StepHeading id={headingId} lead="Every field is optional. Core members can see what you add, so they can reach you.">Your profile</StepHeading>
    {error ? <p className="setup-alert" role="alert">{error}</p> : null}
    {state === 'loading' ? <p className="muted" role="status">Loading your profile…</p>
      : state === 'unavailable' ? <p className="muted" role="status">Couldn't load your profile right now. Skip this step and fill it in later from Settings.</p>
        : <div className="setup-fields">
          {fields.map(field => {
            const problem = field.value === 'messenger' || field.value === 'telegram' ? contactError(field.value, values[field.value]) : ''
            return <div className="setup-field" key={field.value}>
              <TextField id={`setup-${field.value}`} label={field.label} hint={field.hint} placeholder={field.placeholder} maxLength={field.max}
                value={values[field.value] ?? ''} autoComplete="off" spellCheck={false} error={touched && problem ? problem : undefined}
                onBlur={() => { if (problem) setTouched(true) }}
                onChange={event => setValues({ ...values, [field.value]: event.target.value || null })} />
            </div>
          })}
        </div>}
    {!api ? <p className="muted">This is only a preview, so nothing here is saved.</p> : null}
  </>
}

/*
 * 3. Notifications: every channel in one place. Email reminders and this device are recommended,
 * the bell in the app is always on, Telegram is optional. Same RPCs as Settings and Notifications.
 */
const deviceText: Record<DeviceState, string> = {
  loading: 'Checking this device…',
  on: 'On, so alerts show here even when the workspace is closed.',
  off: 'Off on this device.',
  blocked: 'Blocked by your browser for this site.',
  unsupported: 'This browser can\'t show notifications, but Chrome, Edge, Firefox and Safari can. Email still works.',
  'ios-install': 'On iPhone and iPad, this works only from the Home Screen app.',
  dev: 'This only works on the published workspace, not in local development.',
  unconfigured: 'This is not available until an admin finishes setting it up, but email still works.',
}

function Recommended() {
  return <span className="setup-badge">Recommended</span>
}

export function NotificationsStep({ headingId, api, termId }: StepProps & { api?: NotificationsApi; termId?: string }) {
  const { channels: c, turnOnRecommended, toggleEmail, toggleDevice, changeMode, refresh } = useAlertChannels(api, termId)
  const [busy, setBusy] = useState<'' | 'both' | 'email' | 'device' | 'mode'>('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const button = useRef<HTMLDivElement>(null)
  const emailId = useId(), deviceId = useId()
  const pending = recommendedPending(c)
  const bothOn = c.email === 'on' && c.device === 'on'
  const telegramStatus = useTelegramStatus(api?.telegram, termId)
  // Telegram leads when this workspace has the bot (or the person is already linked).
  const telegram = !!api?.telegram && !!termId && !!telegramStatus && (telegramStatus.bot || telegramStatus.state !== 'unlinked')
  const label = pending.email && pending.device ? 'Turn on both' : pending.email ? 'Turn on email reminders' : 'Turn on this device'

  function deviceProblem(result: RecommendedResult['device']): string {
    return result === 'blocked' ? 'Your browser blocked notifications for this site. See how to allow them below.'
      : result === 'dismissed' ? 'Device notifications stay off until you choose Allow when your browser asks. Try again any time.'
        : result === 'unavailable' ? 'Couldn\'t turn on notifications on this device. Try again, or later from Settings.' : ''
  }

  async function both() {
    if (busy) return
    setBusy('both'); setNotice(''); setError('')
    // turnOnRecommended asks for device permission first, inside this click.
    const result = await turnOnRecommended()
    setBusy('')
    const problems = [deviceProblem(result.device), pending.email && !result.email ? 'Couldn\'t turn on email reminders. Try again.' : ''].filter(Boolean)
    const deviceOk = result.device === 'on' || !pending.device
    if (!problems.length) {
      void celebrate(button.current?.querySelector('button'), 'save')
      toast(pending.email && pending.device ? 'Email reminders and device notifications are on.' : pending.email ? 'Email reminders are on.' : 'Device notifications are on.')
    } else {
      setError(problems.join(' '))
      if (pending.email && result.email) setNotice('Email reminders are on.')
      else if (pending.device && deviceOk) setNotice('Device notifications are on.')
    }
  }

  async function flipEmail() {
    if (busy || (c.email !== 'on' && c.email !== 'off')) return
    const enable = c.email === 'off'
    setBusy('email'); setNotice(''); setError('')
    const ok = await toggleEmail(enable)
    setBusy('')
    if (ok) setNotice(enable ? 'Email reminders are on.' : 'Email reminders are off.')
    else setError('Couldn\'t change email reminders. Try again.')
  }

  async function flipDevice() {
    if (busy || (c.device !== 'on' && c.device !== 'off')) return
    const enable = c.device === 'off'
    setBusy('device'); setNotice(''); setError('')
    const result = await toggleDevice(enable)
    setBusy('')
    if (!enable) setNotice(result === 'unavailable' ? '' : 'Device notifications are off on this device.')
    if (!enable && result === 'unavailable') setError('Couldn\'t turn notifications off. Try again.')
    else if (enable && result === 'on') setNotice('Device notifications are on.')
    else if (enable) setError(deviceProblem(result))
  }

  async function pickMode(mode: AlertMode) {
    if (busy || c.mode === mode) return
    setBusy('mode'); setNotice(''); setError('')
    const ok = await changeMode(mode)
    setBusy('')
    if (ok) setNotice('Alert timing saved.')
    else setError('Couldn\'t save alert timing. Try again.')
  }

  const switchable = (state: string) => state === 'on' || state === 'off'
  return <>
    <StepHeading id={headingId} lead={telegram ? 'Hear about deadlines and requests while the workspace is closed. Telegram is the quickest, since it takes one tap and messages arrive where you already chat.'
      : 'Deadlines and requests reach you even when the workspace is closed. We recommend turning on both email and this device.'}>Notifications</StepHeading>

    {telegram && api?.telegram && termId ? <div className="setup-telegram setup-telegram--first">
      <span className="setup-telegram__head"><Send className="icon" size={20} strokeWidth={1.5} aria-hidden="true" /><strong>Telegram</strong><Recommended /></span>
      <p className="setup-telegram__why">You get a message the day before something is due and whenever someone needs your OK, with a button that takes you back to it.</p>
      <TelegramConnect api={api.telegram} term={termId} compact />
    </div> : null}
    {telegram ? <h3 className="setup-sub">Email and this device</h3> : null}

    {pending.email || pending.device || busy === 'both' ? <div className="setup-recommend" ref={button}>
      <PendingButton className={'button button--block setup-recommend__button ' + (telegram ? 'button--secondary' : 'button--inverse')} pending={busy === 'both'} pendingLabel="Turning on…" disabled={!!busy && busy !== 'both'} onClick={() => both()}>
        <BellRing className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />{label}
      </PendingButton>
      {pending.device ? <p className="setup-recommend__hint">When your browser asks to allow notifications, choose Allow.</p> : null}
    </div> : bothOn ? <p className="setup-recommend setup-recommend--done"><Check className="icon" size={18} strokeWidth={2} aria-hidden="true" />Email and this device are both on, so you're set.</p> : null}

    <ul className="setup-channels">
      <li className="setup-channel">
        <Mail className="icon setup-channel__icon" size={20} strokeWidth={1.5} aria-hidden="true" />
        <span className="setup-channel__text">
          <strong id={emailId}>Email reminders {telegram ? null : <Recommended />}</strong>
          <span>Your sign-in email gets a note when work is due soon or overdue, an approval waits on you, or an announcement needs acknowledging.</span>
          <span className="setup-channel__state" id={emailId + '-state'} data-state={c.email}>{c.email === 'loading' ? 'Checking…' : c.email === 'on' ? 'On' : c.email === 'off' ? 'Off' : 'Not available'}{c.email === 'unavailable' ? '. ' + (c.emailNote || 'Email isn\'t ready for you yet.') + ' Ask a PM if this looks wrong.' : c.emailNote ? '. ' + c.emailNote : ''}</span>
        </span>
        {switchable(c.email) ? <Switch checked={c.email === 'on'} label="Email reminders" describedBy={emailId + '-state'} disabled={!!busy} onChange={() => void flipEmail()} /> : <span />}
      </li>
      <li className="setup-channel">
        <MonitorSmartphone className="icon setup-channel__icon" size={20} strokeWidth={1.5} aria-hidden="true" />
        <span className="setup-channel__text">
          <strong id={deviceId}>This device {telegram ? null : <Recommended />}</strong>
          <span>This phone or computer shows a notification when you're assigned work, something is due soon or overdue, or an approval needs you. It stays quiet from 10 PM to 7 AM.</span>
          <span className="setup-channel__state" id={deviceId + '-state'} data-state={c.device}>{deviceText[c.device]}</span>
        </span>
        {switchable(c.device) ? <Switch checked={c.device === 'on'} label="Notifications on this device" describedBy={deviceId + '-state'} disabled={!!busy} onChange={() => void flipDevice()} /> : <span />}
        {c.device === 'ios-install' ? <div className="setup-channel__more">
          <p className="muted">Add the workspace to your Home Screen (a later step shows how), open it from there, and turn this on in Settings, under Email and this phone. Telegram and email work without it.</p>
        </div> : c.device === 'blocked' ? <div className="setup-channel__more">
          <ol className="setup-howto">
            <li>Open this site's settings: tap the icon left of the web address, or find Site settings in your browser menu.</li>
            <li>Set Notifications to Allow.</li>
            <li>Come back here and check again.</li>
          </ol>
          <Button variant="secondary" size="sm" onClick={refresh}>Check again</Button>
        </div> : null}
      </li>
      <li className="setup-channel">
        <Bell className="icon setup-channel__icon" size={20} strokeWidth={1.5} aria-hidden="true" />
        <span className="setup-channel__text">
          <strong>In the app</strong>
          <span>This is always on, and every update also shows under the bell at the top.</span>
        </span>
        <span className="setup-channel__always">Always on</span>
      </li>
    </ul>

    <details className="setup-more">
      <summary>Alert timing: {modeOptions.find(o => o.value === c.mode)?.label ?? 'Checking…'}</summary>
      <fieldset className="setup-choices" disabled={!c.mode || !!busy}>
        <legend className="visually-hidden">Alert timing</legend>
        {modeOptions.map(option => <label key={option.value} className="setup-choice">
          <input type="radio" name="setup-mode" value={option.value} checked={c.mode === option.value} onChange={() => void pickMode(option.value)} />
          <span className="setup-choice__text"><strong>{option.label}</strong><span>{option.hint}</span></span>
          <Check className="icon setup-choice__tick" size={18} strokeWidth={2} aria-hidden="true" />
        </label>)}
      </fieldset>
    </details>

    <p className="setup-status" role="status">{busy && busy !== 'both' ? 'Saving…' : notice}</p>
    {error ? <p className="setup-alert" role="alert">{error}</p> : null}
    {!api ? <p className="muted">This is only a preview, so nothing here is saved.</p> : null}
  </>
}

/* 4. Look */
const looks: { value: ThemeChoice; label: string; icon: typeof Sun }[] = [
  { value: 'dark', label: 'Dark', icon: Moon },
  { value: 'light', label: 'Light', icon: Sun },
  { value: 'system', label: 'Match my device', icon: MonitorSmartphone },
]

export function LookStep({ headingId }: StepProps) {
  const { choice } = useTheme()
  return <>
    <StepHeading id={headingId} lead="It changes right away, and you can switch it later in Settings too.">How should it look?</StepHeading>
    <fieldset className="setup-looks">
      <legend className="visually-hidden">Theme</legend>
      {looks.map(look => <label key={look.value} className="setup-look">
        <input type="radio" name="setup-theme" value={look.value} checked={choice === look.value} onChange={() => setThemeChoice(look.value)} />
        <span className={`setup-look__swatch setup-look__swatch--${look.value}`} aria-hidden="true"><span /><span /><span /></span>
        <span className="setup-look__label"><look.icon className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />{look.label}</span>
      </label>)}
    </fieldset>
  </>
}

/* 5. Install */
export function InstallStep({ headingId }: StepProps) {
  const { available, install } = useInstallPrompt()
  const platform = installPlatform(available)
  const phone = isPhone()
  const [status, setStatus] = useState('')
  const link = window.location.origin + appPath('/')

  async function start() {
    const outcome = await install()
    if (outcome === 'accepted') rememberInstallAccepted()
    setStatus(outcome === 'accepted' ? 'It is installing now, so look for the TEDx icon on your home screen.'
      : outcome === 'dismissed' ? 'No problem, you can install it later from Settings.'
        : 'Installation couldn\'t start. Look for Install or Add to Home Screen in your browser menu.')
  }

  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus('The link is copied. Now paste it in Safari or Chrome.') }
    catch { setStatus('Couldn\'t copy. Press and hold the link to copy it.') }
  }

  if (platform === 'in-app') return <>
    <StepHeading id={headingId} lead="Apps like Messenger and Instagram open links in their own browser, which can't install apps or keep you signed in for long.">Open this in Safari or Chrome first</StepHeading>
    <p className="setup-link" aria-label="Workspace link">{link}</p>
    <button type="button" className="button button--secondary setup-copy" onClick={() => void copy()}><Copy className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Copy link</button>
    <p className="setup-status" role="status">{status}</p>
  </>

  if (!phone) return <>
    <StepHeading id={headingId} lead="This is optional on a computer. Once installed, the app opens in its own window and stays one click away.">Install the app</StepHeading>
    {platform === 'prompt' ? <button type="button" className="button button--secondary" onClick={() => void start()}><MonitorSmartphone className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />Install app</button>
      : <p className="muted">If your browser shows an install icon in the address bar, you can use that. Otherwise, it's fine to skip this.</p>}
    <p className="muted">On your phone, open the workspace once and we'll show you how to add it to your home screen.</p>
    <p className="setup-status" role="status">{status}</p>
  </>

  return <>
    <StepHeading id={headingId} lead={platform === 'ios' ? 'On iPhone, reminders only work from the Home Screen app, so add it first and then open it from there.' : 'It opens like any app, loads faster and can send you reminders.'}>Put it on your home screen</StepHeading>
    {platform === 'prompt' ? <button type="button" className="button button--secondary setup-install" onClick={() => void start()}><BellRing className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />Install the app</button>
      : <InstallSteps platform={platform} />}
    <p className="setup-status" role="status">{status}</p>
  </>
}

/* 6. Done: the real state of each thing, with a way back to whatever is still off. */
type Line = { id: string; label: string; state: string; ok: boolean; na?: boolean; fix?: { label: string; step: string } }

export function DoneStep({ headingId, guest, api, termId, goTo }: StepProps & { guest: boolean; api?: NotificationsApi; termId?: string; goTo: (step: string) => void }) {
  const { channels: c } = useAlertChannels(guest ? undefined : api, guest ? undefined : termId)
  const { choice } = useTheme()
  const installed = isStandalone()
  const phone = isPhone()
  const lines: Line[] = []
  if (!guest) {
    const emailOk = c.email === 'on' || c.email === 'unavailable'
    lines.push({ id: 'email', label: 'Email reminders', ok: emailOk, na: c.email === 'unavailable', state: c.email === 'loading' ? 'Checking…' : c.email === 'on' ? 'On' : c.email === 'off' ? 'Off' : 'Not available yet',
      fix: c.email === 'off' ? { label: 'Turn on', step: 'notifications' } : undefined })
    const deviceOk = c.device === 'on' || c.device === 'unsupported' || c.device === 'unconfigured' || c.device === 'dev'
    lines.push({ id: 'device', label: 'Reminders on this device', ok: deviceOk, na: deviceOk && c.device !== 'on',
      state: c.device === 'loading' ? 'Checking…' : c.device === 'on' ? 'On' : c.device === 'ios-install' ? 'Needs the Home Screen app' : c.device === 'blocked' ? 'Blocked by your browser' : c.device === 'off' ? 'Off' : 'Not available here',
      fix: c.device === 'off' || c.device === 'blocked' ? { label: 'Turn on', step: 'notifications' } : c.device === 'ios-install' && !installed ? { label: 'Install', step: 'install' } : undefined })
  }
  lines.push({ id: 'install', label: 'App on your home screen', ok: installed || !phone, na: !installed && !phone, state: installed ? 'Installed' : phone ? 'Not yet' : 'Optional on a computer',
    fix: !installed && phone ? { label: 'Install', step: 'install' } : undefined })
  lines.push({ id: 'look', label: 'Look', ok: true, state: choice === 'dark' ? 'Dark' : choice === 'light' ? 'Light' : 'Matches your device', fix: undefined })
  const checking = !guest && (c.email === 'loading' || c.device === 'loading')
  const allSet = !checking && lines.every(line => line.ok)
  return <>
    {allSet ? <div className="setup-done-mark" aria-hidden="true"><Check size={28} strokeWidth={2.25} /></div> : null}
    <StepHeading id={headingId} lead={allSet ? 'Everything is on. You can change any of it in Settings.' : 'A few things are still off. You can turn them on now or later in Settings.'}>
      {checking ? 'Checking your setup' : allSet ? 'You\'re all set' : 'Almost there'}
    </StepHeading>
    <ul className="setup-summary" aria-live="polite">
      {lines.map(line => <li key={line.id} data-ok={(line.ok && !line.na) || undefined} data-na={line.na || undefined}>
        <span className="setup-summary__mark" aria-hidden="true">{line.na ? <Minus size={14} strokeWidth={2.5} /> : line.ok ? <Check size={16} strokeWidth={2.5} /> : null}</span>
        <span className="setup-summary__txt"><strong>{line.label}</strong><span>{line.state}</span></span>
        {line.fix ? <Button size="sm" variant="secondary" onClick={() => goTo(line.fix!.step)} aria-label={`${line.fix.label}: ${line.label}`}>{line.fix.label}</Button> : null}
      </li>)}
    </ul>
    <p className="muted">{guest ? 'If you want to change anything, you can find setup again in Settings.' : 'You can replay the tour or run setup again any time from Settings.'}</p>
  </>
}
