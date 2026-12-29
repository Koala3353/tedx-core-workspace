import { isValidElement, useEffect, useState, type ComponentType, type ReactNode } from 'react'
import { basePath, stripBase } from '../lib/basePath'
import { announceUpdate, chunkLoaded, lazyExport, reloadOnceForMissingChunk } from '../lib/appUpdate'
import { Countdown } from '../components/Countdown'
import { createBrowserRouter, isRouteErrorResponse, Link, Navigate, redirect, useLocation, useNavigate, useRouteError, useRouteLoaderData, type RouteObject } from 'react-router'
import { reportError } from '../lib/errorReport'
import { readClientEnvironment, type ClientEnvironment } from '../lib/env'
import { PageHeading, Panel } from '../components/Page'
import { EmptyState, LoadingState } from '../components/FeedbackState'
import { ErrorPage, NotFoundPage as StageNotFound } from '../components/stage/states'
import type { FinanceApi } from '../features/finance/api'
import { openPalette } from '../features/palette/events'
import { AppShell } from './AppShell'
import { NoAccessPage } from './NoAccessPage'
import { canPreviewAsMember, isMemberPreviewPath, memberPreviewPath } from './memberPreviewAccess'
import { movedHref, navigationItems, tabSetFor, type NavigationCapability } from './navigation'
import { ShellServicesProvider } from './shellServices'
import { TodayPage } from '../features/today/Today'
import { BootScreen } from '../components/BrandLoader'
import { createAuthGateway, isGuest, type AuthGateway, type WorkspaceContext } from '../features/auth/gateway'
import { AccountPage, AuthRevalidator, CallbackPage, ProtectedShell } from '../features/auth/pages'
// Already in the first-load bundle through the shell (badge, hub card, account page),
// so these stay static imports.
const Notifications = lazyExport(() => import('../features/notifications/NotificationsPage'), 'Notifications')
import { forgetSession, hadSession, rememberSession, safeReturnPath, isDeliverablePath, isTaskPath, isAnnouncementPath } from '../features/auth/redirects'
import { calendarCallback } from '../features/integrations/calendar/api'
import { installRoutePrefetch, type Preload } from './prefetch'
import { clearReadCache, recentReads, restoreReads, setReadCacheOwner } from '../lib/readCache'
import { firstCheck } from '../features/auth/firstCheck'
import { checkBehind, forgetLastVisit, keepLastVisit, readLastVisit } from '../lib/lastVisit'
import { announcementsRead, comingUpRead, overviewRead, prefetchPageRead, type PageRead } from '../features/today/reads'
import { addDays, manilaDay, windowFor } from '../features/timeline/dates'
import { uuidPattern } from '../lib/uuid'
import { EmptyTasks } from '../components/illustrations'

/**
 * Route-level code splitting. Each feature page loads on first visit, inside its own
 * loading state. A failed chunk load means an old tab after a new deploy: the person is
 * opening this page right now, so reload once per build to pick up the current one. If that
 * was already tried, show the "new version" notice and let the route error page show.
 */
function lazyPage<C extends (props: never) => ReactNode>(load: () => Promise<C>): C & { preload: Preload } {
  // One download shared by prefetch and render. A failure is not cached, so the next try refetches.
  let loading: Promise<C> | undefined, ready: ComponentType<Record<string, unknown>> | undefined
  const keep = (component: C) => { if (typeof component === 'function') ready = component as unknown as ComponentType<Record<string, unknown>>; return component }
  const fetchPage = () => loading ??= load().then(keep).catch((error: unknown) => { loading = undefined; throw error })
  // The page appears the moment its code is in. React's own lazy() holds a page back for about 300 ms more.
  function LazyPage(props: Parameters<C>[0]) {
    const [Page, setPage] = useState(() => ready)
    const [failure, setFailure] = useState<{ error: unknown } | null>(null)
    useEffect(() => {
      if (Page) return
      let live = true
      fetchPage().then(component => {
        // An old tab can load a newer chunk whose export moved: treat a missing component like a missing chunk.
        if (typeof component !== 'function' && (typeof component !== 'object' || component === null)) throw new Error('Page chunk is out of date')
        chunkLoaded()
        if (live) setPage(() => component as unknown as ComponentType<Record<string, unknown>>)
      }).catch((error: unknown) => {
        if (!live || reloadOnceForMissingChunk()) return
        announceUpdate()
        setFailure({ error })
      })
      return () => { live = false }
    }, [Page])
    if (failure) throw failure.error
    return Page ? <Page {...(props as Record<string, unknown>)} /> : <LoadingState />
  }
  return Object.assign(LazyPage, { preload: fetchPage }) as unknown as C & { preload: Preload }
}

const LoginPage = lazyPage(() => import('../features/auth/LoginPage').then(m => m.LoginPage))
const SampleToday = lazyPage(() => import('./MemberPreview').then(m => m.SampleToday))
// The hubs and Team setup were first-load code; they now load on first visit like other pages.
const CommitteeTasksHub = lazyPage(() => import('./hubs/Hubs').then(m => m.CommitteeTasksHub))
const EventHub = lazyPage(() => import('./hubs/Hubs').then(m => m.EventHub))
const PeopleHub = lazyPage(() => import('./hubs/Hubs').then(m => m.PeopleHub))
const SpeakersHub = lazyPage(() => import('./hubs/Hubs').then(m => m.SpeakersHub))
const CommitteesHub = lazyPage(() => import('./hubs/Hubs').then(m => m.CommitteesHub))
const FilesPage = lazyPage(() => import('./hubs/Hubs').then(m => m.FilesPage))
const SetupStrip = lazyPage(() => import('./hubs/Hubs').then(m => m.SetupStrip))
const HelpHub = lazyPage(() => import('./hubs/Hubs').then(m => m.HelpHub))
const ApproveHub = lazyPage(() => import('./hubs/Hubs').then(m => m.ApproveHub))
const ScheduleHub = lazyPage(() => import('./hubs/Hubs').then(m => m.ScheduleHub))
const WaitingForYou = lazyPage(() => import('../features/approve/WaitingForYou').then(m => m.WaitingForYou))
const CommitteesStatus = lazyPage(() => import('../features/committees-overview/CommitteesStatus').then(m => m.CommitteesStatus))
const GuestPreviewPage = lazyPage(() => import('./views/GuestPreview').then(m => m.GuestPreviewPage))
const TeamSetupPage = lazyPage(() => import('../features/team-setup/TeamSetupPage').then(m => m.TeamSetupPage))
// Mirrors teamSetupCapabilities in TeamSetupPage.tsx (kept here so the loader gate doesn't pull that page
// into the entry chunk). The page re-checks with its own copy, and the server enforces both.
const teamSetupCapabilities = ['roles.manage', 'admin.configure'] as const

