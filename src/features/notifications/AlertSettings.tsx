import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { MultiChoice } from '../../components/list'
import { Switch, RadioGroup, Button, toast, announce } from '../../components/stage'
import type { AlertChannel, AlertPlan, AlertPlanApi, AlertTiming, AlertTopic, NotificationKindGroup, NotificationKindSetting, NotificationKindsApi, NotificationsApi, TestEmailResult } from './api'
import { AlertPresetPicker } from './AlertPresetPicker'
import { timingOptions, topicGroups, type TopicRow } from './alertPlan'
import { alertsChangedEvent, announceAlertsChanged } from './push'
import { useTelegramStatus } from '../reach/useTelegramStatus'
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
 * Settings > Alerts, from the plainest choice to the finest: one preset, where alerts go, when they
 * arrive, then a dropdown per topic with each connected channel. Every change saves right away and says so.
 * Until migration 20261227100000 is live (api.plan answers null) the timing and the older kind switches
 * stand in for the last two. Guests only get the timing.
 */
export function AlertSettings({ alerts, api, term, canManage, guest = false, onInstall }: {
  alerts: AlertChannels; api: NotificationsApi; term: string; canManage: boolean; guest?: boolean; onInstall?: () => void
}) {
  const { channels: c, toggleEmail, toggleDevice, changeMode } = alerts
  const [busy, setBusy] = useState<'' | 'email' | 'device' | 'mode' | 'test'>('')
  const [error, setError] = useState('')
  const [telegramOpen, setTelegramOpen] = useState(false)
  const { plan, loading, failed, retry, save } = useAlertPlan(guest ? undefined : api, term)
  const telegram = useTelegramStatus(guest ? undefined : api.telegram, term)
  const emailId = useId(), deviceId = useId(), telegramId = useId()
  const mode = plan ? ({ now: 'immediate', morning: 'digest', week: 'digest', off: 'mute' } as const)[plan.timing] : c.mode

  async function flipEmail(enable: boolean) {
    if (busy) return
    setBusy('email'); setError('')
    const ok = await toggleEmail(enable)
    setBusy('')
    if (ok) toast(enable ? 'Emails are on.' : 'Emails are off.', { tone: enable ? 'success' : 'info' })
    else setError('Your email setting couldn\'t be saved. Please try again.')
  }
  async function flipDevice(enable: boolean) {
    if (busy) return
    setBusy('device'); setError('')
    const summary = mode === 'digest'
    // Asks the browser for permission inside this click.
    const result = await toggleDevice(enable)
    setBusy('')
    if (!enable) { if (result === 'unavailable') setError('Notifications couldn\'t be turned off. Please try again.'); else toast('Notifications are off on this device.', { tone: 'info' }) }
    else if (result === 'on') toast(summary ? 'Notifications are on, and alerts now arrive right away.' : 'Notifications are on for this device.')
    else setError(deviceProblem(result))
  }
  async function pickMode(next: AlertMode) {
    if (busy || c.mode === next) return
    setBusy('mode'); setError('')
    const ok = await changeMode(next)
    setBusy('')
    if (ok) announce('Alert timing saved: ' + (modeOptions.find(o => o.value === next)?.label ?? ''))
    else setError('That timing couldn\'t be saved. Please try again.')
  }
  async function pickTiming(next: AlertTiming) {
    if (busy || plan?.timing === next) return
    setBusy('mode'); setError('')
    const ok = await save(a => a.setTiming(term, next))
    setBusy('')
    if (ok) toast(`Saved: ${timingOptions.find(o => o.value === next)!.label}.`)
    else setError('That timing couldn\'t be saved. Please try again.')
  }
  async function sendTest() {
    if (busy || !api.plan) return
    setBusy('test'); setError('')
    const result = await api.plan.testEmail(term).catch(() => 'failed' as const)
    setBusy('')
    if (result === 'queued') toast('Your test email is on its way. It can take about 15 minutes, and emails only go out from 8 AM to 8 PM.')
    else setError(testProblem[result])
  }

  const emailDetail = c.email === 'loading' ? 'Checking…' : c.email === 'on' ? (c.emailNote || 'On, to the address you sign in with. They go out from 8 AM to 8 PM.')
    : c.email === 'off' ? 'Off' : (c.emailNote || 'Email isn\'t available right now.')
  const deviceDetail = c.device === 'loading' ? 'Checking this device…' : c.device === 'on' ? mode === 'digest' ? 'On, but paused while you get a summary.' : 'On, and quiet from 10 PM to 7 AM.'
    : c.device === 'off' ? 'Off' : deviceReason[c.device] ?? 'This isn\'t available here.'
  const linked = telegram?.state === 'linked'
  const connected: AlertChannel[] = [...(c.email === 'on' ? ['email' as const] : []), ...(linked ? ['telegram' as const] : []), ...(c.device === 'on' ? ['device' as const] : [])]

  return <div className="alert-settings">
    {!guest ? <AlertPresetPicker api={api} termId={term} /> : null}

    {!guest ? <section className="alert-settings__section" aria-label="Where alerts reach you">
      <h3>Where they reach you</h3>
      <div className="alert-settings__group">
        <ChannelRow id={emailId} title="Email" detail={emailDetail}
          control={c.email === 'on' || c.email === 'off' ? <Switch checked={c.email === 'on'} label="Email" describedBy={emailId}
            disabled={!!busy} onChange={next => void flipEmail(next)} /> : undefined} />
        {api.telegram && telegram?.bot ? <>
          <ChannelRow id={telegramId} title="Telegram" detail={linked ? telegram.name ? `Connected as ${telegram.name}` : 'Connected' : 'Not connected yet'}
            control={<Button size="sm" variant="secondary" aria-expanded={telegramOpen} onClick={() => setTelegramOpen(o => !o)}>{telegramOpen ? 'Close' : linked ? 'Manage' : 'Connect'}</Button>} />
          {telegramOpen ? <div className="alert-settings__telegram"><TelegramConnect api={api.telegram} term={term} /></div> : null}
        </> : null}
        <ChannelRow id={deviceId} title={deviceName} detail={deviceDetail}
          control={c.device === 'on' || c.device === 'off' ? <Switch checked={c.device === 'on'} label={'Notifications on ' + deviceName.toLowerCase()} describedBy={deviceId}
            disabled={!!busy} onChange={next => void flipDevice(next)} />
            : c.device === 'ios-install' && onInstall ? <Button size="sm" variant="secondary" onClick={onInstall}>How to install</Button> : undefined} />
      </div>
      {plan && c.email === 'on' && !c.emailNote ? <Button size="sm" variant="secondary" pending={busy === 'test'} pendingLabel="Sending…" onClick={() => void sendTest()}>Send me a test email</Button> : null}
      <p className="alert-settings__status" aria-live="polite">{busy === 'email' || busy === 'device' ? 'Saving…' : ''}</p>
    </section> : null}
    {error ? <p className="settings-error" role="alert">{error}</p> : null}

    {plan ? <RadioGroup label="When they arrive" value={plan.timing} onChange={next => void pickTiming(next)}
      options={timingOptions.map(o => ({ ...o, disabled: !!busy }))} />
      : guest || (!loading && !failed) ? <RadioGroup label="When they arrive" value={c.mode} onChange={next => void pickMode(next)}
        options={modeOptions.map(o => ({ ...o, disabled: !c.mode || !!busy }))} /> : null}

    {plan ? <TopicChoices plan={plan} connected={connected} save={change => save(a => a.setTopics(term, change.topics, change.channel, change.enabled))} />
      : failed ? <div className="alert-settings__section"><p className="alert-note" role="status">Your alert settings couldn't be loaded.</p><Button size="sm" variant="secondary" onClick={retry}>Try again</Button></div>
      : !guest && !loading && api.kinds ? <KindSwitches api={api.kinds} term={term} muted={c.mode === 'mute'} /> : null}

    {!guest && api.push && (c.device === 'on' || canManage) ? <section className="alert-settings__section" aria-label="Your devices">
      <DevicePush api={api.push} term={term} canManage={canManage} mode={mode ?? undefined} listOnly />
    </section> : null}
  </div>
}

