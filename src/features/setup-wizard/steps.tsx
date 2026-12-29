import { useEffect, useId, useMemo, useRef, useState, type ReactNode } from 'react'
import { ArrowRight, BellRing, Check, Copy, Mail, MonitorSmartphone, Pencil, Send } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { getMenu, getPhoneBar, type NavigationContext } from '../../app/navigation'
import { installPlatform, isStandalone, useInstallPrompt } from '../../app/InstallWorkspace'
import { Avatar, Button, Disclosure, SectionLoader, Switch } from '../../components/stage'
import { TextField } from '../../components/TextField'
import { appPath } from '../../lib/basePath'
import { cleanDisplayName, displayNameError, profileFields, type OwnProfile, type ProfileGateway, type ProfileValues } from '../account/gateway'
import { profileDirty, saveProfile } from '../account/ProfileEditor'
import { contactError } from '../people/contacts'
import { invalidatePeopleOptions, usePeopleOptions } from '../people/peopleOptions'
import { TelegramConnect } from '../integrations/telegram/TelegramConnect'
import { useTelegramStatus } from '../reach/useTelegramStatus'
import type { NotificationsApi } from '../notifications/api'
import type { DeviceState } from '../notifications/push'
import { AlertPresetPicker } from '../notifications/AlertPresetPicker'
import { useAlertChannels } from '../notifications/channels'
import { InstallSteps, isPhone, rememberInstallAccepted } from '../install/InstallBanner'
import { overviewRead, usePageRead } from '../today/reads'
import { buildSections, type TodayItem } from '../today/model'
import type { LearnerRole } from '../onboarding/role'
import { EVENT_LABEL, daysUntilEvent } from '../welcome/eventDate'
import { Demo } from './Demo'
import { ReadyMark } from './ReadyMark'
import { leadScript, placesScript, type DemoNav } from './scripts'
import '../shared/shared.css'

/** A step may save before moving on. Resolve false to stay on the step (the step shows why). */
export type Commit = () => Promise<boolean>
export type StepProps = {
  headingId: string
  registerCommit: (commit: Commit | null) => void
  /** Whether Continue makes sense yet. Until then the step only offers Skip. */
  onReady: (ready: boolean) => void
}

function StepHeading({ id, children, lead }: { id: string; children: ReactNode; lead?: ReactNode }) {
  return <div className="setup-step__head">
    <h2 id={id} tabIndex={-1}>{children}</h2>
    {lead ? <p className="setup-step__lead">{lead}</p> : null}
  </div>
}

const firstName = (name: string) => name.trim().split(/\s+/)[0] || name
const listNames = (names: string[]) => names.length < 2 ? names[0] ?? '' : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]

/** The person's committee and its heads, from the directory everyone can read. */
export type Placement = { loading: boolean; committee: string | null; heads: { id: string; name: string }[]; leads: boolean
  /** The people they will work with, heads first: their committee, or the other project managers. */
  team: { id: string; name: string; note: string | null }[]; teamName: string
}
export function usePlacement(termId: string | undefined, memberId: string): Placement {
  const { people } = usePeopleOptions(termId)
  return useMemo(() => {
    const me = people?.find(p => p.memberId === memberId)
    const committee = me?.committeeNames[0] ?? null, pm = me?.tier === 'leadership'
    const near = (people ?? []).filter(p => p.memberId !== memberId && (pm ? p.tier === 'leadership' : !!committee && p.committeeNames.includes(committee)))
    return {
      team: near.sort((a, b) => Number(b.tier === 'head') - Number(a.tier === 'head') || a.name.localeCompare(b.name)).map(p => ({ id: p.memberId, name: p.name, note: pm ? p.position : p.tier === 'head' ? 'Head' : p.position })),
      teamName: pm ? 'the project managers' : committee ?? '',
      loading: !people, committee, leads: me?.tier === 'head',
      heads: committee ? people!.filter(p => p.tier === 'head' && p.memberId !== memberId && p.committeeNames.includes(committee)).map(p => ({ id: p.memberId, name: p.name })) : [],
    }
  }, [people, memberId])
}

/* (a) You: name, committee and head. */
const emptyValues: ProfileValues = { course: null, yearLevel: null, messenger: null, telegram: null }
const pickValues = (p: ProfileValues): ProfileValues => ({ course: p.course, yearLevel: p.yearLevel, messenger: p.messenger, telegram: p.telegram })