const ViewAsPage = lazyPage(() => import('../features/view-as/ViewAsPage').then(m => m.ViewAsPage))
const ArchivePage = lazyPage(() => import('../features/admin/turnover/ArchivePage').then(m => m.ArchivePage))
const TurnoverPage = lazyPage(() => import('../features/admin/turnover/TurnoverPage').then(m => m.TurnoverPage))
const DriveCallback = lazyPage(() => import('../features/integrations/drive/DriveSource').then(m => m.DriveCallback))
const Announcements = lazyPage(() => import('../features/announcements/Reader').then(m => m.Announcements))
const AnnouncementDetail = lazyPage(() => import('../features/announcements/Reader').then(m => m.AnnouncementDetail))
const ContextAnnouncements = lazyPage(() => import('../features/announcements/Reader').then(m => m.ContextAnnouncements))
const AnnouncementPublisher = lazyPage(() => import('../features/announcements/Publisher').then(m => m.AnnouncementPublisher))
const ProcessPage = lazyPage(() => import('../features/admin/process/ProcessPage').then(m => m.ProcessPage))
const CurrentPhase = lazyPage(() => import('../features/admin/process/ProcessPage').then(m => m.CurrentPhase))
const Search = lazyPage(() => import('../features/search/Search').then(m => m.Search))
const Reports = lazyPage(() => import('../features/reports/Reports').then(m => m.Reports))
const CsvPreparation = lazyPage(() => import('../features/imports/CsvPreparation').then(m => m.CsvPreparation))
const VisibilityPage = lazyPage(() => import('../features/admin/visibility/VisibilityPage').then(m => m.VisibilityPage))
const LayoutsPage = lazyPage(() => import('../features/admin/layouts/LayoutsPage').then(m => m.LayoutsPage))
const ConfigurationPage = lazyPage(() => import('../features/admin/config/ConfigurationPage').then(m => m.ConfigurationPage))
const DataPage = lazyPage(() => import('../features/admin/data/DataPage').then(m => m.DataPage))
const AccessPage = lazyPage(() => import('../features/admin/access/Access').then(m => m.AccessPage))
const OrganizationPage = lazyPage(() => import('../features/admin/organization/Organization').then(m => m.OrganizationPage))
const ResourcesPage = lazyPage(() => import('../features/resources/Resources').then(m => m.ResourcesPage))
const CalendarPage = lazyPage(() => import('../features/calendar/Calendar').then(m => m.CalendarPage))
const InventoryPage = lazyPage(() => import('../features/inventory/InventoryPage').then(m => m.InventoryPage))
const GrowthPage = lazyPage(() => import('../features/growth/GrowthPage').then(m => m.GrowthPage))
const EvaluationsPage = lazyPage(() => import('../features/evaluations/EvaluationsPage').then(m => m.EvaluationsPage))
const PublicityDesk = lazyPage(() => import('../features/publicity/Publicity').then(m => m.PublicityDesk))
const PublicityPage = lazyPage(() => import('../features/publicity/Publicity').then(m => m.PublicityPage))
const FinanceReviewPage = lazyPage(() => import('../features/finance/FinanceReview').then(m => m.FinanceReviewPage))
const FinanceReviewQueue = lazyPage(() => import('../features/finance/FinanceReview').then(m => m.FinanceReviewQueue))
const FinanceCasePage = lazyPage(() => import('../features/finance/FinanceCasePage').then(m => m.FinanceCasePage))
const FinanceDesk = lazyPage(() => import('../features/finance/FinanceDesk').then(m => m.FinanceDesk))
const ReviewInbox = lazyPage(() => import('../features/approvals/ReviewInbox').then(m => m.ReviewInbox))
// The request review page lives in features/requests (round 10: compact summary, one decision area).
const ReviewPage = lazyPage(() => import('../features/requests/RequestReview').then(m => m.RequestReviewPage))
const NewRequestPage = lazyPage(() => import('../features/requests/RequestPages').then(m => m.NewRequestPage))
const MyRequestsPage = lazyPage(() => import('../features/requests/RequestPages').then(m => m.MyRequestsPage))
const RequestDetailPage = lazyPage(() => import('../features/requests/RequestPages').then(m => m.RequestDetailPage))
const FormPreviewPage = lazyPage(() => import('../features/forms/FormPreviewPage').then(m => m.FormPreviewPage))
const CatalogPage = lazyPage(() => import('../features/requests/catalog/CatalogPage').then(m => m.CatalogPage))
const HandoffPage = lazyPage(() => import('../features/handoffs/HandoffScreens').then(m => m.HandoffPage))
const HandoffsPage = lazyPage(() => import('../features/handoffs/HandoffScreens').then(m => m.HandoffsPage))
const TemplatesPage = lazyPage(() => import('../features/templates/Templates').then(m => m.TemplatesPage))
const MeetingNotesPage = lazyPage(() => import('../features/meeting-notes/MeetingNotes').then(m => m.MeetingNotesPage))
const FreeTimePage = lazyPage(() => import('../features/free-time/FreeTime').then(m => m.FreeTimePage))
const TimelinePage = lazyPage(() => import('../features/timeline/TimelinePage').then(m => m.TimelinePage))
const WorkingTogetherPage = lazyPage(() => import('../features/synergies/WorkingTogetherPage').then(m => m.WorkingTogetherPage))
const AgreementPage = lazyPage(() => import('../features/synergies/AgreementPage').then(m => m.AgreementPage))
const Overview = lazyPage(() => import('../features/overview/Overview').then(m => m.Overview))
const WarRoomPage = lazyPage(() => import('../features/war-room/WarRoomPage').then(m => m.WarRoomPage))
const FeatureRequestPage = lazyPage(() => import('../features/feature-requests/FeatureRequestPage').then(m => m.FeatureRequestPage))
const DeveloperPortal = lazyPage(() => import('../features/developer-portal/DeveloperPortal').then(m => m.DeveloperPortal))
const FeatureRequestDetail = lazyPage(() => import('../features/feature-requests/FeatureRequestDetail').then(m => m.FeatureRequestDetail))
const WhoToAskPage = lazyPage(() => import('../features/who-to-ask/WhoToAskPage').then(m => m.WhoToAskPage))
const CommitteeIndexPage = lazyPage(() => import('../features/committee-pages/CommitteePages').then(m => m.CommitteeIndexPage))
const CommitteeOnePage = lazyPage(() => import('../features/committee-pages/CommitteePages').then(m => m.CommitteePage))
const MyPartPage = lazyPage(() => import('../features/speaker-portal/MyPartPage').then(m => m.MyPartPage))
const TalentDashboardPage = lazyPage(() => import('../features/talent/TalentDashboard').then(m => m.TalentDashboardPage))
const SpeakerTrackerPage = lazyPage(() => import('../features/speaker-portal/SpeakerTrackerPage').then(m => m.SpeakerTrackerPage))
const ProgressPage = lazyPage(() => import('../features/progress/ProgressPage').then(m => m.ProgressPage))
const SharedProgressPage = lazyPage(() => import('../features/progress/SharedProgressPage').then(m => m.SharedProgressPage))
const NominationsPage = lazyPage(() => import('../features/nominations/NominationsPage').then(m => m.NominationsPage))
const ContestBoardPage = lazyPage(() => import('../features/event-boards/EventBoard').then(m => m.ContestBoardPage))
const TedifyBoardPage = lazyPage(() => import('../features/event-boards/EventBoard').then(m => m.TedifyBoardPage))
const RunOfShowPage = lazyPage(() => import('../features/run-of-show/RunOfShowPage').then(m => m.RunOfShowPage))
const EventQrPage = lazyPage(() => import('../features/event-qr/EventQrPage').then(m => m.EventQrPage))
const CrewCheckInPage = lazyPage(() => import('../features/event-qr/CrewCheckInPage').then(m => m.CrewCheckInPage))
const CommitteePage = lazyPage(() => import('../features/committee/CommitteePage').then(m => m.CommitteePage))
const TaskDetail = lazyPage(() => import('../features/tasks/TaskDetail').then(m => m.TaskDetail))
const TasksPage = lazyPage(() => import('../features/tasks/TasksPage').then(m => m.TasksPage))
const RedeemPage = lazyPage(() => import('../features/guests/pages').then(m => m.RedeemPage))
const SharedWork = lazyPage(() => import('../features/guests/pages').then(m => m.SharedWork))
const SponsorPage = lazyPage(() => import('../features/guests/pages').then(m => m.SponsorPage))
const DeliverablesRoute = lazyPage(() => import('../features/deliverables/DeliverablesPage').then(m => m.DeliverablesRoute))
const DeliverablePage = lazyPage(() => import('../features/deliverables/DeliverablePage').then(m => m.DeliverablePage))
const DirectoryPage = lazyPage(() => import('../features/people/pages').then(m => m.DirectoryPage))
const CalendarSyncCallback = lazyPage(() => import('../features/integrations/calendar/CalendarSync').then(m => m.CalendarSyncCallback))

