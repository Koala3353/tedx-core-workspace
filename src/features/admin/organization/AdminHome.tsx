import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Archive, BellRing, CalendarRange, CircleCheck, CircleDashed, ClipboardList, Database, FileUp, KeyRound, LayoutDashboard, Megaphone, ShieldCheck, Shuffle, UserCog, UserPlus, UsersRound, Wrench } from 'lucide-react'
import { HeroCard, ProgressBar, Row, RowList, StatusPill } from '../../../components/stage'
import { useShellServices } from '../../../app/shellServices'
import type { ProcessApi } from '../process/api'
import { useRosterManager, useTeamSetup, useTeamSetupApi } from '../../team-setup/TeamSetupPage'
import type { OrganizationData } from './api'

type Check = boolean | null
type Step = { key: string; title: string; to: string; done: Check; detail: string; action: string; icon: ReactNode }

function live(from: string, to: string, now: number) { return Date.parse(from) <= now && Date.parse(to) > now }

/** Who is on the roster, who has a placement, and which committees still have no head. From the Admin read. */
function rosterChecks(v: OrganizationData | null | undefined) {
  if (!v) return null
  const now = Date.now()
  const active = v.members.filter(m => m.state === 'active' && m.accountState === 'active' && live(m.joinedAt, m.endsAt, now))
  const placements = v.deployments.filter(d => d.state === 'active' && live(d.from, d.to, now))
  const placed = new Set(placements.map(d => d.memberId))
  const headed = new Set(placements.filter(d => d.type === 'head').map(d => d.unitId))
  const units = v.units.filter(u => !u.archivedAt && u.delivery)
  return {
    people: active.length,
    unplaced: active.filter(m => !placed.has(m.id)).length,
    headless: units.filter(u => !headed.has(u.id)).map(u => u.name),
    committees: units.length,
  }
}

/**
 * Admin home: the Start of term checklist (built only from reads that already exist) and the admin
 * areas grouped as People, Workspace, Communication and Privacy.
 */
