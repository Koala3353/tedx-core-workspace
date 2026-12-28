import { useCallback, useEffect, useState } from 'react'
import { useLocation, useNavigate, useRouteLoaderData } from 'react-router'
import { Bell, CalendarPlus, Clapperboard, Send, Eye, EyeOff, Cloud, Compass, Download, Fingerprint, HelpCircle, LogOut, MessageSquareText, Moon, RotateCcw, Shield, Sparkles, Sun, MonitorSmartphone, UserRound, Users } from 'lucide-react'
import { Avatar, Button, ChoiceCards, RowList, Row, Sheet, SheetActions, confirmSheet, toast } from '../../components/stage'
import { appPath } from '../../lib/basePath'
import { setThemeChoice, useShellServices, useTheme, type ThemeChoice } from '../../app/shellServices'
import { InstallWorkspace, isStandalone } from '../../app/InstallWorkspace'
import { canPreviewAsMember, memberPreviewPath } from '../../app/memberPreviewAccess'
import { InstallSteps } from '../install/InstallBanner'
import { isGuest, type AuthGateway, type WorkspaceContext } from '../auth/gateway'
import { AlertSettings, alertSummary } from '../notifications/AlertSettings'
import { useAlertChannels } from '../notifications/channels'
import { DriveConnection } from '../integrations/drive/DriveSource'
import { TelegramConnect } from '../integrations/telegram/TelegramConnect'
import { TeamCalendarLink, useTeamCalendar } from '../reach/TeamCalendarLink'
import { useTelegramStatus } from '../reach/useTelegramStatus'
import { replayWelcome } from '../welcome/settled'
import { replayTour } from '../tutorial/events'
import { replayHeadOnboarding } from '../onboarding/head-setup'
import { openSetup } from '../setup-wizard/gate'
import { openDeveloperMessage } from '../developer-message/request'
import { PasskeySheet } from './PasskeySheet'
import { ProfileEditor } from './ProfileEditor'
import { GuestContactEditor } from './GuestContactEditor'
import './settings.css'

type SheetId = 'profile' | 'appearance' | 'alerts' | 'install' | 'start' | 'drive' | 'telegram' | 'calendar' | 'help' | 'session' | 'passkey'

/** Old section anchors (#install, #drive-connection, …) still open the matching sheet. */
const anchors: Record<string, SheetId> = {
  profile: 'profile', 'guest-contacts': 'profile', appearance: 'appearance', alerts: 'alerts', notifications: 'alerts', install: 'install',
  tour: 'start', start: 'start', connections: 'drive', 'drive-connection': 'drive', drive: 'drive', telegram: 'telegram', calendar: 'calendar', 'team-calendar': 'calendar', help: 'help', session: 'session', passkey: 'passkey',
}

const looks: { value: ThemeChoice; label: string; hint: string }[] = [
  { value: 'dark', label: 'Dark', hint: 'The stage look, which is easy on the eyes at night.' },
  { value: 'light', label: 'Light', hint: 'Better in bright rooms and outdoors.' },
  { value: 'system', label: 'Match my device', hint: 'Follows your phone or computer.' },
]
const themeIcon = { dark: Moon, light: Sun, system: MonitorSmartphone }

/**
 * Settings (/account): a profile card and short groups of rows, like a phone's settings app.
 * Each row opens a sheet with one job. Everything here only changes things for this person.
 */