// Link intent (hover, focus, touch) warms the page a link opens. Paths are app paths; /preview/* is dev only.
const prefetchRules: ReadonlyArray<readonly [RegExp, Preload]> = [
  [/^\/(?:event|people|speakers|committees|files|help|approve|committee\/tasks)\/?$/, ApproveHub.preload],
  [/^\/calendar\/?$/, CalendarPage.preload],
  [/^\/tasks\/?$/, TasksPage.preload],
  [/^\/tasks\/[^/]+\/?$/, TaskDetail.preload],
  [/^\/deliverables\/?$/, DeliverablesRoute.preload],
  [/^\/deliverables\/[^/]+\/?$/, DeliverablePage.preload],
  [/^\/working-together\/timeline\/?$/, TimelinePage.preload],
  [/^\/working-together\/handoffs/, HandoffsPage.preload],
  [/^\/working-together\/?$/, WorkingTogetherPage.preload],
  [/^\/announcements\/?$/, Announcements.preload],
  [/^\/announcements\/(?!new)[^/]+\/?$/, AnnouncementDetail.preload],
  [/^\/requests\/?$/, CatalogPage.preload],
  [/^\/requests\/mine\/?$/, MyRequestsPage.preload],
  [/^\/search\/?$/, Search.preload],
  [/^\/reports\/?$/, Reports.preload],
  [/^\/resources\/?$/, ResourcesPage.preload],
  [/^\/committee\/?$/, CommitteePage.preload],
  [/^\/team\/committees\/[^/]+\/?$/, CommitteeOnePage.preload],
  [/^\/publicity\/?$/, PublicityDesk.preload],
  [/^\/finance\/?$/, FinanceDesk.preload],
  [/^\/inventory/, InventoryPage.preload],
  [/^\/mentoring\/?$/, GrowthPage.preload],
  [/^\/prism/, EvaluationsPage.preload],
  [/^\/my-part/, MyPartPage.preload],
  [/^\/shared\/?$/, SharedWork.preload],
  [/^\/overview\/?$/, Overview.preload],
  [/^\/team\/setup\/?$/, TeamSetupPage.preload],
  [/^\/team\/ask\/?$/, WhoToAskPage.preload],
  [/^\/event\/(?:online-contest|tedify)\/?$/, ContestBoardPage.preload],
  [/^\/event\/run-of-show\/?$/, RunOfShowPage.preload],
  [/^\/event\/qr\/?$/, EventQrPage.preload],
  [/^\/admin\/?$/, OrganizationPage.preload],
  [/^\/admin\/config/, ConfigurationPage.preload],
  [/^\/admin\/data\/?$/, DataPage.preload],
  [/^\/admin\/access\/?$/, AccessPage.preload],
  [/^\/admin\/imports\/?$/, CsvPreparation.preload],
  [/^\/admin\/process\/?$/, ProcessPage.preload],
  [/^\/admin\/layouts\/?$/, LayoutsPage.preload],
  [/^\/admin\/visibility\/?$/, VisibilityPage.preload],
  [/^\/announcements\/(?:new|[^/]+\/edit)\/?$/, AnnouncementPublisher.preload],
]

/** Starts downloading the page a navigation opens, alongside its access check instead of after it. */
function warmRoute(path: string) {
  const preload = prefetchRules.find(([pattern]) => pattern.test(path))?.[1]
  if (preload) preload().catch(() => undefined)
}

/** The pages inside a route's element (some sit in a wrapper or beside a strip of links). */
function pagesIn(node: ReactNode): Preload[] {
  if (Array.isArray(node)) return node.flatMap(pagesIn)
  if (!isValidElement<{ children?: ReactNode }>(node)) return []
  const preload = (node.type as { preload?: Preload }).preload
  return [...(preload ? [preload] : []), ...pagesIn(node.props.children)]
}
/**
 * A route opens once its page's code is here, so the current page and the loader (PageLoader) stay up
 * until there is something to show. A failed download is left to lazyPage, which knows how to recover.
 */
function openWhenReady(routes: RouteObject[]): RouteObject[] {
  return routes.map(route => {
    if (route.children) return { ...route, children: openWhenReady(route.children) }
    const pages = pagesIn(route.element)
    if (!pages.length || route.loader) return route
    return { ...route, loader: () => Promise.all(pages.map(load => load())).then(() => null, () => null), shouldRevalidate: () => false } as RouteObject
  })
}

/** A committee's page with its links and dates, so it opens in one piece. A slow read never holds it back for long. */
function readCommittee(code: string): Promise<unknown> {
  const scope = intentScope, api = scope?.gateway.committeePages
  if (!scope || !api || isGuest(scope.context)) return Promise.resolve()
  const { termId } = scope.context
  return import('../features/committee-pages/CommitteePages').then(m => m.readCommitteePage(api, termId, code)).catch(() => undefined)
}
const atMost = (work: Promise<unknown>, ms: number) => Promise.race([work, new Promise(resolve => window.setTimeout(resolve, ms))])

// Who is signed in and with which API, for link-intent data prefetch. Set by the workspace loader.
let intentScope: { gateway: AuthGateway; context: WorkspaceContext } | null = null

/** The first reads of the busiest pages, with the same names and arguments the pages themselves use. */
function pageReads(gateway: AuthGateway, termId: string, path: string): PageRead<unknown>[] {
  const { overview, calendar, announcements, tasks, people, whoToAsk } = gateway
  const reads: PageRead<unknown>[] = []
  if (overview && ['/', '/approve', '/committee'].includes(path)) reads.push(overviewRead(overview, termId))
  if (calendar && (path === '/' || path === '/event')) reads.push(comingUpRead(calendar, termId))
  if (announcements && path === '/') reads.push(announcementsRead(announcements, termId))
  if (calendar && path === '/calendar') {
    const { start, end } = windowFor(manilaDay(new Date().toISOString()), 'month'), to = addDays(end, 1)
    reads.push({ name: 'calendar.read', args: [termId, start, to, null, 1], load: () => calendar.read(termId, start, to, null, 1) })
  }
  if (tasks?.list && path === '/tasks') reads.push({ name: 'task.list', args: [termId, 1, 'assigned', {}], load: () => tasks.list!(termId, 1, 'assigned', {}) })
  if (whoToAsk?.board && ['/committees', '/people', '/help'].includes(path)) reads.push({ name: 'committees.board', args: [termId], load: () => whoToAsk.board!(termId) })
  if (people && path === '/people') reads.push({ name: 'people.read', args: [termId], load: () => people.read(termId) })
  return reads
}

/**
 * Opening the app: the access check and the page's own reads used to run one after the other. The
 * term this browser last opened (an id, no personal data) lets both start together. The server
 * checks access on each read, the results are only used once the access check says yes for the same
 * term, and a wrong guess costs one refused read. Identical requests share one trip (requestDedupe).
 */
