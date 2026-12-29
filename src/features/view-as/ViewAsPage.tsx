import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link, useLocation, useNavigate, useRouteLoaderData } from 'react-router'
import { Eye, LogOut } from 'lucide-react'
import { AppShell } from '../../app/AppShell'
import { SamplePreviewContent, headNavigation, memberNavigation } from '../../app/MemberPreview'
import { canPreviewAsHead, canViewRealMember, isFullAdmin, memberPreviewPath } from '../../app/memberPreviewAccess'
import { PageHeading } from '../../components/Page'
import { Button, InlineError, SectionLoader, StageEmptyState, StatusPill } from '../../components/stage'
import { dueState, formatDayLabel, relativeDue, timeAgo } from '../../lib/format'
import type { WorkspaceContext } from '../auth/gateway'
import type { OwnedTask } from '../tasks/api'
import { buildSections, fromOverview, type TodayItem } from '../today/model'
import { TodaySection } from '../today/TodayList'
import type { DirectoryMember, MemberPreviewResult, PreviewView, ViewAsApi, ViewAsOutcome } from './api'
import { MemberCombobox, memberOption, sampleHeadOption, sampleHeadOptionId, sampleOption, sampleOptionId, type PreviewOption } from './MemberCombobox'
import '../today/today.css'
import './view-as.css'

type Ready<V extends PreviewView> = Extract<MemberPreviewResult<V>, { state: 'ok' }>

const lockedHint = 'Read-only preview'
/** Query parameter that names the previewed member, so a preview link is shareable and survives reload. */
const memberParam = 'member'
/** ?as=head previews the committee head's tabs with sample data (admins only). */
const roleParam = 'as'
const fromKey = 'tedx-member-preview-from'
/** Where Exit preview goes: the page the person opened the preview from, else Today. */
function exitTarget(state: unknown) {
  const from = (state as { from?: unknown } | null)?.from
  try {
    if (typeof from === 'string' && from.startsWith('/') && !from.startsWith(memberPreviewPath)) sessionStorage.setItem(fromKey, from)
    return sessionStorage.getItem(fromKey) ?? '/'
  } catch { return typeof from === 'string' ? from : '/' }
}

/**
 * Member preview, route "/member-preview/*". Starts as the sample member. Full admins can switch
 * to any real member from the roster without leaving the page and see that member's Today, Work
 * and notifications, read-only. The choice lives in ?member=<membership id>.
 */