export function YouStep({ headingId, registerCommit, api, termId, name, role, placement, onRenamed }: StepProps & {
  api?: ProfileGateway; termId?: string; name: string; role: LearnerRole; placement: Placement; onRenamed: (name: string) => void
}) {
  const [current, setCurrent] = useState<OwnProfile | null>(null)
  const [values, setValues] = useState<ProfileValues>(emptyValues)
  const [draft, setDraft] = useState(name)
  const [editing, setEditing] = useState(false)
  const [touched, setTouched] = useState(false)
  const [details, setDetails] = useState(false)
  const [error, setError] = useState('')
  const days = daysUntilEvent()
  const latest = useRef({ current, values, draft })
  useEffect(() => { latest.current = { current, values, draft } })

  useEffect(() => {
    if (!api || !termId) return
    let live = true
    void api.read(termId).then(result => {
      if (!live) return
      setCurrent(result); setValues(pickValues(result)); setDraft(result.displayName)
    }).catch(() => undefined)
    return () => { live = false }
  }, [api, termId])

  useEffect(() => {
    registerCommit(async () => {
      const { current: base, values: v, draft: typed } = latest.current
      if (!api || !termId || !base) return true
      const renamed = cleanDisplayName(typed) !== base.displayName && !!api.rename && base.nameVersion !== null
      if ((renamed && displayNameError(typed)) || contactError('messenger', v.messenger) || contactError('telegram', v.telegram)) { setTouched(true); return false }
      setError('')
      try {
        let next = base
        if (renamed) {
          const saved = await api.rename!(termId, cleanDisplayName(typed), base.nameVersion!, crypto.randomUUID())
          next = { ...next, ...saved }
          setCurrent(next)
          invalidatePeopleOptions(termId)
          onRenamed(saved.displayName)
        }
        if (profileDirty(next, v)) { next = await saveProfile(api, termId, next, v, () => crypto.randomUUID()); setCurrent(next); setValues(pickValues(next)) }
        return true
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : 'Couldn\'t save your details. Try again, or skip this and finish it in Settings.')
        return false
      }
    })
    return () => registerCommit(null)
  }, [api, termId, registerCommit, onRenamed])

  if (role === 'guest') return <>
    <StepHeading id={headingId} lead="This is your page for the event. It shows what we need from you and when, and where to be on the day.">Welcome, {name}.</StepHeading>
    {days >= 0 ? <div className="setup-first"><strong>Saturday, {EVENT_LABEL}</strong><span>{days > 1 ? `The event is ${days} days from now.` : days === 1 ? 'The event is tomorrow.' : 'The event is today.'}</span></div> : null}
    <p className="muted">Getting to know your page takes less than a minute.</p>
  </>

  const first = firstName(draft || name), { committee, heads, leads } = placement
  const them = listNames(heads.map(h => firstName(h.name)))
  const canRename = !!api?.rename && !!current && current.nameVersion !== null
  const fields = profileFields.filter(field => !current || current.contactsAvailable || (field.value !== 'messenger' && field.value !== 'telegram'))
  const nameProblem = touched ? displayNameError(draft) : ''
  return <>
    <StepHeading id={headingId} lead={role === 'pm' ? 'You see every committee, and you can add people and change how the portal is set up.'
      : leads ? them ? `You share it with ${them}, and your members see the work you give them on their Today.` : 'Your members see the work you give them on their Today.'
        : them ? `Ask ${them} first when something is unclear.`
          : committee ? 'Your committee has no head listed yet. Ask a project manager when something is unclear.'
            : 'You are not in a committee yet, and a project manager can add you to one.'}>
      {first}, {role === 'pm' ? 'you are a project manager.' : !committee ? 'you are on the core team.'
        : leads ? `you lead ${committee}.` : them ? `you are in ${committee} and ${them} ${heads.length > 1 ? 'are your heads' : 'is your head'}.` : `you are in ${committee}.`}
    </StepHeading>
    <div className="setup-you">
      <Avatar name={draft || name} size="lg" />
      {editing ? <div className="setup-you__edit"><TextField id="setup-name" label="Your name" hint="What people on the team call you." value={draft} maxLength={120} autoComplete="name"
        error={nameProblem || undefined} onBlur={() => setTouched(true)} onChange={event => setDraft(event.target.value)} autoFocus /></div>
        : <><span className="setup-you__text"><strong>{draft || name}</strong><span>{[role === 'pm' ? 'Project manager' : leads ? 'Head' : null, committee].filter(Boolean).join(' · ') || 'Core team'}</span></span>
          {canRename ? <Button variant="quiet" size="sm" icon={<Pencil />} aria-label="Change your name" onClick={() => setEditing(true)}>Edit</Button> : null}</>}
    </div>
    {error ? <p className="setup-alert" role="alert">{error}</p> : null}
    {placement.team.length ? <Team people={placement.team} name={placement.teamName} /> : null}
    {current ? <Disclosure title="Add how people can reach you" meta="Optional" open={details} onOpenChange={setDetails}>
      <div className="setup-fields">
        {fields.map(field => {
          const problem = field.value === 'messenger' || field.value === 'telegram' ? contactError(field.value, values[field.value]) : ''
          return <TextField key={field.value} id={`setup-${field.value}`} label={field.label} hint={field.hint} placeholder={field.placeholder} maxLength={field.max}
            value={values[field.value] ?? ''} autoComplete="off" spellCheck={false} error={touched && problem ? problem : undefined}
            onBlur={() => { if (problem) setTouched(true) }} onChange={event => setValues({ ...values, [field.value]: event.target.value || null })} />
        })}
        <p className="muted">Only the core team sees these.</p>
      </div>
    </Disclosure> : null}
  </>
}