const lastTermKey = 'tedx-last-term'
function rememberTerm(termId: string) { try { if (localStorage.getItem(lastTermKey) !== termId) localStorage.setItem(lastTermKey, termId) } catch { /* Storage optional. */ } }
function forgetTerm() { try { localStorage.removeItem(lastTermKey) } catch { /* Storage optional. */ } }
function startEarlyReads(gateway: AuthGateway, path: string) {
  let term: string | null = null
  try { term = localStorage.getItem(lastTermKey) } catch { /* Storage optional. */ }
  if (!term || !uuidPattern.test(term) || !hadSession()) return
  const early: (() => Promise<unknown> | undefined)[] = pageReads(gateway, term, path).map(read => read.load)
  // Today's smaller parts, which would otherwise be a second round after the first.
  if (path === '/') early.push(() => gateway.tasks?.myUnits?.(term), () => gateway.overview?.layouts?.read(term), () => gateway.committeePages?.readMyLinks(term, 4))
  for (const load of early) { try { load()?.catch(() => undefined) } catch { /* Optional. */ } }
}

/** Link intent (pointer rests, finger lands) on a page whose first reads are known: start them. */
function prefetchPageData(path: string) {
  const scope = intentScope
  if (!scope || isGuest(scope.context)) return
  const { gateway, context: { termId } } = scope
  for (const read of pageReads(gateway, termId, path)) prefetchPageRead(read)
  const committee = /^\/team\/committees\/([^/]+)\/?$/.exec(path)
  if (committee) void readCommittee(decodeURIComponent(committee[1]))
  const task = /^\/tasks\/([0-9a-f-]{36})\/?$/i.exec(path)
  // Read through the gateway's shared task cache, so the record check and the page reuse it.
  if (task && gateway.tasks?.detail) void gateway.tasks.detail(task[1]).catch(() => undefined)
}

const ownerOf = (context: WorkspaceContext) => isGuest(context) ? `g:${context.guestAccessId}:${context.termId}` : `m:${context.memberId}:${context.termMembershipId}:${context.termId}`

function FoundationPage({ environment }: { environment: ClientEnvironment }) {
  return (
    <>
      <PageHeading title="Overview" description="Your work and the people you work with." />
      <Countdown variant="overview" />
      <div className="overview-layout">
      <Panel title={environment.state === 'not_configured' ? 'Setup needed' : 'Connected'}>
        {environment.state === 'not_configured' ? (
          <>
            <p>The workspace isn't connected to Supabase yet. You can keep setting up locally without signing in.</p>
            <ul>{environment.issues.map((issue) => <li key={issue}>{issue}</li>)}</ul>
          </>
        ) : (
          <p>The public settings look right, but this preview doesn't sign in or load data.</p>
        )}
        <p className="muted">No real records are loaded here.</p>
      </Panel>
      <Panel title="Find your next step">
        <p className="muted">Look around while setup is in progress.</p>
        <ul className="resource-links">
          <li><Link to="/deliverables">Deliverables<span>What the event needs and who owns it</span></Link></li>
          <li><Link to="/working-together">Requests between committees<span>What committees asked of each other, and handovers</span></Link></li>
          <li><Link to="/resources">Resources and start here<span>Process guides and who to ask</span></Link></li>
        </ul>
      </Panel>
      </div>
      <EmptyState illustration={<EmptyTasks />} title="Your work will appear here" description="Your next steps show up here after you sign in and someone gives you work." />
    </>
  )
}

/** Sends a page's render or loader error to the owner's bug report (not 4xx responses such as not found). */
function ReportRouteError() {
  const error = useRouteError()
  useEffect(() => { if (!isRouteErrorResponse(error)) reportError('render', error) }, [error])
  return null
}

/** Short code for the error page and the developer message: "/tasks/0b7…" gives "E-TASKS-LOAD". */
function errorCode(path: string): string {
  const area = path.split('/').filter(Boolean)[0]?.replace(/[^a-z-]/gi, '').toUpperCase()
  return `E-${area || 'TODAY'}-LOAD`
}

/**
 * Page errors inside the signed-in shell, so the header and the bottom bar stay and there is
 * always a way out. Try again re-opens the same address (that resets the error and reruns the
 * page's data load); a 404 response shows the not-found stage.
 */
const retriesByPath = new Map<string, number>()
function ShellRouteError() {
  const error = useRouteError()
  const location = useLocation()
  const navigate = useNavigate()
  useEffect(() => { if (!isRouteErrorResponse(error)) reportError('render', error) }, [error])
  if (isRouteErrorResponse(error) && error.status === 404) return <StageNotFound address={location.pathname} onSearch={() => openPalette()} />
  // A retry re-mounts this page when it fails again; the count keeps "Tried once more…" on screen.
  return <ErrorPage error={error} code={errorCode(location.pathname)} doing={`Opening ${location.pathname}`} tries={retriesByPath.get(location.pathname) ?? 0}
    onRetry={async () => {
      retriesByPath.set(location.pathname, (retriesByPath.get(location.pathname) ?? 0) + 1)
      await navigate({ pathname: location.pathname, search: location.search, hash: location.hash }, { replace: true })
    }} />
}

/** Unknown addresses inside the signed-in workspace: the 404 stage, inside the shell. */
function ShellNotFound() {
  const location = useLocation()
  return <StageNotFound address={location.pathname} onSearch={() => openPalette()} />
}

const noAnswer = 'The workspace did not answer in time'

/**
 * Errors before the shell exists (the sign-in check itself failed). No shell to keep, so a plain page.
 * "Message the developer" opens an email here: the Request a feature page needs the workspace.
 */
function RouteErrorPage() {
  const error = useRouteError()
  return (
    <main className="standalone-page standalone-page--error">
      <ReportRouteError />
      {isRouteErrorResponse(error) && error.status === 404 ? <StageNotFound address={window.location.pathname} />
        : <ErrorPage error={error} {...(error instanceof Error && error.message === noAnswer ? { title: "The workspace didn't answer.", body: 'You are still signed in and your work is safe. Check your connection, and then try again.' } : {})} code="E-START-LOAD" doing="Opening the workspace" onRetry={() => window.location.reload()} />}
    </main>
  )
}

/** Development only: a page that always fails, to look at the error page (/__error-preview). */
function ErrorPreview(): ReactNode {
  throw new Error('Preview of the error page (development only)')
}

/** Client-side redirect that keeps the query string, for renamed workspace addresses. */
function MovedPage({ to }: { to: string }) {
  const { search, hash } = useLocation()
  return <Navigate replace to={{ pathname: to, search, hash }} />
}

/**
 * Round 10 declutter: a page that became a view of another page sends people there (see movedHref
 * in navigation.ts), keeping the query string. Pages members still use from their own tabs only
 * move for heads, so for members this renders the page as before.
 */
function MovedToView({ children }: { children?: ReactNode }) {
  const { pathname, search, hash } = useLocation()
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const set = !context || isGuest(context) ? 'member' : tabSetFor({ audience: 'core', capabilities: context.capabilities as NavigationCapability[] })
  // PMs who lead no committee have no committee overview of their own, so /team opens everyone's instead.
  const lead = !!context?.capabilities.includes('committee.manage')
  const moved = movedHref(stripBase(pathname), search, set)
  const to = moved?.startsWith('/committee') && !moved.startsWith('/committee/') && !moved.startsWith('/committees') && !lead
    ? (context?.capabilities.includes('admin.configure') ? '/committees' : '/people') : moved
  return to ? <Navigate replace to={to + hash} /> : <>{children}</>
}