const deviceName = window.matchMedia('(pointer: coarse)').matches ? 'This phone' : 'This device'
const testProblem: Record<Exclude<TestEmailResult, 'queued'>, string> = {
  limited: 'You asked for a test email a moment ago. Please wait ten minutes before the next one, and you can send three a day.',
  off: 'Emails can\'t go out right now, because sending is paused or your address isn\'t confirmed. An admin can check this.',
  unavailable: 'Test emails aren\'t available yet.',
  failed: 'The test email couldn\'t be sent. Please check your connection and try again.',
}

/** The person's whole plan. null once read means the database does not have it yet. */
function useAlertPlan(api: NotificationsApi | undefined, term: string) {
  const plans = api?.plan
  const [plan, setPlan] = useState<AlertPlan | null | undefined>(plans ? undefined : null)
  const [failed, setFailed] = useState(false)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!plans) return
    let live = true
    plans.read(term).then(next => { if (live) { setPlan(next); setFailed(false) } }, () => { if (live) setFailed(true) })
    return () => { live = false }
  }, [plans, term, revision])
  const retry = useCallback(() => setRevision(n => n + 1), [])
  useEffect(() => { window.addEventListener(alertsChangedEvent, retry); return () => window.removeEventListener(alertsChangedEvent, retry) }, [retry])
  async function save(change: (api: AlertPlanApi) => Promise<AlertPlan | null>): Promise<boolean> {
    if (!plans) return false
    try {
      const next = await change(plans)
      if (!next) return false
      setPlan(next); announceAlertsChanged()
      return true
    } catch { return false }
  }
  return { plan, loading: plan === undefined && !failed, failed: failed && !plan, retry, save }
}