/** The faces behind the committee's name. Long teams show the first few and a count. */
function Team({ people, name }: { people: Placement['team']; name: string }) {
  const shown = people.length > 6 ? people.slice(0, 5) : people, more = people.length - shown.length
  return <section className="setup-team">
    <h3>Who you will work with in {name}</h3>
    <ul>
      {shown.map(person => <li key={person.id}><Avatar name={person.name} /><span><strong>{person.name}</strong>{person.note ? <span>{person.note}</span> : null}</span></li>)}
      {more ? <li className="setup-team__more">And {more} more, all listed in People</li> : null}
    </ul>
  </section>
}

/* (b) Reminders: three ways, one tap each. Same commands as Settings and Notifications. */
const deviceText: Record<DeviceState, string> = {
  loading: 'Checking this device…',
  on: 'On. It stays quiet from 10 PM to 7 AM.',
  off: 'A notice on your screen when something is due, quiet from 10 PM to 7 AM.',
  blocked: 'Your browser is blocking notices from this site. You can allow them in its site settings.',
  unsupported: 'This browser can\'t show notices, but Telegram and email still work.',
  'ios-install': 'This works once the app is on your home screen, which is the next step.',
  dev: 'This only works on the published portal.',
  unconfigured: 'This isn\'t ready yet, but email still works.',
}

