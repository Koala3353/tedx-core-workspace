import { useEffect, useState } from 'react'
import { useRouteLoaderData } from 'react-router'
import { BellRing, X } from 'lucide-react'
import { Button, toast } from '../../components/stage'
import { useShellServices } from '../../app/shellServices'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { useAlertChannels } from '../notifications/channels'
import { TelegramConnect } from '../integrations/telegram/TelegramConnect'
import { useTelegramStatus } from './useTelegramStatus'
import { safeStorage } from '../../lib/clientState'
import './reach.css'

const DAY = 86_400_000
const dismissedKey = (membership: string) => 'tedx.reach.dismissed:' + membership
const seenKey = (membership: string) => 'tedx.reach.seen:' + membership

/** When the card was last closed: the later of this device and the server (so closing it on the phone also hides it on the laptop). */
function dismissedAt(membership: string, server: string | null | undefined): number {
  const local = Number(safeStorage.get(dismissedKey(membership)) ?? 0) || 0
  const remote = server ? Date.parse(server) || 0 : 0
  return Math.max(local, remote)
}

/**
 * The reminder card (UX proposal 2026-12). Shown on Today and on a task page only while this person
 * hears about deadlines in the app alone: Telegram not connected, and email and this device both off.
 * Telegram is the main button; email is the fallback. Closing it hides it until something is due
 * by the day after tomorrow (`urgent`), and never comes back within three days.
 */
export function ReachCard({ where, urgent = false }: { where: 'today' | 'task'; urgent?: boolean }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const { gateway, clientState } = useShellServices()
  const guest = !!context && isGuest(context)
  const term = context && !guest ? context.termId : undefined
  const membership = context && 'termMembershipId' in context ? context.termMembershipId : ''
  const notifications = term ? gateway?.notifications : undefined
  const alerts = useAlertChannels(notifications, term)
  const telegramApi = notifications?.telegram
  const telegram = useTelegramStatus(telegramApi, term)
  const [serverDismissed, setServerDismissed] = useState<string | null | undefined>(undefined)
  const [closed, setClosed] = useState(false)
  // Once shown, the card stays for this visit even after Telegram or email is turned on, so the person sees it worked.
  const [stuck, setStuck] = useState(false)

  useEffect(() => {
    if (!clientState) { setServerDismissed(null); return }
    let live = true
    void clientState.read().then(value => { if (live) setServerDismissed(value?.reachDismissedAt ?? null) }, () => { if (live) setServerDismissed(null) })
    return () => { live = false }
  }, [clientState])

  const c = alerts.channels
  const loading = telegram === undefined || serverDismissed === undefined || c.email === 'loading' || c.device === 'loading' || !c.mode
  const telegramLinked = telegram?.state === 'linked'
  const telegramReady = !!telegramApi && !!telegram && (telegram.bot || telegram.state !== 'unlinked')
  // Mode "Off" is a choice the person made; respect it.
  const appOnly = !loading && c.mode !== 'mute' && !telegramLinked && c.email !== 'on' && c.device !== 'on'
  const last = membership ? dismissedAt(membership, serverDismissed) : 0
  const snoozed = last > 0 && (Date.now() - last < 3 * DAY || !urgent)
  const eligible = !!term && !!membership && appOnly && !snoozed && (telegramReady || c.email === 'off')
  const show = !closed && (eligible || stuck)
  useEffect(() => { if (eligible) setStuck(true) }, [eligible])

  useEffect(() => {
    if (!show || !membership || safeStorage.get(seenKey(membership))) return
    safeStorage.set(seenKey(membership), '1')
    void clientState?.recordReach?.('seen')
  }, [show, membership, clientState])

  if (!show || !term) return null

  function dismiss() {
    safeStorage.set(dismissedKey(membership), String(Date.now()))
    void clientState?.recordReach?.('dismissed')
    setClosed(true)
  }

  async function emailMe() {
    const ok = await alerts.toggleEmail(true)
    if (ok) { toast('Email reminders are on. You can change this in Settings.') }
    else toast('Couldn\'t turn on email reminders. Try again from Settings.', { tone: 'error' })
  }

  const heading = where === 'task' ? 'Get this deadline in Telegram' : 'Get your deadlines in Telegram'
  const emailOnly = !telegramReady
  return <section className="reach-card" aria-label="Reminders">
    <BellRing className="reach-card__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
    <div className="reach-card__body">
      <h2 className="reach-card__title">{telegramLinked ? 'Telegram is connected' : emailOnly ? 'Get your deadlines by email' : heading}</h2>
      <p className="reach-card__why">{telegramLinked ? 'You\'ll get a message the day before something is due, and when someone needs your OK.' : emailOnly
        ? 'Right now, deadlines only reach you while the app is open, so turn on email for a reminder before anything is due.'
        : 'Right now, deadlines only reach you while the app is open. Connect Telegram to get a message the day before something is due, and when someone needs your OK.'}</p>
      <div className="reach-card__actions">
        {!emailOnly && telegramApi ? <TelegramConnect api={telegramApi} term={term} compact /> : null}
        {c.email === 'off' ? <Button variant={emailOnly ? 'primary' : 'quiet'} size="sm" pendingLabel="Turning on…" onClick={() => emailMe()}>
          {emailOnly ? 'Email me reminders' : 'Email me instead'}</Button> : null}
      </div>
    </div>
    <button type="button" className="icon-button reach-card__close" aria-label="Not now" title="Not now" onClick={dismiss}>
      <X size={18} strokeWidth={1.75} aria-hidden="true" />
    </button>
  </section>
}