export function AdminHome({ term, data, process, extraAreas }: {
  term: string; data?: OrganizationData | null; process?: ProcessApi
  /** One more area group (a RowList), for example Visibility and security from src/features/admin/visibility. */
  extraAreas?: ReactNode
}) {
  const { gateway } = useShellServices()
  const manager = useRosterManager()
  const teamApi = useTeamSetupApi()
  const { load: team } = useTeamSetup(manager ? teamApi : undefined, manager?.termId)
  const [phase, setPhase] = useState<{ title: string } | null | undefined>(undefined)
  const [services, setServices] = useState<{ open: number; total: number } | null | undefined>(undefined)
  const [privacy, setPrivacy] = useState<Check | undefined>(undefined)
  const [reminders, setReminders] = useState<Check | undefined>(undefined)

  useEffect(() => {
    let alive = true
    if (process) process.summary(term).then(r => { if (alive) setPhase(r.phase ? { title: r.phase.title } : null) }, () => { if (alive) setPhase(undefined) })
    const config = gateway?.configuration
    if (config) void (async () => {
      try {
        const items = (await config.list(term)).slice(0, 30)
        if (!config.serviceSetup) { if (alive) setServices(null); return }
        const setups = await Promise.all(items.map(item => config.serviceSetup!(item.id).catch(() => null)))
        if (alive) setServices({ open: setups.filter(s => s?.open).length, total: items.length })
      } catch { if (alive) setServices(null) }
    })()
    else setServices(null)
    if (gateway?.privacy) gateway.privacy.read(term).then(r => { if (alive) setPrivacy(r.intakeAvailable) }, () => { if (alive) setPrivacy(null) })
    else setPrivacy(null)
    const rules = gateway?.notifications?.rules
    if (rules) rules.read(term).then(r => { if (alive) setReminders(r.version > 0 && r.definition !== null) }, () => { if (alive) setReminders(null) })
    else setReminders(null)
    return () => { alive = false }
  }, [gateway, process, term])

  const roster = useMemo(() => rosterChecks(data), [data])
  const totals = team.state === 'ready' ? team.data.totals : null
  const people = totals?.people ?? roster?.people
  const steps: Step[] = [
    { key: 'people', title: 'People added', to: '/team/setup', icon: <UserPlus />, action: 'Add people',
      done: people === undefined ? null : people > 0, detail: people === undefined ? 'Checking' : people ? `${people} on the roster${totals ? `, ${totals.signedIn} signed in` : ''}` : 'No one on the roster yet' },
    { key: 'placements', title: 'Everyone placed in a committee', to: '/admin?view=placements', icon: <Shuffle />, action: 'Place people',
      done: roster ? roster.people > 0 && roster.unplaced === 0 : null, detail: !roster ? 'Checking' : roster.unplaced ? `${roster.unplaced} ${roster.unplaced === 1 ? 'person has' : 'people have'} no committee` : 'Everyone has a committee' },
    { key: 'heads', title: 'Every committee has a head', to: '/admin?view=committees', icon: <UserCog />, action: 'Assign heads',
      done: roster ? roster.committees > 0 && roster.headless.length === 0 : null,
      detail: !roster ? 'Checking' : roster.headless.length ? `No head yet: ${roster.headless.slice(0, 3).join(', ')}${roster.headless.length > 3 ? ` and ${roster.headless.length - 3} more` : ''}` : `${roster.committees} committees, all with a head` },
    { key: 'services', title: 'Services open for requests', to: '/admin/config', icon: <Wrench />, action: 'Open services',
      done: services === undefined || services === null ? null : services.total > 0 && services.open === services.total,
      detail: services === undefined ? 'Checking' : services === null ? 'Open Services to check' : services.total ? `${services.open} of ${services.total} open` : 'No services set up yet' },
    { key: 'phase', title: 'Event phase set', to: '/admin/process', icon: <CalendarRange />, action: 'Set the phase',
      done: phase === undefined ? null : !!phase, detail: phase === undefined ? 'Checking' : phase ? `Now: ${phase.title}` : 'No phase set' },
    { key: 'privacy', title: 'Privacy person in charge', to: '/admin/privacy', icon: <ShieldCheck />, action: 'Set up privacy',
      done: privacy ?? null, detail: privacy === undefined ? 'Checking' : privacy === null ? 'Open Privacy tools to check' : privacy ? 'Requests can be sent' : 'Needs a person in charge and an approved notice' },
    { key: 'reminders', title: 'Reminder settings published', to: '/notifications#reminder-settings', icon: <BellRing />, action: 'Publish reminders',
      done: reminders ?? null, detail: reminders === undefined ? 'Checking' : reminders === null ? 'Open Notifications to check' : reminders ? 'Published for the term' : 'Not published yet' },
  ]
  const done = steps.filter(s => s.done === true).length
  const next = steps.find(s => s.done === false)
  const checking = steps.some(s => s.done === null && s.detail === 'Checking')
  const complete = done === steps.length

  return <div className="admin-home">
    {complete ? <RowList label="Start of term">
      <Row icon={<CircleCheck />} title="Term setup complete" meta="People, placements, heads, services, phase, privacy and reminders are all set." />
    </RowList> : <HeroCard className="admin-term" label={<><ClipboardList size={14} aria-hidden="true" /> Start of term</>}
      title={checking && !done ? 'Checking your setup' : `${done} of ${steps.length} done`}
      subtitle={next ? `Next: ${next.action.toLowerCase()}. Work down the list in order, since each step links to the page that fixes it.` : 'Some steps couldn\'t be checked from here, so open them to confirm.'}
      actions={next ? <Link className="button button--primary" to={next.to}>{next.action}</Link> : null}>
      <ProgressBar value={done} max={steps.length} label={`${done} of ${steps.length} steps done`} tone="ok" />
      <div className="admin-term__two">
        <ol className="admin-term__steps" aria-label="Still to do">
          {steps.filter(s => s.done !== true).map(s => <li key={s.key}>
            <Link className={`admin-step press press--row${s === next ? ' is-next' : ''}`} to={s.to} aria-label={`${s.title}: ${s.done === false ? 'missing' : 'not checked'}. ${s.detail}`}>
              <span className="admin-step__mark" data-state={s.done === false ? 'missing' : 'unknown'} aria-hidden="true"><CircleDashed /></span>
              <span className="admin-step__txt"><span className="admin-step__title">{s.title}</span><span className="admin-step__meta">{s.detail}</span></span>
              {s.done === false ? <StatusPill state="not_started" tone="warn" label="Missing" /> : null}
            </Link>
          </li>)}
        </ol>
        {done ? <section className="admin-term__done" aria-label="Already done"><h3>Already done</h3><ul>
          {steps.filter(s => s.done === true).map(s => <li key={s.key}><Link to={s.to}><CircleCheck size={16} aria-hidden="true" />{s.title}</Link></li>)}
        </ul></section> : null}
      </div>
    </HeroCard>}

    <div className="admin-areas">
      <RowList title="People">
        {manager ? <Row icon={<UsersRound />} title="People and roles" meta={totals ? `${totals.signedIn} of ${totals.people} signed in${totals.neverOpened ? `, ${totals.neverOpened} never opened` : ''}` : 'Add, nudge and remove people'} to="/team/setup" /> : null}
        <Row icon={<KeyRound />} title="Roles and access" meta="Who can see and change what" to="/admin/access" />
        <Row icon={<FileUp />} title="Imports" meta="Add people or tasks from a spreadsheet" to="/admin/imports" />
        <Row icon={<Database />} title="Data" meta="Look up any record this term" to="/admin/data" />
      </RowList>
      <RowList title="Workspace">
        <Row icon={<Wrench />} title="Services" meta={services?.total ? `${services.open} of ${services.total} services open` : 'Request services and their forms'} to="/admin/config" />
        <Row icon={<CalendarRange />} title="Phases and statuses" meta={phase ? `Event phase: ${phase.title}` : phase === null ? 'Event phase: not set' : 'Event phases, statuses and service details'} to="/admin/process" />
        <Row icon={<LayoutDashboard />} title="Today layouts" meta="What Today shows for each role or committee" to="/admin/layouts" />
        <Row icon={<BellRing />} title="Reminder settings" meta={reminders ? 'Published for the term' : reminders === false ? 'Not published yet' : 'When and how people get reminded'} to="/notifications#reminder-settings" />
      </RowList>
      <RowList title="Communication">
        <Row icon={<Megaphone />} title="Announcements" meta="Post decisions and deadlines" to="/admin/announcements" />
      </RowList>
      <RowList title="Privacy">
        <Row icon={<ShieldCheck />} title="Privacy tools" meta="Privacy requests and how long we keep things" to="/admin/privacy" />
        {gateway?.turnover ? <Row icon={<Archive />} title="Handover" meta="Pass work to the next person in charge" to="/handover" /> : null}
      </RowList>
      {extraAreas}
    </div>
  </div>
}