export function ViewAsPage({ api }: { api?: ViewAsApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const location = useLocation()
  const navigate = useNavigate()
  const path = location.pathname.toLowerCase().slice(memberPreviewPath.length).replace(/\/$/, '') || '/'
  const live = !!api && !!context && canViewRealMember(context)
  const admin = !!context && isFullAdmin(context)
  const termId = context?.termId
  const query = new URLSearchParams(location.search)
  const urlMember = query.get(memberParam)
  const urlRole = query.get(roleParam) === 'head' ? 'head' : null
  const [exitTo] = useState(() => exitTarget(location.state))

  // The shell's nav links drop the query string. When the sub-page changes and the member (or the
  // sample head) disappears from the URL, carry it over (and put it back in the URL below).
  // Removing it on the same page (picking the sample member) is an explicit choice and sticks.
  const current = urlMember ? `?${memberParam}=${encodeURIComponent(urlMember)}` : urlRole ? `?${roleParam}=head` : null
  const [remembered, setRemembered] = useState<{ path: string; search: string | null }>({ path, search: current })
  const carriedSearch = !current && remembered.search && remembered.path !== path ? remembered.search : null
  if (!carriedSearch && (remembered.path !== path || remembered.search !== current)) setRemembered({ path, search: current })
  useEffect(() => {
    if (carriedSearch) void navigate({ pathname: location.pathname, search: carriedSearch, hash: location.hash }, { replace: true })
  }, [carriedSearch, navigate, location.pathname, location.hash])
  const carriedQuery = new URLSearchParams(carriedSearch ?? '')
  const carried = carriedQuery.get(memberParam)
  const asHead = !urlMember && !carried && (urlRole === 'head' || carriedQuery.get(roleParam) === 'head') && !!context && canPreviewAsHead(context)

  const [directory, setDirectory] = useState<{ key: string; outcome: ViewAsOutcome<DirectoryMember[]> } | null>(null)
  const [epoch, setEpoch] = useState(0)
  const directoryKey = `${termId}:${epoch}`
  useEffect(() => {
    if (!live || !api || !termId) return
    let active = true
    void api.directory(termId).then(outcome => { if (active) setDirectory({ key: directoryKey, outcome }) })
    return () => { active = false }
  }, [live, api, termId, directoryKey])
  const roster = live && directory?.key === directoryKey ? directory.outcome : null

  const headAllowed = !!context && canPreviewAsHead(context)
  const options = useMemo(() => [sampleOption, ...(headAllowed ? [sampleHeadOption] : []), ...(roster?.ok ? roster.value.map(memberOption) : [])], [roster, headAllowed])
  const requestedId = urlMember ?? carried
  const wanted = live ? requestedId : null
  const member = wanted && roster?.ok ? roster.value.find(person => person.membershipId === wanted) : undefined
  const loadingMember = !!wanted && !roster
  const notFound = !!wanted && !!roster?.ok && !member

  function select(option: PreviewOption) {
    const search = option.id === sampleOptionId ? '' : option.id === sampleHeadOptionId ? `?${roleParam}=head` : `?${memberParam}=${encodeURIComponent(option.id)}`
    void navigate({ pathname: location.pathname, search })
  }
  const toSample = () => select(sampleOption)

  const name = member ? member.name : loadingMember ? 'Loading member' : asHead ? sampleHeadOption.label : sampleOption.label
  const unit = member ? [member.committee, member.position].filter(Boolean).join(' · ') : loadingMember ? '' : asHead ? 'Head, Stage Management' : 'Stage Management Core'
  const exit = () => { try { sessionStorage.removeItem(fromKey) } catch { /* private mode */ } void navigate(exitTo, { replace: true }) }

  let hint: ReactNode
  if (!context) hint = null
  else if (asHead) hint = 'This is sample data showing what a committee head’s tabs look like. Nothing here is real.'
  else if (!canViewRealMember(context)) hint = <>This is sample data. Committee heads can preview their own members, and admins who can also manage roles can preview anyone.{requestedId ? ' The member in this link is not shown.' : null}</>
  else if (!api) hint = 'This is sample data, because real members are not available in this build.'
  else if (!roster) hint = 'Loading the member list.'
  else if (!roster.ok) hint = roster.reason === 'not_deployed' ? 'This is sample data, because previewing a real member is not set up yet.'
    : roster.reason === 'denied' ? 'This is sample data. Committee heads can preview their own members, and admins who can also manage roles can preview anyone.'
      : 'The member list did not load. This shows sample data instead.'
  else if (notFound) hint = admin ? 'That link does not match anyone on this term’s roster. This shows sample data instead.' : 'That person is not in your committee. This is sample data, and their work is not shown.'
  else if (member) hint = admin
    ? `This is read-only, so nothing you do here changes ${member.name}’s work. Today and My tasks show their real data, while other tabs show samples.`
    : `This is read-only, so nothing you do here changes ${member.name}’s work. Today and My tasks show their real data, but anything from outside your committee is hidden.`
  else if (!admin && roster.value.length === 0) hint = 'This is sample data, since your committee has no regular members yet. Once members join, you can preview their real Today and My tasks here.'
  else hint = admin ? 'This is sample data. Pick a person to see their real Today and My tasks, read-only.' : 'This is sample data. Pick someone from your committee to see their real Today and My tasks, read-only.'
  const retry = live && roster && !roster.ok && roster.reason === 'unavailable'

  let content: ReactNode
  if (!context) content = <SectionLoader rows={3} label="Loading the preview" />
  else content = <>
    <section className="view-as-banner" aria-label="Member preview">
      <div className="view-as-banner__row">
        <span className="view-as-banner__eye" aria-hidden="true"><Eye size={18} strokeWidth={1.9} /></span>
        <div className="view-as-banner__body">
          <MemberCombobox label="Previewing as" options={options} selectedId={member?.membershipId ?? (asHead ? sampleHeadOptionId : sampleOptionId)} onSelect={select} />
        </div>
        <Button variant="secondary" size="sm" className="view-as-banner__exit" icon={<LogOut size={16} aria-hidden="true" />} onClick={exit}>Exit preview</Button>
      </div>
      {hint ? <p className="view-as-banner__hint">{hint}{retry ? <> <Button variant="quiet" size="sm" onClick={() => setEpoch(n => n + 1)}>Try again</Button></> : null}</p> : null}
      <p className="visually-hidden" role="status">{loadingMember ? '' : `Viewing as ${name}, ${member ? 'read-only' : 'sample data'}`}</p>
    </section>
    {loadingMember ? <SectionLoader rows={3} label="Loading the member list" />
      : member && api ? <MemberContent key={member.membershipId} api={api} termId={context.termId} member={member} path={path} onSample={toSample} admin={admin} />
        : <SamplePreviewContent path={path} role={asHead ? 'head' : 'member'} />}
  </>

  return <AppShell
    context={asHead || member?.isHead ? headNavigation : memberNavigation}
    identity={{ displayName: name, unitName: unit || undefined }}
    preview={false}
    memberPreviewPath={memberPreviewPath}
    content={content}
  />
}

/** Names the member's action as plain text: in a read-only preview nothing should look tappable. */
function Locked({ children }: { children: ReactNode }) {
  return <span className="view-as-locked" title={lockedHint}>{children}<span className="visually-hidden"> ({lockedHint.toLowerCase()})</span></span>
}


function usePreview<V extends PreviewView>(api: ViewAsApi, termId: string, membershipId: string, view: V, epoch: number) {
  const key = `${membershipId}:${view}:${epoch}`
  const [state, setState] = useState<{ key: string; outcome: ViewAsOutcome<MemberPreviewResult<V>> } | null>(null)
  useEffect(() => {
    let live = true
    void api.view(termId, membershipId, view).then(outcome => { if (live) setState({ key, outcome }) })
    return () => { live = false }
  }, [api, termId, membershipId, view, key])
  return state?.key === key ? state.outcome : null
}

type Shared = { api: ViewAsApi; termId: string; member: DirectoryMember; onSample: () => void; admin?: boolean }

function MemberContent({ path, ...shared }: Shared & { path: string }) {
  if (path === '/') return <PreviewToday {...shared} />
  if (path === '/tasks') return <PreviewWork {...shared} title="My tasks" />
  // Notifications are private to each member: heads see a labelled sample there.
  if (path === '/notifications') return shared.admin ? <PreviewNotifications {...shared} />
    : <SamplePreviewContent path={path} note={`Notifications are private to ${shared.member.name}, so this shows sample data.`} />
  // The preview API covers Today, My tasks and notifications. Other tabs show labelled samples.
  return <SamplePreviewContent path={path} note={`${shared.member.name}’s real data is not part of this tab’s preview yet, so it shows sample data.`} />
}

/** Loading, refusal and empty states shared by every preview page. Renders children only with data. */
function Gate<V extends PreviewView>({ outcome, member, onRetry, onSample, children }: {
  outcome: ViewAsOutcome<MemberPreviewResult<V>> | null; member: DirectoryMember; onRetry: () => void; onSample: () => void; children: (ready: Ready<V>) => ReactNode
}) {
  if (!outcome) return <SectionLoader rows={3} label={`Loading ${member.name}’s view`} />
  if (!outcome.ok) {
    if (outcome.reason === 'not_deployed') return <StageEmptyState title="Viewing a real member is not set up yet" description="This needs a workspace update that hasn't been applied yet. Use the sample member for now."
      action={<Button variant="secondary" onClick={onSample}>Use the sample member</Button>} />
    if (outcome.reason === 'denied') return <StageEmptyState art="noAccess" title="You can't preview this person" description="Heads can preview the regular members of their own committee, and admins who can also manage roles can preview anyone." />
    return <InlineError title="This view did not load" description="Check your connection, then try again." onRetry={onRetry} />
  }
  const result = outcome.value
  if (result.state === 'not_signed_in_yet') return <StageEmptyState art="noAccess" title={`${member.name} has not signed in yet`}
    description="Their pages fill in after their first sign-in. Until then, pick someone else or send a sign-in reminder from People and roles."
    action={<Link className="button button--secondary" to="/team/setup">Open People and roles</Link>} />
  if (result.state === 'unavailable') return <StageEmptyState art="noAccess" title={`${member.name} can’t open this page`} description="Their account does not have access to it right now." />
  return <>{children(result as Ready<V>)}</>
}

function PreviewToday({ api, termId, member, onSample }: Shared) {
  const [epoch, setEpoch] = useState(0)
  const outcome = usePreview(api, termId, member.membershipId, 'today', epoch)
  return <div className="today">
    <header className="today-head">
      <div><h1>Today</h1><p className="today-head__summary"><span>{summaryFor(outcome)}</span></p></div>
    </header>
    <div className="today-body" title={lockedHint}>
      <Gate outcome={outcome} member={member} onRetry={() => setEpoch(n => n + 1)} onSample={onSample}>{ready => {
        const sections = buildSections(ready.data.items, [], [])
        return <>
          <TodaySection title="Overdue" items={sections.overdue} illustrative />
          <TodaySection title="Needs their OK" items={sections.needsOk} illustrative />
          <TodaySection title="Incoming" items={sections.incoming} illustrative />
          <TodaySection title="Due this week" items={sections.week} illustrative />
          {sections.count === 0 ? <p className="view-as-note">Nothing needs {member.name} right now.</p> : null}
          <TodaySection title="Later" items={sections.later} illustrative collapsible />
          <TodaySection title="Waiting on others" items={sections.waiting} illustrative collapsible />
          {ready.data.hasMore ? <p className="today-more">Showing their first 50 items.</p> : null}
          <p className="view-as-note">Announcements and calendar dates are not part of this preview.</p>
        </>
      }}</Gate>
    </div>
  </div>
}

function summaryFor(outcome: ViewAsOutcome<MemberPreviewResult<'today'>> | null) {
  const today = formatDayLabel(new Date())
  if (!outcome?.ok || outcome.value.state !== 'ok') return today
  const count = buildSections(outcome.value.data.items, [], []).count
  return count === 0 ? `${today} · nothing needs them` : `${today} · ${count} ${count === 1 ? 'thing needs' : 'things need'} them`
}

const categoryLabels: Record<string, string> = {
  draft: 'Draft', active: 'In progress', needs_revision: 'Needs changes', approved: 'Approved', completed: 'Done', rejected: 'Not approved', cancelled: 'Cancelled',
}

function ownedItem(task: OwnedTask, now: Date): TodayItem {
  const late = task.overdue || dueState(task, now) === 'late'
  return {
    key: 'owned:' + task.id, kind: 'task', title: task.title, who: categoryLabels[task.category] ?? 'Task',
    when: relativeDue(task, now), late, href: `/tasks/${task.id}`, verb: 'Open', sortAt: 0,
  }
}

function PreviewWork({ api, termId, member, onSample, title }: Shared & { title: string }) {
  const [epoch, setEpoch] = useState(0)
  const today = usePreview(api, termId, member.membershipId, 'today', epoch)
  const work = usePreview(api, termId, member.membershipId, 'work', epoch)
  const retry = () => setEpoch(n => n + 1)
  return <div className="hub view-as">
    <PageHeading title={title} description={`This is what is on ${member.name}, read-only.`} />
    <p className="view-as-actions">This view is read-only. They can also <Locked>ask a committee</Locked> and <Locked>add a task</Locked> here.</p>
    <div title={lockedHint}>
      <Gate outcome={today} member={member} onRetry={retry} onSample={onSample}>{ready => {
        const now = new Date()
        const mine = ready.data.items.filter(row => row.lane === 'actionable').map(row => fromOverview(row, now)).sort((a, b) => a.sortAt - b.sortAt)
        const waiting = ready.data.items.filter(row => row.lane === 'waiting').map(row => fromOverview(row, now)).sort((a, b) => a.sortAt - b.sortAt)
        return <>
          <TodaySection title="On them" items={mine} illustrative />
          <TodaySection title="Waiting on others" items={waiting} illustrative collapsible />
          {!mine.length && !waiting.length ? <p className="view-as-note">Nothing assigned to {member.name} right now.</p> : null}
        </>
      }}</Gate>
      {today?.ok && today.value.state === 'ok' ? <Gate outcome={work} member={member} onRetry={retry} onSample={onSample}>{ready => {
        const now = new Date()
        const owned = ready.data.items.map(task => ownedItem(task, now))
        return owned.length
          ? <TodaySection title="Tasks they own" items={owned} illustrative>
            {ready.data.total > owned.length ? <p className="today-more">Showing {owned.length} of {ready.data.total}.</p> : null}
          </TodaySection>
          : <p className="view-as-note">{member.name} owns no tasks yet.</p>
      }}</Gate> : null}
    </div>
  </div>
}

function PreviewNotifications({ api, termId, member, onSample }: Shared) {
  const [epoch, setEpoch] = useState(0)
  const outcome = usePreview(api, termId, member.membershipId, 'notifications', epoch)
  return <div className="view-as">
    <PageHeading title="Notifications" description={outcome?.ok && outcome.value.state === 'ok' ? `${outcome.value.data.unread} unread` : undefined} />
    <Gate outcome={outcome} member={member} onRetry={() => setEpoch(n => n + 1)} onSample={onSample}>{ready => ready.data.items.length
      ? <ul className="view-as-list" title={lockedHint}>
        {ready.data.items.map(item => <li key={item.id} className="view-as-list__row">
          <span className="view-as-list__text">
            <span className="view-as-list__title">{item.label}</span>
            <span className="view-as-list__meta">
              <StatusPill state={item.read ? 'done' : 'pending'} label={item.read ? 'Read' : 'Unread'} />
              <span>{timeAgo(item.at)}</span>
            </span>
          </span>
        </li>)}
      </ul>
      : <StageEmptyState art="noAnnouncements" title="No notifications" description={`${member.name} has nothing here yet.`} />}
    </Gate>
  </div>
}
