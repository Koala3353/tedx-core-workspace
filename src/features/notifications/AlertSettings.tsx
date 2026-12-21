import { useEffect, useId, useState, type ReactNode } from 'react'
import { Switch, RadioGroup, Button, toast, announce } from '../../components/stage'
import type { NotificationKindGroup, NotificationKindSetting, NotificationKindsApi, NotificationsApi } from './api'
import { modeOptions, type AlertMode, type Channels, type RecommendedResult, useAlertChannels } from './channels'
import { DevicePush } from './DevicePush'
import { TelegramConnect } from '../integrations/telegram/TelegramConnect'
import './device-push.css'

export type AlertChannels = ReturnType<typeof useAlertChannels>

/** Short summary for the Settings row: what is on right now. */
export function alertSummary(c: Channels): string {
  if (c.mode === 'mute') return 'Off'
  const on = [c.email === 'on' ? 'email' : '', c.device === 'on' ? 'this device' : ''].filter(Boolean)
  if (c.email === 'loading' || c.device === 'loading' || !c.mode) return 'Checking…'
  if (!on.length) return 'Only in the app'
  return on.length === 2 ? 'Email and this device' : on[0] === 'email' ? 'Email only' : 'This device only'
}

const deviceReason: Partial<Record<Channels['device'], string>> = {
  blocked: 'Your browser blocked this. Allow notifications for this site in your browser or phone settings, then come back.',
  unsupported: 'This browser can\'t show notifications. Chrome, Edge, Firefox and Safari can.',
  'ios-install': 'On iPhone and iPad, this works only from the Home Screen app. Install it first, then turn this on there.',
  dev: 'This works on the published workspace, not in local development.',
  unconfigured: 'This isn\'t available yet because an admin is still setting it up.',
}

const deviceProblem = (result: RecommendedResult['device']) => result === 'blocked' ? 'Your browser blocked notifications for this site. Allow them in your browser or phone settings, then try again.'
  : result === 'dismissed' ? 'Notifications stay off until you choose Allow when your browser asks.'
    : result === 'unavailable' ? 'Couldn\'t turn on notifications here. Try again.' : ''

function ChannelRow({ title, detail, control, id }: { title: string; detail: ReactNode; control?: ReactNode; id: string }) {
  return <div className="alert-row">
    <div className="alert-row__txt"><b id={id + '-t'}>{title}</b><span id={id}>{detail}</span></div>
    {control}
  </div>
}

/**
 * Settings > Alerts and reminders. Email reminders and this device as real switches, alert timing
 * as radios, Telegram, then this person's devices and a test. Guests only get the timing.
 * Every change saves right away and says so.
 */
export function AlertSettings({ alerts, api, term, canManage, guest = false, onInstall }: {
  alerts: AlertChannels; api: NotificationsApi; term: string; canManage: boolean; guest?: boolean; onInstall?: () => void
}) {
  const { channels: c, toggleEmail, toggleDevice, changeMode } = alerts
  const [busy, setBusy] = useState<'' | 'email' | 'device' | 'mode'>('')
  const [error, setError] = useState('')
  const emailId = useId(), deviceId = useId()

  async function flipEmail(enable: boolean) {
    if (busy) return
    setBusy('email'); setError('')
    const ok = await toggleEmail(enable)
    setBusy('')
    if (ok) toast(enable ? 'Email reminders are on.' : 'Email reminders are off.')
    else setError('Couldn\'t change email reminders. Try again.')
  }
  async function flipDevice(enable: boolean) {
    if (busy) return
    setBusy('device'); setError('')
    // Asks the browser for permission inside this click.
    const result = await toggleDevice(enable)
    setBusy('')
    if (!enable) { if (result === 'unavailable') setError('Couldn\'t turn notifications off. Try again.'); else toast('Notifications are off on this device.', { tone: 'info' }) }
    else if (result === 'on') toast('Notifications are on for this device.')
    else setError(deviceProblem(result))
  }
  async function pickMode(mode: AlertMode) {
    if (busy || c.mode === mode) return
    setBusy('mode'); setError('')
    const ok = await changeMode(mode)
    setBusy('')
    if (ok) announce('Alert timing saved: ' + (modeOptions.find(o => o.value === mode)?.label ?? ''))
    else setError('Couldn\'t save alert timing. Try again.')
  }

  const emailDetail = c.email === 'loading' ? 'Checking…' : c.email === 'on' ? (c.emailNote || 'On. Due dates, approvals and announcements go to your sign-in email.')
    : c.email === 'off' ? 'Off. Turn it on to get due dates and approvals by email.' : (c.emailNote || 'Not available right now.')
  const deviceDetail = c.device === 'loading' ? 'Checking this device…' : c.device === 'on' ? 'On, but quiet from 10 PM to 7 AM.'
    : c.device === 'off' ? 'Off on this device.' : deviceReason[c.device] ?? 'Not available here.'

  return <div className="alert-settings">
    {!guest ? <div className="alert-settings__group" aria-label="Where alerts go" role="group">
      <ChannelRow id={emailId} title="Email reminders" detail={emailDetail}
        control={c.email === 'on' || c.email === 'off' ? <Switch checked={c.email === 'on'} label="Email reminders" describedBy={emailId}
          disabled={!!busy} onChange={next => void flipEmail(next)} /> : undefined} />
      <ChannelRow id={deviceId} title="This device" detail={deviceDetail}
        control={c.device === 'on' || c.device === 'off' ? <Switch checked={c.device === 'on'} label="Notifications on this device" describedBy={deviceId}
          disabled={!!busy} onChange={next => void flipDevice(next)} />
          : c.device === 'ios-install' && onInstall ? <Button size="sm" variant="secondary" onClick={onInstall}>How to install</Button> : undefined} />
      <p className="alert-settings__status" aria-live="polite">{busy === 'email' || busy === 'device' ? 'Saving…' : ''}</p>
    </div> : null}

    <RadioGroup label="When alerts arrive" value={c.mode} onChange={mode => void pickMode(mode)}
      options={modeOptions.map(o => ({ ...o, disabled: !c.mode || !!busy }))} />
    {c.mode === 'mute' && !guest ? <p className="alert-settings__note">Email and device alerts are paused. Updates still show under the bell.</p> : null}
    {error ? <p className="settings-error" role="alert">{error}</p> : null}

    {!guest && api.kinds ? <KindSwitches api={api.kinds} term={term} muted={c.mode === 'mute'} /> : null}

    {!guest && api.telegram ? <section className="alert-settings__section" aria-label="Telegram">
      <h3>Telegram</h3>
      <TelegramConnect api={api.telegram} term={term} hideWhenUnavailable />
    </section> : null}

    {!guest && api.push && (c.device === 'on' || canManage) ? <section className="alert-settings__section" aria-label="Your devices">
      <DevicePush api={api.push} term={term} canManage={canManage} mode={c.mode ?? undefined} listOnly />
    </section> : null}
  </div>
}