/** Committee tasks > Talent Management (members of that committee and PMs). */
function TalentRoute({ api, tasks }: { api: NonNullable<AuthGateway['speakerPortal']>; tasks: NonNullable<AuthGateway['tasks']> }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  return <TalentDashboardPage key={context.termId} api={api} tasks={tasks} termId={context.termId} />
}

/** Committee tasks > Templates. The hub shows this tab to heads and PMs, and the server checks again. */
function TemplatesRoute({ gateway }: { gateway: AuthGateway }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  return context && gateway.templates && gateway.tasks ? <TemplatesPage key={context.termId} api={gateway.templates} tasks={gateway.tasks} freeTime={gateway.freeTime} termId={context.termId} /> : null
}
/** Notes for one meeting, opened from its calendar event. */
function NotesRoute({ gateway }: { gateway: AuthGateway }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  return context && !isGuest(context) && gateway.meetingNotes && gateway.calendar && gateway.tasks ? <MeetingNotesPage api={gateway.meetingNotes} calendar={gateway.calendar} tasks={gateway.tasks} termId={context.termId} /> : <Unavailable title="Meeting notes" />
}

/** Calendar (/calendar): the month, the agenda and the Gantt chart. */
function SchedulePage({ gateway }: { gateway: AuthGateway }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const guest = !context || isGuest(context)
  const timeline = !guest ? gateway.timeline : undefined, freeTime = !guest ? gateway.freeTime : undefined
  return <ScheduleHub
    month={() => gateway.calendar ? <CalendarPage api={gateway.calendar} /> : <Unavailable title="Calendar" />}
    agenda={timeline ? () => <TimelinePage api={timeline} lockedView={{ timeline: 'list', param: 'agenda' }} /> : undefined}
    gantt={timeline ? () => <TimelinePage api={timeline} lockedView={{ timeline: 'gantt', param: 'gantt' }} /> : undefined}
    free={freeTime && context ? () => <FreeTimePage api={freeTime} termId={context.termId} leads={context.capabilities.some(c => c === 'committee.manage' || c === 'admin.configure' || c === 'roles.manage')} /> : undefined} />
}

/** Budget: reviewers come here to review, so their queue leads; everyone else starts with their own plans. */
function FinanceRoute({ api, reviews }: { api: FinanceApi; reviews: ReactNode }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  // Reviewers: the queue sits under the page title, not above it.
  return context?.capabilities.includes('finance.review') ? <FinanceDesk api={api} lead={reviews} /> : <><FinanceDesk api={api} />{reviews}</>
}

function Unavailable({ title, description = 'Check your connection and try again.' }: { title: string; description?: string }) {
  return <><PageHeading title={title} /><EmptyState title="This page can't load right now" description={description} action={<Link className="button button--secondary" to="/">Back to Today</Link>} /></>
}

// Presentation gate only, so members without authority never see an admin shell.
// Every admin RPC still enforces authority on the server. Announcement
// publishing authority is checked by that page's own API.
function adminCapabilities(path: string): string[] | null {
  if (path === '/admin') return ['admin.configure']
  if (path === '/admin/access' || path === '/admin/imports') return ['admin.configure', 'roles.manage']
  if (/^\/admin\/(?:config|process|layouts|visibility)(?:\/|$)/.test(path)) return ['admin.configure', 'committee.manage']
  if (path === '/team/setup' || path === '/committees') return [...teamSetupCapabilities]
  return null
}

// Areas declared below as explicit routes; navigation items must not add a second route for them.
const explicitAreas = new Set(['/calendar', '/help', '/shared', '/search', '/reports', '/publicity', '/finance', '/prism', '/mentoring', '/committee', '/committee/tasks', '/committees', '/approve', '/files', '/speakers', '/people', '/event', '/announcements', '/my-part', '/my-part/info', '/developer'])

// Search-param-only changes on the same page (filters, pagination, views) keep the
// workspace context. A different `term` changes the context, so it still reloads.
function shouldRevalidateWorkspace({ currentUrl, nextUrl }: { currentUrl: URL; nextUrl: URL }): boolean {
  return !(currentUrl.pathname === nextUrl.pathname && currentUrl.search !== nextUrl.search
    && currentUrl.searchParams.get('term') === nextUrl.searchParams.get('term'))
}