export function RemindersStep({ headingId, onReady, api, termId }: StepProps & { api?: NotificationsApi; termId?: string }) {
  const { channels: c, toggleEmail, toggleDevice } = useAlertChannels(api, termId)
  const [busy, setBusy] = useState<'' | 'email' | 'device'>('')
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')
  const emailId = useId(), deviceId = useId()
  const status = useTelegramStatus(api?.telegram, termId)
  const telegram = !!api?.telegram && !!termId && !!status && (status.bot || status.state !== 'unlinked')
  const reached = status?.state === 'linked' || c.email === 'on' || c.device === 'on'
  useEffect(() => { onReady(reached) }, [reached, onReady])

  async function flip(channel: 'email' | 'device', enable: boolean) {
    if (busy) return
    setBusy(channel); setNotice(''); setError('')
    if (channel === 'email') {
      const ok = await toggleEmail(enable)
      if (ok) setNotice(enable ? 'Email reminders are on.' : 'Email reminders are off.')
      else setError('Couldn\'t change email reminders. Try again.')
    } else {
      const result = await toggleDevice(enable)
      if (result === 'on') setNotice('This device will show reminders.')
      else if (result === 'skipped') setNotice('Reminders are off on this device.')
      else setError(result === 'blocked' ? 'Your browser blocked notices for this site. Allow them in its site settings, then try again.'
        : result === 'dismissed' ? 'Choose Allow when your browser asks, and then reminders can reach this device.' : 'Couldn\'t change this device. Try again.')
    }
    setBusy('')
  }

  const switchable = (state: string) => state === 'on' || state === 'off'
  return <>
    <StepHeading id={headingId} lead="Pick at least one. A deadline can then find you even when the portal is closed.">How should reminders reach you?</StepHeading>
    <ul className="setup-channels">
      {telegram && api?.telegram && termId ? <li className="setup-channel">
        <Send className="icon setup-channel__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        <span className="setup-channel__text"><strong>Telegram</strong><span>A message the day before something is due, with a button that opens it.</span></span>
        <span className="setup-channel__hint">Easiest</span>
        <div className="setup-channel__more"><TelegramConnect api={api.telegram} term={termId} compact /></div>
      </li> : null}
      <li className="setup-channel">
        <Mail className="icon setup-channel__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        <span className="setup-channel__text"><strong>Email</strong>
          <span id={emailId}>{c.email === 'unavailable' ? c.emailNote || 'Email isn\'t ready for you yet.' : c.email === 'loading' ? 'Checking your email settings…' : 'A note at the address you sign in with when work is due soon or late.'}</span></span>
        {switchable(c.email) ? <Switch checked={c.email === 'on'} label="Email reminders" describedBy={emailId} disabled={!!busy} onChange={next => void flip('email', next)} /> : <span />}
      </li>
      <li className="setup-channel">
        <MonitorSmartphone className="icon setup-channel__icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        <span className="setup-channel__text"><strong>{isPhone() ? 'This phone' : 'This computer'}</strong><span id={deviceId}>{deviceText[c.device]}</span></span>
        {switchable(c.device) ? <Switch checked={c.device === 'on'} label="Reminders on this device" describedBy={deviceId} disabled={!!busy} onChange={next => void flip('device', next)} /> : <span />}
      </li>
    </ul>
    <p className="setup-status" role="status">{busy ? 'Saving…' : notice}</p>
    {error ? <p className="setup-alert" role="alert">{error}</p> : null}
    {/* What to send only matters once something is on. A choice is already made, so this can be left alone. */}
    {reached && api && termId ? <AlertPresetPicker api={api} termId={termId} /> : null}
  </>
}

/* (c) Install: only on phones and tablets that don't have the app yet (see installApplies). */
export function installApplies(): boolean { return isPhone() || installPlatform(false) === 'ios' || installPlatform(false) === 'in-app' }

export function InstallStep({ headingId, onReady, guest }: StepProps & { guest: boolean }) {
  const { available, install } = useInstallPrompt()
  const platform = installPlatform(available)
  const [status, setStatus] = useState('')
  const link = window.location.origin + appPath('/')
  // With a real install button, Continue waits for it. With written steps, only the person knows.
  useEffect(() => { onReady(platform !== 'prompt') }, [platform, onReady])

  async function start() {
    const outcome = await install()
    if (outcome === 'accepted') { rememberInstallAccepted(); onReady(true) }
    setStatus(outcome === 'accepted' ? 'It\'s installing now. Look for the TEDx icon on your home screen.'
      : outcome === 'dismissed' ? 'That is fine, and you can install it later from Settings.'
        : 'Installation couldn\'t start. Look for Install or Add to Home Screen in your browser menu.')
  }
  async function copy() {
    try { await navigator.clipboard.writeText(link); setStatus('The link is copied. Now paste it in Safari or Chrome.') }
    catch { setStatus('Couldn\'t copy. Press and hold the link to copy it.') }
  }

  if (platform === 'in-app') return <>
    <StepHeading id={headingId} lead="You are inside another app, like Messenger, and it can't install the portal or keep you signed in for long.">Open this in Safari or Chrome</StepHeading>
    <p className="setup-link" aria-label="Portal link">{link}</p>
    <Button variant="secondary" className="setup-copy" icon={<Copy />} onClick={() => void copy()}>Copy link</Button>
    <p className="setup-status" role="status">{status}</p>
  </>
  return <>
    <StepHeading id={headingId} lead={platform === 'ios' ? guest ? 'It then opens like any other app.' : 'On iPhone, reminders on your screen only work from there.' : guest ? 'It then opens like any other app.' : 'It opens like any other app and can show you reminders.'}>Put the portal on your home screen</StepHeading>
    {platform === 'prompt' ? <Button variant="secondary" className="setup-install" icon={<BellRing />} onClick={() => void start()}>Install the app</Button> : <InstallSteps platform={platform} />}
    {platform === 'ios' && !guest ? <p className="muted">You sign in once more when you open it from the new icon, and this setup carries on from the next step.</p> : null}
    <p className="setup-status" role="status">{status}</p>
  </>
}