const kindCopy: Record<NotificationKindGroup, { title: string; detail: string }> = {
  requests: { title: 'Requests', detail: 'Your requests, and requests sent to your committee, including borrowing equipment.' },
  reviews: { title: 'Waiting for your OK', detail: 'Work someone finished that you check.' },
  handoffs: { title: 'Handovers', detail: 'Handovers sent to you, and answers to yours.' },
  announcements: { title: 'Announcements', detail: 'New announcements for the core team or your committee.' },
  feature_requests: { title: 'Your feature requests', detail: 'Replies and status changes from the developer.' },
  developer: { title: 'Developer inbox', detail: 'New tickets, replies and app errors. Only you see this.' },
}

/**
 * Which kinds of update send an alert (email, Telegram, this device). Off still shows the update under
 * the bell. Each switch saves right away. Tasks and deliverables follow the settings above.
 */
function KindSwitches({ api, term, muted }: { api: NotificationKindsApi; term: string; muted: boolean }) {
  const [items, setItems] = useState<NotificationKindSetting[] | null>(null)
  const [failed, setFailed] = useState(false)
  const [busy, setBusy] = useState<NotificationKindGroup | ''>('')
  const [error, setError] = useState('')
  const baseId = useId()
  useEffect(() => {
    let live = true
    api.read(term).then(next => { if (live) setItems(next) }).catch(() => { if (live) setFailed(true) })
    return () => { live = false }
  }, [api, term])
  if (failed) return null
  async function flip(group: NotificationKindGroup, enabled: boolean) {
    if (busy) return
    setBusy(group); setError('')
    try {
      await api.set(term, group, enabled)
      setItems(list => list?.map(i => i.group === group ? { ...i, enabled } : i) ?? list)
      toast(enabled ? `${kindCopy[group].title}: alerts on.` : `${kindCopy[group].title}: alerts off, but they still show under the bell.`, { tone: enabled ? 'success' : 'info' })
    } catch { setError('Couldn\'t save that switch. Try again.') }
    finally { setBusy('') }
  }
  return <section className="alert-settings__section" aria-label="What sends an alert">
    <h3>What sends an alert</h3>
    <p className="alert-settings__note">{muted ? 'Alerts are paused above. These switches apply when you turn them back on.' : 'These cover email, Telegram and this device. Updates always show under the bell.'}</p>
    {items ? <div className="alert-settings__group" role="group" aria-label="Kinds of update">
      {items.map(item => <ChannelRow key={item.group} id={baseId + item.group} title={kindCopy[item.group].title} detail={kindCopy[item.group].detail}
        control={<Switch checked={item.enabled} label={kindCopy[item.group].title} describedBy={baseId + item.group} disabled={!!busy} onChange={next => void flip(item.group, next)} />} />)}
      <p className="alert-settings__status" aria-live="polite">{busy ? 'Saving…' : ''}</p>
    </div> : <p className="alert-settings__note" role="status">Checking…</p>}
    {error ? <p className="settings-error" role="alert">{error}</p> : null}
  </section>
}