export function createAppRoutes(environment: ClientEnvironment, gateway: AuthGateway = createAuthGateway(environment, window.location.origin)): RouteObject[] {
  let lastContext: WorkspaceContext | null = null
  // Instant reopen (lastVisit.ts): only the very first load of this tab may start from it.
  let firstOpen = true
  const keep = () => {
    if (document.visibilityState === 'hidden' && lastContext && !isGuest(lastContext) && hadSession()) keepLastVisit({ context: lastContext, owner: ownerOf(lastContext), reads: recentReads() }, import.meta.url)
  }
  document.addEventListener('visibilitychange', keep)
  return [
    { element: <ShellServicesProvider gateway={gateway}><AuthRevalidator gateway={gateway} /></ShellServicesProvider>, errorElement: <RouteErrorPage />, hydrateFallbackElement: <BootScreen />, children: [
      { path: '/login', loader: async ({ request }) => {
        const returnTo=safeReturnPath(new URL(request.url).searchParams.get('returnTo'))
        const result = await gateway.readContext(request.signal,new URL(returnTo,request.url).searchParams.get('term')??undefined)
        // Someone else may sign in here next, so nothing of the last person's stays for their first page.
        if (result.state !== 'authorized' && result.state !== 'error') forgetLastVisit()
        window.__tedxBoot?.reach?.(2)
        const returnPath=new URL(returnTo,request.url).pathname
        return result.state === 'authorized' ? redirect(isGuest(result)&&!isDeliverablePath(returnPath)&&!isTaskPath(returnPath)&&!isAnnouncementPath(returnPath)&&!navigationItems.some(item=>item.href===returnPath&&item.audiences.includes('guest'))?'/my-part':returnTo) : result
      }, element: <LoginPage gateway={gateway} /> },
      { path: '/auth/callback', element: <CallbackPage gateway={gateway} /> },
      ...(gateway.files?.drive ? [{path:'/integrations/drive/callback',element:<DriveCallback api={gateway.files.drive}/>}]:[]),
      ...(gateway.calendar?.sync ? [{path:calendarCallback,element:<CalendarSyncCallback api={gateway.calendar.sync}/>}]:[]),
      // The adviser's read-only project progress (token after #). No sign-in.
      { path: '/adviser', element: <SharedProgressPage api={gateway.progress} /> },
      { path: '/guest/redeem', loader:({request})=>{forgetLastVisit();return gateway.readContext(request.signal)}, element: <RedeemPage gateway={gateway} /> },
      ...(import.meta.env.DEV ? [{ path: '/preview', element: <AppShell />, children: [
        { index: true, element: <FoundationPage environment={environment} /> },
        // Development only: the new surfaces with sample data, without signing in.
        { path: 'today', element: <SampleToday /> },
      ] }] : []),
      { id:'workspace', path: '/', element: <ProtectedShell notifications={gateway.notifications} gateway={gateway}/>, loader: async ({ request }) => {
        const term=new URL(request.url).searchParams.get('term')??undefined
        const pagePath=stripBase(new URL(request.url).pathname)
        warmRoute(pagePath)
        // The page's data leaves with the tap too, instead of after its code has arrived.
        prefetchPageData(pagePath)
        // Speed: page moves, tab returns and the refresh after a save reuse an access check from the
        // last two minutes (same signed-in user and term, not expired). The background checker
        // forces a full check every few minutes and on any sign-in change (forceNextAccessCheck).
        // Every page RPC still checks access on the server, so reuse only affects what is shown.
        // First open: the page's reads leave right behind the access check instead of waiting for it.
        const last = firstOpen && !term && hadSession() ? readLastVisit<WorkspaceContext>(import.meta.url) : null
        firstOpen = false
        if (last) {
          setReadCacheOwner(last.owner)
          restoreReads(last.reads)
          // The real access check leaves now; when it answers, this loader runs again with its result.
          checkBehind(gateway.readContext())
        }
        let result = last ? { ...last.context, expiresAt: new Date(Date.now() + 300_000).toISOString() } : lastContext ? await gateway.readContext(request.signal, term, { maxAgeMs: 120_000 })
          : await firstCheck(() => gateway.readContext(request.signal, term, term ? undefined : { onSent: () => startEarlyReads(gateway, pagePath) }))
        window.__tedxBoot?.reach?.(2)
        // A check that failed or timed out (weak signal, waking tab) keeps the person on the page
        // with the access they already had. Every page RPC still checks access on the server.
        if (result.state === 'error' && lastContext && (!term || lastContext.termId === term) && Date.parse(lastContext.expiresAt) > Date.now()) result = lastContext
        if (result.state === 'authorized') {
          lastContext = result
          setReadCacheOwner(ownerOf(result))
          intentScope = { gateway, context: result }
          rememberSession()
          if (!term && !isGuest(result)) rememberTerm(result.termId)
          const path=stripBase(new URL(request.url).pathname)
          if(isGuest(result) && !isDeliverablePath(path) && !isTaskPath(path) && !isAnnouncementPath(path) && !navigationItems.some(item=>item.href===path && item.audiences.includes('guest')))return redirect('/my-part')
          // Gated pages say who they are for instead of silently opening Today (a pasted link shouldn't look broken).
          const noAccess=()=>redirect('/no-access?from='+encodeURIComponent(path))
          // Guests have one list: tasks and deliverables shared with them sit on My part (deep links still open).
          if(isGuest(result) && (path==='/tasks' || path==='/shared'))return redirect('/my-part')
          if (isMemberPreviewPath(path) && !canPreviewAsMember(result)) return noAccess()
          if(path==='/guests' && isGuest(result))return redirect('/my-part')
          const adminNeeds=adminCapabilities(path)
          if(adminNeeds && !adminNeeds.some(capability=>result.capabilities.includes(capability)))return noAccess()
          // Data needs both: the page itself refuses anyone without Admin and Roles and access.
          if(path==='/admin/data' && !(['admin.configure','roles.manage'] as const).every(capability=>result.capabilities.includes(capability)))return noAccess()
          return result
        }
        const url = new URL(request.url), appUrlPath = stripBase(url.pathname)
        const retained=/^\/(?:deliverables|tasks)\/([0-9a-f-]{36})\/?$/i.exec(appUrlPath)
        if(retained&&gateway.turnover){
          const current=await gateway.readContext(request.signal)
          if(current.state==='authorized'&&!isGuest(current)){
            try{if(await gateway.turnover.record(current.termId,retained[1])){const{archivePath}=await import('../features/admin/turnover/ArchivePage');return redirect(archivePath(current.termId,retained[1]))}}catch{/* The original denied result remains authoritative. */}
          }
        }
        // Nobody answered while the app was opening. That is a connection problem and says nothing about the
        // person's access, so they get an error with Try again and not the sign-in page.
        if (result.state === 'error' && !lastContext && hadSession()) throw new Error(noAnswer)
        // Only say a session ended when this browser actually had one; first visits get no notice.
        const reason = result.state === 'denied' ? 'denied' : result.state === 'signed_out' && hadSession() ? 'expired' : null
        lastContext = null
        intentScope = null
        clearReadCache()
        // A lost connection says nothing about access, so what was kept stays for the next open.
        if (result.state !== 'error') forgetLastVisit()
        if (result.state === 'signed_out') { forgetSession(); forgetTerm() }
        return redirect(`/login?${reason ? `reason=${reason}&` : ''}returnTo=${encodeURIComponent(safeReturnPath(appUrlPath+url.search))}`)
      // Page RPCs recheck scope themselves. Explicit focus/expiry checks and path changes still revalidate.
      }, shouldRevalidate: shouldRevalidateWorkspace, children: openWhenReady([
      // One pathless layer so any page error renders inside the shell (header and bottom bar stay).
      { errorElement: <ShellRouteError />, children: [
      {path:memberPreviewPath.slice(1)+'/*',element:<ViewAsPage api={gateway.viewAs}/>},
      { index: true, element: gateway.overview?<TodayPage/>:<Unavailable title="Today"/> },
      // The previous overview, with layouts, shortcuts and the phase banner. Linked from Today's Customize menu.
      { path: 'overview', element: gateway.overview?<><CurrentPhase api={gateway.process}/><Overview api={gateway.overview} announcements={gateway.announcements} canSearch={!!gateway.search} tasks={gateway.tasks} inventory={gateway.inventory} growth={gateway.growth} evaluations={gateway.evaluations} turnover={gateway.turnover}/></>:<Unavailable title="Classic overview"/> },
      { path: 'today', element: <MovedPage to="/"/> },
      { path: 'no-access', element: <NoAccessPage/> },
      // Round 10: one page per job, with views (?view=). Old addresses redirect into them (MovedToView).
      { path: 'committee', element: <CommitteePage tasks={gateway.tasks} deliverables={gateway.deliverables} handoffs={gateway.handoffs} links={gateway.committeePages}/> },
      { path: 'committee/tasks', element: <CommitteeTasksHub
        tasks={gateway.tasks?()=><TasksPage api={gateway.tasks!} files={gateway.files} committee exportCsv={gateway.exportOperationalWork}/>:undefined}
        deliverables={gateway.deliverables?()=><DeliverablesRoute api={gateway.deliverables!} commands={gateway.deliverableCommands} exportCsv={gateway.exportOperationalWork}/>:undefined}
        talent={gateway.speakerPortal&&gateway.tasks?()=><TalentRoute api={gateway.speakerPortal!} tasks={gateway.tasks!}/>:undefined}
        templates={gateway.templates&&gateway.tasks?()=><TemplatesRoute gateway={gateway}/>:undefined}/> },
      { path: 'committees', element: <CommitteesHub status={()=><CommitteesStatus api={gateway.warRoom}/>} timeline={()=><WarRoomPage api={gateway.warRoom} scope={{units:[],all:true}}/>}/> },
      { path: 'approve', element: <ApproveHub
        waiting={gateway.overview?()=><WaitingForYou/>:undefined}
        review={gateway.inbox?()=><ReviewInbox api={gateway.inbox!}/>:undefined}
        between={gateway.synergies?()=><WorkingTogetherPage api={gateway.synergies!}/>:undefined}
        handovers={gateway.handoffs?()=><HandoffsPage api={gateway.handoffs!}/>:undefined}/> },
      { path: 'files', element: <FilesPage/> },
      { path: 'speakers', element: <SpeakersHub
        tracker={()=><SpeakerTrackerPage api={gateway.speakerPortal}/>}
        nominations={()=><NominationsPage api={gateway.nominations}/>}
        guests={gateway.guests?()=><SponsorPage api={gateway.guests!}/>:undefined}/> },
      { path: 'people', element: <PeopleHub
        people={gateway.people?()=><DirectoryPage api={gateway.people!}/>:undefined}
        committees={()=><CommitteeIndexPage api={gateway.committeePages}/>}/> },
      // Old addresses, in links people already have. movedHref says where each one lives now.
      ...['work','inbox','team','desk','reviews','guests','event/speakers'].map(path=>({path,element:<MovedToView/>})),
      { path: 'calendar', element: <SchedulePage gateway={gateway}/> },
      { path: 'calendar/notes/:eventId', element: <NotesRoute gateway={gateway}/> },
      { path: 'event', element: <MovedToView><EventHub
        runOfShow={gateway.runOfShow?()=><RunOfShowPage api={gateway.runOfShow!}/>:undefined}
        progress={()=><ProgressPage api={gateway.progress}/>}
        warRoom={scope=><WarRoomPage api={gateway.warRoom} scope={scope}/>}
        inventory={gateway.inventory?()=><InventoryPage api={gateway.inventory!} requests={gateway.requests} catalog={gateway.catalog}/>:undefined}
        qr={()=><EventQrPage api={gateway.eventQr} inventory={gateway.inventory}/>}/></MovedToView> },
      // Preview as guest: the speaker's two pages with sample data, read-only (Talent Relations, guest inviters).
      { path: 'guest-preview/:page?', element: <GuestPreviewPage/> },
      { path: 'help', element: <HelpHub/> },
      // Team and Event pages. Each page also checks the viewer itself; the loader gates Team setup.
      { path: 'team/setup', element: <><SetupStrip at="/team/setup"/>{gateway.teamSetup?<TeamSetupPage api={gateway.teamSetup}/>:<Unavailable title="People and roles"/>}</> },
      { path: 'team/ask', element: <WhoToAskPage api={gateway.whoToAsk}/> },
      { path: 'feature-requests', element: <FeatureRequestPage api={gateway.featureRequests}/> },
      // The developer's inbox moved into the developer portal (round 10); old links land on its Inbox view.
      { path: 'feature-requests/inbox', element: <Navigate to="/developer?view=inbox" replace /> },
      // People guess these addresses; the page lives at /account.
      { path: 'settings', element: <Navigate to="/account" replace /> },
      { path: 'profile', element: <Navigate to="/account" replace /> },
      { path: 'preferences', element: <Navigate to="/account" replace /> },
      { path: 'developer', element: <DeveloperPortal api={gateway.developerPortal} requests={gateway.featureRequests}/> },
      { path: 'developer/requests', element: <Navigate to="/developer?view=inbox" replace /> },
      { path: 'developer/requests/:requestId', element: <FeatureRequestDetail api={gateway.featureRequests} inboxFirst/> },
      { path: 'feature-requests/:requestId', element: <FeatureRequestDetail api={gateway.featureRequests}/> },
      { path: 'team/committees', element: <MovedToView/> },
      { path: 'team/committees/:code', loader: ({ params }) => atMost(Promise.all([CommitteeOnePage.preload(), readCommittee(params.code ?? '')]).catch(() => null), 2500).then(() => null), shouldRevalidate: ({ currentUrl, nextUrl }) => currentUrl.pathname !== nextUrl.pathname, element: <CommitteeOnePage api={gateway.committeePages}/> },
      { path: 'my-part/:view?', element: <MyPartPage api={gateway.speakerPortal}/> },
      { path: 'event/war-room', element: <MovedToView/> },
      { path: 'event/online-contest', element: <ContestBoardPage api={gateway.eventBoards}/> },
      { path: 'event/tedify', element: <TedifyBoardPage api={gateway.eventBoards}/> },
      { path: 'event/run-of-show', element: <MovedToView/> },
      { path: 'event/qr', element: <MovedToView/> },
      { path: 'event/check-in/:token', element: gateway.eventQr?<CrewCheckInPage api={gateway.eventQr}/>:<Unavailable title="Crew check-in"/> },
      ...(gateway.turnover?[{path:'archive/:archivedWorkId?',element:<ArchivePage api={gateway.turnover}/>},{path:'handover/:turnoverCaseId?',element:<TurnoverPage api={gateway.turnover}/>}]:[]),
      {path:'prism/:evaluationId?/:view?',element:gateway.evaluations?<EvaluationsPage api={gateway.evaluations}/>:<Unavailable title="Check-ins" description="Check-ins (PRISM) aren't turned on yet."/>},
      {path:'feedback',element:<MovedPage to="/prism"/>},
      {path:'department',element:<MovedPage to="/approve"/>},
      {path:'mentoring',element:gateway.growth?<GrowthPage api={gateway.growth}/>:<Unavailable title="Mentoring" description="Mentoring isn't turned on yet."/>},
      {path:'inventory',element:<MovedToView/>},
      ...(gateway.inventory?[{path:'inventory/:inventoryLoanId',element:<InventoryPage api={gateway.inventory} requests={gateway.requests} catalog={gateway.catalog}/>}]:[]),
      {path:'announcements',element:gateway.announcements?<Announcements api={gateway.announcements}/>:<Unavailable title="Announcements"/>},
      {path:'announcements/:announcementId',element:gateway.announcements?<AnnouncementDetail api={gateway.announcements} files={gateway.files}/>:<Unavailable title="Announcement"/>},
      ...['announcements/new','announcements/:announcementId/edit'].map(path=>({path,element:gateway.announcements?<AnnouncementPublisher api={gateway.announcements}/>:<Unavailable title="Announcements"/>})),
      {path:'admin/announcements',element:<MovedPage to="/announcements/new"/>},
      {path:'shared',element:<><PageHeading title="Shared with me" description="Work shared with you."/>
        <SharedWork api={gateway.guests}/><nav className="auth-actions" aria-label="Guest help"><Link className="button button--secondary" to="/account#guest-contacts">Find guest contacts</Link></nav><ContextAnnouncements api={gateway.announcements}/></>},
      {path:'admin/process',element:<><SetupStrip at="/admin/process"/>{gateway.process?<ProcessPage api={gateway.process}/>:<Unavailable title="Process setup"/>}</>},
      {path:'search',element:gateway.search?<Search api={gateway.search}/>:<Unavailable title="Search"/>},
      {path:'reports',element:gateway.reports?<Reports api={gateway.reports}/>:<Unavailable title="Reports"/>},
      {path:'admin/imports',element:<><SetupStrip at="/admin/imports"/>{<CsvPreparation api={gateway.taskImports} rosterApi={gateway.rosterImports}/>}</>},
      // The privacy pages were removed on 2026-12-29. Old links land somewhere useful.
      {path:'privacy/*',loader:()=>redirect('/account')},
      {path:'admin/privacy/*',loader:()=>redirect('/admin')},
      {path:'admin/visibility',element:<><SetupStrip at="/admin/visibility"/>{gateway.visibility?<VisibilityPage api={gateway.visibility}/>:<Unavailable title="Visibility and security"/>}</>},
      {path:'admin/layouts',element:<><SetupStrip at="/admin/layouts"/>{gateway.layouts?<LayoutsPage api={gateway.layouts}/>:<Unavailable title="Layout settings"/>}</>},
      {path:'admin/data',element:<><SetupStrip at="/admin/data"/>{gateway.adminData?<DataPage api={gateway.adminData}/>:<Unavailable title="Data"/>}</>},
      {path:'admin/access',element:<><SetupStrip at="/admin/access"/>{gateway.access?<AccessPage api={gateway.access}/>:<Unavailable title="Access check"/>}</>},
      {path:'admin/config/:configurationType?',element:<><SetupStrip at="/admin/config"/>{gateway.configuration?<ConfigurationPage api={gateway.configuration} catalog={gateway.catalog}/>:<Unavailable title="Services"/>}</>},
      {path:'publicity',element:gateway.publicity?<PublicityDesk api={gateway.publicity}/>:<Unavailable title="Publicity sign-off"/>},
      {path:'publicity/:publicityTerm/:publicityId',element:gateway.publicity&&gateway.requests?<PublicityPage api={gateway.publicity} requests={gateway.requests} forms={gateway.forms} files={gateway.files}/>:<Unavailable title="Publicity sign-off"/>},
      {path:'finance',element:gateway.finance?<FinanceRoute api={gateway.finance} reviews={gateway.finAuthority?<FinanceReviewQueue api={gateway.finAuthority}/>:null}/>:<Unavailable title="Budget"/>},
      {path:'finance/reviews/:finTerm/:finId',element:gateway.finAuthority?<FinanceReviewPage api={gateway.finAuthority} files={gateway.files} ledger={gateway.ledger}/>:<Unavailable title="FIN review"/>},
      {path:'finance/:financeTermId/:financeId',element:gateway.finance&&gateway.requests?<FinanceCasePage api={gateway.finance} requests={gateway.requests} files={gateway.files}/>:<Unavailable title="Budget"/>},
      {path:'reviews/:reviewTermId/:reviewId',element:gateway.inbox&&gateway.approvals?<ReviewPage api={gateway.approvals} inbox={gateway.inbox} files={gateway.files} roomBookings={gateway.roomBookings}/>:<Unavailable title="Review"/>},
      {path:'requests/mine',element:<MovedToView>{gateway.requests?<MyRequestsPage api={gateway.requests}/>:<Unavailable title="Requests"/>}</MovedToView>},
      {path:'requests/services/:typeId/new',element:gateway.requests&&gateway.catalog?<NewRequestPage api={gateway.requests} catalog={gateway.catalog}/>:<Unavailable title="Draft"/>},
      {path:'requests/:requestTermId/:requestId',element:gateway.requests&&gateway.forms?<RequestDetailPage api={gateway.requests} forms={gateway.forms} files={gateway.files} roomBookings={gateway.roomBookings}/>:<Unavailable title="Request"/>},
      {path:'requests/services/:typeId/preview',element:gateway.forms&&gateway.catalog?<FormPreviewPage api={gateway.forms} catalog={gateway.catalog} files={gateway.files}/>:<Unavailable title="Form"/>},
      {path:'requests/services/:typeId',element:gateway.catalog?<CatalogPage api={gateway.catalog} process={gateway.process}/>:<Unavailable title="Catalog"/>},
      {path:'working-together/handoffs',element:<MovedToView>{gateway.handoffs?<HandoffsPage api={gateway.handoffs}/>:<Unavailable title="Handoffs"/>}</MovedToView>},
      {path:'working-together/handoffs/:handoffId',element:gateway.handoffs?<HandoffPage api={gateway.handoffs} files={gateway.files}/>:<Unavailable title="Handoff"/>},
      {path:'working-together/timeline',element:<MovedToView/>},
      {path:'working-together/:agreementId',element:gateway.synergies?<AgreementPage api={gateway.synergies}/>:<Unavailable title="Agreement"/>},
      {path:'tasks/:taskId',element:gateway.tasks?<TaskDetail process={gateway.process} publicity={gateway.publicity} finance={gateway.finance} handoffs={gateway.handoffs} timeline={gateway.timeline} dependencies={gateway.dependencies} api={gateway.tasks} comments={gateway.comments} files={gateway.files} synergies={gateway.synergies}/>:<Unavailable title="Task"/>},
      {path:'deliverables/:deliverableId',element:gateway.deliverables?<DeliverablePage process={gateway.process} readiness={gateway.readiness} publicity={gateway.publicity} finance={gateway.finance} timeline={gateway.timeline} api={gateway.deliverables} commands={gateway.deliverableCommands} comments={gateway.comments} files={gateway.files} synergies={gateway.synergies}/>:<Unavailable title="Deliverable"/>},
      ...navigationItems.filter((item) => item.href !== '/' && !explicitAreas.has(item.href)).map((item) => ({
        path: item.href.slice(1),
        element: <MovedToView>{item.id === 'admin' && gateway.organization ? <OrganizationPage api={gateway.organization} process={gateway.process}/> : item.id === 'resources' && gateway.resources ? <ResourcesPage api={gateway.resources} people={gateway.people}/> : item.id === 'calendar' && gateway.calendar ? <CalendarPage api={gateway.calendar}/> : item.id === 'notifications' ? <><Notifications/><ContextAnnouncements api={gateway.announcements}/></> : item.id === 'requests' && gateway.catalog ? <CatalogPage api={gateway.catalog} process={gateway.process}/> : item.href === '/working-together' && gateway.synergies ? <WorkingTogetherPage api={gateway.synergies}/> : item.id === 'tasks' && gateway.tasks ? <TasksPage api={gateway.tasks} files={gateway.files} exportCsv={gateway.exportOperationalWork} /> : item.id === 'deliverables' && gateway.deliverables ? <DeliverablesRoute api={gateway.deliverables} commands={gateway.deliverableCommands} exportCsv={gateway.exportOperationalWork} /> : item.id === 'account' ? <AccountPage gateway={gateway} /> : <Unavailable title={item.label} />}</MovedToView>,
        errorElement: <ShellRouteError />,
      })),
      ...(import.meta.env.DEV ? [{ path: '__error-preview', element: <ErrorPreview /> }] : []),
      { path: '*', element: <ShellNotFound /> },
      ] },
      ]) },
      { path: '*', element: <main className="standalone-page"><StageNotFound address={window.location.pathname} /></main> },
    ] },
    {path:'/privacy-notice/:noticeRoute?',loader:()=>redirect('/login')},
  ]
}