/* (d) The try-it demo, for everyone and then for heads and PMs. */
function useWide(): boolean {
  const [wide, setWide] = useState(() => window.matchMedia('(min-width: 60rem)').matches)
  useEffect(() => {
    const query = window.matchMedia('(min-width: 60rem)'), change = () => setWide(query.matches)
    query.addEventListener('change', change)
    return () => query.removeEventListener('change', change)
  }, [])
  return wide
}

/** The sample's menu uses the person's real menu names, so what they learn here is where it is. */
function demoNav(context: NavigationContext, wide: boolean): DemoNav[] {
  if (context.audience === 'guest') return [{ id: 'my-part', label: 'My part' }, { id: 'event-info', label: 'Event info' }]
  const menu = getMenu(context), bar = getPhoneBar(context, menu)
  if (!wide) return [...bar.map(entry => ({ id: entry.id, label: entry.bar ?? entry.label })), { id: 'more', label: 'More' }]
  return menu.flatMap(group => group.entries).filter(entry => ['overview', 'tasks', 'calendar', 'approve', 'committee', 'committees', 'files', 'setup'].includes(entry.id))
    .map(entry => ({ id: entry.id, label: entry.label }))
}

export function DemoStep({ headingId, onReady, part, role, navigation, placement, onLearned }: StepProps & {
  part: 'places' | 'lead'; role: LearnerRole; navigation: NavigationContext; placement: Placement; onLearned: () => void
}) {
  const wide = useWide()
  const nav = useMemo(() => demoNav(navigation, wide), [navigation, wide])
  const head = placement.leads ? null : placement.heads[0] ? firstName(placement.heads[0].name) : null
  const script = useMemo(() => part === 'lead' ? leadScript(role, nav, wide) : placesScript(role, nav, wide, placement.leads || role === 'pm' ? 'The team' : head), [part, role, nav, wide, head, placement.leads])
  useEffect(() => { onReady(false) }, [onReady])
  if (!script) return null
  const title = part === 'lead' ? role === 'pm' ? 'Now the project manager pages' : role === 'head' ? 'Now what heads do' : 'Now your approvals'
    : role === 'guest' ? 'Try your page' : 'Try it once'
  return <>
    <StepHeading id={headingId} lead="This is only a sample. Press anything you like.">{title}</StepHeading>
    <Demo key={part + String(wide)} script={script} nav={nav} committee={placement.committee ?? 'Logistics'} onDone={() => {
      onReady(true)
      if (part === 'places') onLearned()
      // The last control may be gone, so focus moves on to Continue, which has only now appeared.
      requestAnimationFrame(() => document.querySelector<HTMLElement>('.setup-dialog .setup-next')?.focus({ preventScroll: true }))
    }} />
  </>
}

/* (e) Finish: the person's real first task, or the most useful next page. */
export type Landing = { href: string; action: string }
const fallback: Record<LearnerRole, Landing & { title: string; text: string }> = {
  member: { href: '/resources', action: 'Open Start here', title: 'No task for you yet', text: 'Your head will send your first one, and it will show up on Today. Until then, Start here has a short list to try.' },
  checker: { href: '/approve', action: 'Open To approve', title: 'Nothing is due from you', text: 'Work that needs your OK lands in To approve.' },
  head: { href: '/committee', action: 'Open your committee', title: 'Nothing is due from you', text: 'Your committee page shows who is doing what, and which tasks still need a person or a date.' },
  pm: { href: '/committees', action: 'See every committee', title: 'Nothing is due from you', text: 'The committees that need you are at the top of the list.' },
  guest: { href: '/my-part', action: 'Open My part', title: 'Your page is ready', text: 'Anything we need from you is listed there with a date.' },
}