export function SettingsPage({ gateway }: { gateway: AuthGateway }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const guest = !!context && isGuest(context)
  // Heads, PMs and admins: committee.manage or admin.configure (the /admin/visibility gate).
  const canSetVisibility = !!context && !guest && ['committee.manage', 'admin.configure'].some(c => context.capabilities.includes(c))
  const termId = context?.termId
  const { hash } = useLocation()
  const navigate = useNavigate()
  const { clientState } = useShellServices()
  const { choice } = useTheme()
  const [open, setOpen] = useState<SheetId | null>(() => anchors[hash.slice(1)] ?? null)
  const [dirty, setDirty] = useState(false)
  const [role, setRole] = useState('')
  const notifications = context && gateway.notifications ? gateway.notifications : undefined
  const alerts = useAlertChannels(notifications, notifications ? termId : undefined)
  const canManage = !!context && context.capabilities.includes('admin.configure')
  const hasProfile = !!context && (guest ? !!gateway.guestContacts : !!gateway.profile)
  const canMessage = !!gateway.developerMessage || import.meta.env.DEV
  const telegramApi = !guest && termId ? notifications?.telegram : undefined
  const telegram = useTelegramStatus(telegramApi, telegramApi ? termId : undefined)
  const teamCalendar = useTeamCalendar(!guest ? termId : undefined)
  const [calendarAdded, setCalendarAdded] = useState(false)
  const appOnly = !guest && alertSummary(alerts.channels) === 'Only in the app'

  useEffect(() => { const next = anchors[hash.slice(1)]; if (next) setOpen(next) }, [hash])
  useEffect(() => {
    if (guest || !clientState) return
    let live = true
    void clientState.read().then(state => {
      if (!live || !state) return
      setRole([state.position, state.committee && state.committee !== state.position ? state.committee : null].filter(Boolean).join(', '))
      setCalendarAdded(!!state.calendarAdded)
    }).catch(() => undefined)
    return () => { live = false }
  }, [clientState, guest])

  const passkeys = guest ? undefined : gateway.passkeys
  const [canPasskey, setCanPasskey] = useState(false)
  useEffect(() => {
    let live = true
    void passkeys?.available().then(on => { if (live) setCanPasskey(on) })
    return () => { live = false }
  }, [passkeys])

  const close = useCallback(() => {
    setOpen(null)
    if (hash) void navigate({ hash: '' }, { replace: true, preventScrollReset: true })
  }, [hash, navigate])
  // Closing the profile with unsaved changes asks first, in a sheet.
  const closeProfile = useCallback(() => {
    if (!dirty) { close(); return }
    void confirmSheet({ title: 'Discard your changes?', body: 'Your profile changes aren\'t saved yet.', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', tone: 'danger' })
      .then(ok => { if (ok) { setDirty(false); close() } })
  }, [close, dirty])
  const show = (id: SheetId) => () => setOpen(id)
  const ThemeIcon = themeIcon[choice]

  return <div className="settings">
    <header className="settings__head">
      <h1>Settings</h1>
      <p>These only change things for you.</p>
    </header>

    <ul className="settings-me st-list">
      <Row icon={<Avatar name={context?.displayName ?? 'You'} size="lg" />} title={context?.displayName ?? 'You'}
        meta={guest ? 'Guest access, ends when your invite does' : role || 'Core team'}
        onClick={hasProfile ? show('profile') : undefined} label={hasProfile ? 'Edit your profile' : undefined} />
    </ul>

    <div className="settings__cols"><div className="settings__col">
    {!guest && context ? <RowList label="Connections">
      {telegramApi && telegram && (telegram.bot || telegram.state !== 'unlinked') ? <Row icon={<Send />} title="Telegram"
        value={telegram.state === 'linked' ? 'Connected' : 'Not connected'}
        meta="A message before things are due" onClick={show('telegram')} /> : null}
      {notifications && termId ? <Row icon={<Bell />} title="Alerts" value={alertSummary(alerts.channels)}
        meta={appOnly ? 'Nothing reaches you while the app is closed' : 'Reminders before things are due'}
        onClick={show('alerts')} /> : null}
      {teamCalendar ? <Row icon={<CalendarPlus />} title="Team calendar" value={calendarAdded ? 'Added' : undefined}
        meta="Meetings and deadlines in Google Calendar" onClick={show('calendar')} /> : null}
      {gateway.files?.drive ? <Row icon={<Cloud />} title="Google Drive" meta="Attach files straight from your Drive" onClick={show('drive')} /> : null}
    </RowList> : null}
    <div className="settings__last"><RowList label="Account">
      <Row icon={<LogOut />} title="Signed in" meta={context?.displayName ? `As ${context.displayName}` : undefined} onClick={show('session')} />
      {canPasskey ? <Row icon={<Fingerprint />} title="Face ID or fingerprint" meta="Sign in without waiting for a code" onClick={show('passkey')} /> : null}
    </RowList></div>
    </div><div className="settings__col">
    <RowList label="Look and the app">
      <Row icon={<ThemeIcon />} title="Appearance" value={looks.find(l => l.value === choice)?.label} onClick={show('appearance')} />
      {guest && notifications && termId ? <Row icon={<Bell />} title="Alerts and reminders" meta="When updates reach you" onClick={show('alerts')} /> : null}
      <Row icon={<Download />} title="Install the app" value={isStandalone() ? 'Installed' : 'Not installed'}
        meta={isStandalone() ? undefined : 'One tap from your home screen'} onClick={show('install')} />
    </RowList>

    <RowList label="Getting started and help">
      {context ? <Row icon={<Compass />} title="Getting started" meta={guest ? 'Run setup again' : 'The welcome, the tour and setup'} onClick={show('start')} /> : null}
      <Row icon={<Shield />} title="Privacy and your data" meta="Read the notice or ask for a copy" to="/privacy" />
      {canSetVisibility ? <Row icon={<EyeOff />} title="Visibility and security" meta="What members can see, and your devices" to="/admin/visibility" /> : null}
      {context && canPreviewAsMember(context) ? <Row icon={<Eye />} title="Preview the member view" meta="See Today and the tabs the way a regular member does" to={memberPreviewPath} /> : null}
      {canMessage || !guest ? <Row icon={<HelpCircle />} title="Help" meta="Something broken or confusing?" onClick={show('help')} /> : null}
    </RowList>

    </div></div>

    {/* Profile */}
    {context && hasProfile && termId ? <Sheet open={open === 'profile'} onClose={closeProfile} title={guest ? 'Your contacts' : 'Profile'}
      description={guest ? 'Your own details and the contacts the organizer shared with you.' : 'This is optional. Core members use what you add here to reach you.'}>
      {guest && gateway.guestContacts && isGuest(context) ? <GuestContactEditor key={context.guestAccessId} api={gateway.guestContacts} termId={termId} onDirtyChange={setDirty} />
        : gateway.profile && !isGuest(context) ? <ProfileEditor key={context.memberId + termId} api={gateway.profile} termId={termId} onDirtyChange={setDirty}
          onSaved={() => toast('Profile saved.')} /> : null}
    </Sheet> : null}

    {/* Appearance */}
    <Sheet open={open === 'appearance'} onClose={close} title="Appearance" description="This changes right away, on this device only.">
      <ChoiceCards label="Theme" hideLabel value={choice} onChange={value => setThemeChoice(value)} options={looks} />
    </Sheet>

    {/* Alerts */}
    {notifications && termId ? <Sheet open={open === 'alerts'} onClose={close} title={guest ? 'Alerts and reminders' : 'Alerts'}
      description="Updates always show in the app under the bell, and these alerts reach you when it's closed.">
      <AlertSettings alerts={alerts} api={notifications} term={termId} canManage={canManage} guest={guest} onInstall={() => setOpen('install')} />
    </Sheet> : null}

    {/* Install */}
    <Sheet open={open === 'install'} onClose={close} title="Install the app"
      footer={<SheetActions><Button block variant="secondary" onClick={close}>Got it</Button></SheetActions>}>
      <InstallWorkspace Steps={InstallSteps} />
    </Sheet>

    {/* Getting started */}
    {context ? <Sheet open={open === 'start'} onClose={close} title="Getting started" description="Run any of these again, and nothing you've done will change.">
      <RowList label="Getting started" plain>
        {!guest ? <Row icon={<Clapperboard />} title="Watch the welcome again" meta="The short welcome from your first day" onClick={() => { close(); window.setTimeout(replayWelcome, 260) }} /> : null}
        {!guest ? <Row icon={<RotateCcw />} title="Replay the tour" meta="A short walk through each tab" onClick={() => { close(); window.setTimeout(replayTour, 260) }} /> : null}
        {!guest && context.capabilities.includes('committee.manage') ? <Row icon={<Users />} title="What heads do" meta="Try checking work, giving out a task and adding a date" onClick={() => { close(); window.setTimeout(replayHeadOnboarding, 260) }} /> : null}
        <Row icon={<Sparkles />} title="Set up again" meta={guest ? 'Theme and the app' : 'Profile, reminders, theme and the app'} onClick={() => { close(); window.setTimeout(openSetup, 260) }} />
      </RowList>
    </Sheet> : null}

    {/* Telegram */}
    {telegramApi && termId ? <Sheet open={open === 'telegram'} onClose={close} title="Telegram"
      description="Get a short message the day before something is due, and when someone needs your OK. Each one has a button back to the item.">
      <div className="settings-sheet-body"><TelegramConnect api={telegramApi} term={termId} /></div>
    </Sheet> : null}

    {/* Team calendar */}
    {!guest && termId ? <Sheet open={open === 'calendar'} onClose={close} title="Team calendar">
      <div className="settings-sheet-body"><TeamCalendarLink term={termId} explain /></div>
    </Sheet> : null}

    {/* Google Drive */}
    {context && !guest && gateway.files?.drive && termId ? <Sheet open={open === 'drive'} onClose={close} title="Google Drive" description="Attach files from your Drive to tasks and deliverables, without downloading and uploading them again.">
      <div id="drive-connection" className="settings-sheet-body"><DriveConnection key={termId} api={gateway.files.drive} term={termId} /></div>
    </Sheet> : null}

    {/* Help */}
    <Sheet open={open === 'help'} onClose={close} title="Help" description="Tell the developer what happened, or find who to ask.">
      <RowList label="Help" plain>
        {canMessage ? <Row icon={<MessageSquareText />} title="Message the developer" meta="Report a problem, ask a question or share an idea. A screenshot helps."
          onClick={() => { close(); window.setTimeout(() => openDeveloperMessage(), 260) }} /> : null}
        {!guest ? <Row icon={<Users />} title="Who do I ask?" meta="Find the right committee and person" to="/help" /> : null}
        <Row icon={<Shield />} title="Privacy and your data" meta="Read the notice or ask for a copy" to="/privacy" />
      </RowList>
    </Sheet>

    {/* Signed in */}
    {passkeys && canPasskey ? <PasskeySheet api={passkeys} open={open === 'passkey'} onClose={close} /> : null}
    <SessionSheet open={open === 'session'} onClose={close} gateway={gateway} name={context?.displayName} guest={guest} />
  </div>
}

function SessionSheet({ open, onClose, gateway, name, guest }: { open: boolean; onClose: () => void; gateway: AuthGateway; name?: string; guest: boolean }) {
  const [error, setError] = useState('')
  async function leave(how: 'switch' | 'out' | 'everywhere'): Promise<boolean> {
    setError('')
    try {
      await gateway.signOut({ everywhere: how === 'everywhere' })
      if (how === 'switch' && guest) await gateway.beginGoogle('/')
      else window.location.replace(appPath('/login'))
      return false
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn\'t sign you out. Check your connection and try again.'); return false }
  }
  function everywhere() {
    void (async () => {
      const ok = await confirmSheet({ title: 'Sign out of all devices?', tone: 'danger', confirmLabel: 'Sign out everywhere', cancelLabel: 'Cancel',
        body: 'This signs you out on every phone, tablet and computer, including this one. Use it if you lost a device or signed in somewhere shared.' })
      if (ok) await leave('everywhere')
    })()
  }
  return <Sheet open={open} onClose={onClose} title={guest ? 'Signed in as a guest' : 'Signed in'}
    description={name ? <>As <strong>{name}</strong>. Your work stays when you sign out.</> : 'Your work stays when you sign out.'}
    footer={<SheetActions>
      <Button block pendingLabel="Signing out…" onClick={() => leave('out')} icon={<LogOut />}>Sign out</Button>
      <Button block variant="secondary" pendingLabel={guest ? 'Opening Google…' : 'Signing out…'} onClick={() => leave('switch')} icon={<UserRound />}>{guest ? 'Switch Google account' : 'Use a different account'}</Button>
      <Button block variant="danger" onClick={everywhere}>Sign out of all devices</Button>
    </SheetActions>}>
    {error ? <p className="settings-error" role="alert">{error}</p> : null}
  </Sheet>
}