export function createAppRouter() {
  // Read only these explicit public variables, never the entire environment object.
  const environment = readClientEnvironment({
    VITE_SUPABASE_URL: import.meta.env.VITE_SUPABASE_URL,
    VITE_SUPABASE_PUBLISHABLE_KEY: import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY,
    VITE_APP_ORIGIN: import.meta.env.VITE_APP_ORIGIN,
    VITE_DRIVE_PICKER_ENABLED: import.meta.env.VITE_DRIVE_PICKER_ENABLED,
    VITE_DRIVE_EVIDENCE_ENABLED: import.meta.env.VITE_DRIVE_EVIDENCE_ENABLED,
    VITE_CALENDAR_SYNC_ENABLED: import.meta.env.VITE_CALENDAR_SYNC_ENABLED,
    VITE_TELEGRAM_BOT_USERNAME: import.meta.env.VITE_TELEGRAM_BOT_USERNAME,
    VITE_EMAIL_DIGEST_ENABLED: import.meta.env.VITE_EMAIL_DIGEST_ENABLED,
    VITE_VAPID_PUBLIC_KEY: import.meta.env.VITE_VAPID_PUBLIC_KEY,
    VITE_INVENTORY_SHEET_ENABLED: import.meta.env.VITE_INVENTORY_SHEET_ENABLED,
  })
  // Signed-out visitors go straight to sign-in, so its code downloads while the session check runs.
  if (!hadSession()) void LoginPage.preload().catch(() => undefined)
  const router = createBrowserRouter(createAppRoutes(environment), { basename: basePath || '/' })
  // From Today the likely next stops are the hub pages (they share a chunk) and Calendar.
  installRoutePrefetch(prefetchRules, [ApproveHub.preload, CalendarPage.preload, TasksPage.preload, TaskDetail.preload], prefetchPageData)
  return router
}