const channelName: Record<AlertChannel, string> = { email: 'Email', telegram: 'Telegram', device: deviceName === 'This phone' ? 'Phone' : 'Device' }

function channelSummary(row: TopicRow, choices: AlertChannel[], on: AlertChannel[]): string {
  // Summaries are only ever sent, so there is nothing under the bell to fall back to.
  if (!on.length) return row.topics.some(t => t === 'daily' || t === 'weekly') ? 'Off' : 'Bell only'
  if (on.length > 2 && on.length === choices.length) return 'Everywhere'
  return on.map((channel, i) => i ? channelName[channel].replace(/^(Phone|Device)$/, name => name.toLowerCase()) : channelName[channel]).join(', ')
}

/** One dropdown per topic, listing the connected channels. With only one channel a plain switch is quicker. Off still shows under the bell. */
function TopicChoices({ plan, connected, save }: {
  plan: AlertPlan; connected: AlertChannel[]
  save: (change: { topics: AlertTopic[]; channel: AlertChannel; enabled: boolean }) => Promise<boolean>
}) {
  // Ticks show at once and are saved one after another, so several quick taps never block each other.
  const [pending, setPending] = useState<Record<string, boolean>>({})
  const queue = useRef<Promise<unknown>>(Promise.resolve())
  const outcome = useRef<Record<string, 'saved' | 'failed'>>({})
  const [error, setError] = useState('')
  const id = useId()
  // In summary mode the phone gets nothing, and the summary carries every topic that is on.
  const columns = plan.timing === 'now' ? connected : connected.filter(channel => channel !== 'device')
  // The Monday summary in Telegram is about committees, so only the people who lead one get it there.
  const known = new Map(plan.topics.map(t => [t.topic, t.topic === 'weekly' && !plan.leads ? { ...t, telegram: null } : t]))
  const isOn = (row: TopicRow, channel: AlertChannel) => pending[row.title + channel] ?? row.topics.some(t => known.get(t)?.[channel] === true)
  const offered = (row: TopicRow) => columns.filter(channel => row.topics.some(t => known.get(t)?.[channel] != null))
  function flip(row: TopicRow, channel: AlertChannel, enabled: boolean) {
    const key = row.title + channel
    setPending(p => ({ ...p, [key]: enabled })); setError('')
    queue.current = queue.current.then(async () => {
      const ok = await save({ topics: row.topics.filter(t => known.has(t)), channel, enabled })
      // A later tap on the same box keeps its own value until that one is saved.
      setPending(p => { if (p[key] !== enabled) return p; const next = { ...p }; delete next[key]; return next })
      if (ok) outcome.current[row.title] ??= 'saved'
      else { outcome.current[row.title] = 'failed'; setError(`Your choice for ${row.title.toLowerCase()} couldn't be saved. Please try again.`) }
    })
  }
  /** One message when the dropdown closes, instead of one per tick. */
  function confirmSaved(row: TopicRow) {
    void queue.current.then(() => {
      if (outcome.current[row.title] === 'saved') toast(`${row.title}: saved.`)
      delete outcome.current[row.title]
    })
  }
  const note = plan.timing === 'off' ? 'Everything is paused, so these choices only matter once you choose another timing above.'
    : !columns.length ? connected.length ? 'Summaries come by email or Telegram, and neither is connected yet. Turn one on above to choose what it includes.' : 'Turn on email, Telegram or notifications above, and you can choose here what each one sends you.'
    : plan.timing === 'week' && !plan.leads && !connected.includes('email') ? 'Your weekly summary comes by email, and email is off. Turn it on above to get it.'
    : plan.timing === 'now' ? 'Everything still shows under the bell.' : 'These decide what your summary includes. Everything still shows under the bell.'
  return <section className="alert-settings__section" aria-labelledby={id}>
    <h3 id={id}>Choose what you get</h3>
    <p className="alert-note">{note}</p>
    {error ? <p className="settings-error" role="alert">{error}</p> : null}
    {columns.length ? topicGroups.map(group => {
      const rows = group.rows.filter(row => row.topics.some(t => known.has(t)) && offered(row).length)
      return rows.length ? <div key={group.title} className="alert-topics" role="group" aria-label={group.title}>
        <h4>{group.title}</h4>
        {rows.map(row => {
          const hint = id + row.topics[0], choices = offered(row), only = columns.length === 1 ? choices[0] : null
          return <div key={row.title} className="alert-topics__row">
            <div className="alert-row__txt"><b>{row.title}</b><span id={hint}>{row.hint}</span></div>
            {only ? <Switch checked={isOn(row, only)} label={`${row.title}, ${channelName[only]}`} describedBy={hint} onChange={next => { flip(row, only, next); confirmSaved(row) }} />
              : <MultiChoice label={row.title} describedBy={hint} summary={channelSummary(row, choices, choices.filter(ch => isOn(row, ch)))}
                options={choices.map(ch => ({ value: ch, label: channelName[ch], checked: isOn(row, ch) }))}
                onChange={(ch, next) => flip(row, ch as AlertChannel, next)} onClose={() => confirmSaved(row)} />}
          </div>
        })}
      </div> : null
    }) : null}
  </section>
}

const kindCopy: Record<NotificationKindGroup, { title: string; detail: string }> = {
  requests: { title: 'Requests', detail: 'Your requests, and requests sent to your committee, including borrowing equipment.' },
  reviews: { title: 'Waiting for your OK', detail: 'Work someone finished that you check.' },
  handoffs: { title: 'Handovers', detail: 'Handovers sent to you, and answers to yours.' },
  announcements: { title: 'Announcements', detail: 'New announcements for the core team or your committee.' },
  feature_requests: { title: 'Your reports and ideas', detail: 'Replies and status changes from the developer.' },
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