/** The first thing on the person's own list: their tasks first, then work waiting for their OK. */
function firstItem(rows: Parameters<typeof buildSections>[0]): TodayItem | null {
  const sections = buildSections(rows, [], [])
  const mine = [...sections.overdue, ...sections.week, ...sections.later, ...sections.incoming]
  return mine.find(item => item.kind === 'task' && !item.review) ?? mine[0] ?? sections.reviews[0] ?? null
}

export function FinishStep({ headingId, name, role, termId, cameFor, onLanding, onGo }: StepProps & {
  name: string; role: LearnerRole; termId?: string
  /** Set when the person arrived by a link to a page: that page comes first. */
  cameFor: string | null
  onLanding: (landing: Landing) => void
  /** Back to a step that was skipped. */
  onGo: (step: 'reminders' | 'install') => void
}) {
  const overview = useShellServices().gateway?.overview
  const read = usePageRead(overview && termId && role !== 'guest' ? overviewRead(overview, termId) : null)
  const loading = role !== 'guest' && !!overview && !read.value && !read.error
  const item = useMemo(() => read.value ? firstItem(read.value.items) : null, [read.value])
  const rest = fallback[role]
  const landing = useMemo<Landing>(() => cameFor ? { href: cameFor, action: 'Open the page' }
    : item ? { href: item.href, action: item.kind === 'task' && !item.review ? 'Open the task' : 'Open it' } : { href: rest.href, action: rest.action }, [cameFor, item, rest])
  useEffect(() => { onLanding(landing) }, [landing, onLanding])
  return <>
    <ReadyMark />
    <StepHeading id={headingId} lead={cameFor ? 'The page you came for is open behind this.' : item ? 'Here is what comes first.' : undefined}>
      {role === 'guest' ? 'You are ready.' : `You are ready, ${firstName(name)}.`}
    </StepHeading>
    {loading ? <SectionLoader rows={2} label="Finding your first task" /> : cameFor ? null : <div className="setup-first">
      <strong>{item ? item.title : rest.title}</strong>
      <span>{item ? [item.when, item.committee].filter(Boolean).join(' · ') || 'No due date' : rest.text}</span>
    </div>}
    {role === 'guest' ? null : <Recap termId={termId} onGo={onGo} />}
    {role === 'guest' ? null : <p className="muted">Whenever you are unsure how something works, open Start here in the menu. It answers the most common questions and has a short list of first steps.</p>}
  </>
}

/** What is set up and what was skipped, from the live settings, with a way back to each. */
function Recap({ termId, onGo }: { termId?: string; onGo: (step: 'reminders' | 'install') => void }) {
  const api = useShellServices().gateway?.notifications
  const { channels: c } = useAlertChannels(api, termId), telegram = useTelegramStatus(api?.telegram, termId)
  const checking = c.email === 'loading' || c.device === 'loading' || (!!api?.telegram && !!termId && !telegram)
  const on = [telegram?.state === 'linked' ? 'Telegram' : '', c.email === 'on' ? 'email' : '', c.device === 'on' ? 'this device' : ''].filter(Boolean)
  const phone = installApplies(), installed = isStandalone()
  const rows = [
    { step: 'reminders' as const, ok: on.length > 0, icon: BellRing, title: 'Reminders', text: checking ? 'Checking…' : on.length ? 'They reach you on ' + listNames(on) + '.' : 'They are off, so a deadline can pass without a message.' },
    ...(phone ? [{ step: 'install' as const, ok: installed, icon: MonitorSmartphone, title: 'Home screen', text: installed ? 'The portal is on your home screen.' : 'The portal only opens in your browser for now.' }] : []),
  ]
  return <ul className="setup-recap" aria-label="Your setup">
    {rows.map(row => <li key={row.step}>
      {row.ok ? <Check className="icon setup-recap__ok" size={20} strokeWidth={2.2} aria-hidden="true" /> : <row.icon className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />}
      <span><strong>{row.title}</strong><span>{row.text}</span></span>
      {row.ok || (row.step === 'reminders' && checking) ? null : <Button variant="quiet" size="sm" aria-label={'Set up: ' + row.title} onClick={() => onGo(row.step)}>Set up</Button>}
    </li>)}
  </ul>
}
export const landingIcon = <ArrowRight className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
