export type NavigationAudience = 'setup' | 'core' | 'guest'

export type NavigationCapability =
  | 'committee.manage'
  | 'department.review'
  | 'finance.review'
  | 'mcd.review'
  | 'feedback.review'
  | 'mentoring.view'
  | 'reports.view'
  | 'admin.configure'
  | 'roles.manage'

export type NavigationContext = {
  audience: NavigationAudience
  capabilities: readonly NavigationCapability[]
  /** Ids of optional areas whose workspace connection is available (see optionalConnections). */
  connected?: readonly string[]
  /** In app_private.developer_members (read_developer_overview says so). Shows the Developer portal. */
  developer?: boolean
}

/**
 * The bottom-bar places, in the same words for everyone (UX proposal 2026-12): Today, Tasks,
 * Schedule, Requests and Team, plus Desk for heads and admins (Desk capability or committee.manage).
 * Heads' Tasks opens Work (theirs and the committee's), their Requests opens the Inbox; members'
 * Tasks is their own list and their Requests is "who do I ask" with their requests. Ids are stable.
 */
export type TabId = 'today' | 'work' | 'event' | 'requests' | 'team' | 'desk' | 'tasks' | 'calendar' | 'help'
export type TabSet = 'member' | 'head'

export type NavigationItem = {
  id: string
  label: string
  href: string
  description: string
  /** Kept for published site wording, which sorts only within a group. */
  group: 'workspace' | 'role' | 'account'
  audiences: readonly NavigationAudience[]
  capability?: NavigationCapability
  /** Tab this page belongs to in the heads' set. Pages without a tab (Account) live in the header menu. */
  tab?: TabId
  /** Tab in the members' set when it differs from `tab`. */
  memberTab?: TabId
  /** True for the tab's own landing page. */
  hub?: boolean
  /** True for the landing page of its members' tab (when that differs from `hub`). */
  memberHub?: boolean
  /** Only for the workspace developer (context.developer). */
  developerOnly?: boolean
}

export type Tab = { id: TabId; label: string; href: string; description: string }

export const tabs: readonly Tab[] = [
  { id: 'today', label: 'Today', href: '/', description: 'What needs you now' },
  { id: 'work', label: 'Tasks', href: '/work', description: 'Your tasks and your committee\'s, and deliverables' },
  { id: 'event', label: 'Schedule', href: '/calendar', description: 'Meetings, deadlines, the Gantt chart and event day' },
  { id: 'requests', label: 'Requests', href: '/inbox', description: 'Reviews, requests between committees and handovers' },
  { id: 'team', label: 'Team', href: '/team', description: 'People, committees and where to start' },
  { id: 'desk', label: 'Desk', href: '/desk', description: 'Budget, sign-off, check-ins, reports and admin' },
]

/** The regular member's five tabs. */
export const memberTabs: readonly Tab[] = [
  { id: 'today', label: 'Today', href: '/', description: 'What needs you now' },
  { id: 'tasks', label: 'Tasks', href: '/tasks', description: 'Your tasks and deadlines' },
  { id: 'calendar', label: 'Schedule', href: '/calendar', description: 'Meetings, deadlines and event dates' },
  { id: 'help', label: 'Requests', href: '/help', description: 'Ask another committee, and what you asked for' },
  { id: 'team', label: 'Team', href: '/team', description: 'People, committees and where to start' },
]

/** A view of a page (`?view=`), listed under its section in the sidebar and in Find. */
export type SectionView = { id: string; label: string; href: string; description: string; icon: string; keywords?: string }

/**
 * The views inside each section, so the sidebar can list every place without opening it first.
 * Views that depend on the viewer's committee (Speakers, Talent Management, Inventory) stay on their
 * page's own tabs. Keep labels the same as the tabs in src/app/hubs/Hubs.tsx.
 */
export function getSectionViews(context: NavigationContext, tab: TabId): SectionView[] {
  if (context.audience === 'guest') return []
  const can = (...wanted: NavigationCapability[]) => wanted.some(capability => context.capabilities.includes(capability))
  const head = can('committee.manage')
  switch (tab) {
    case 'work': return [
      { id: 'my-tasks', label: 'My tasks', href: '/work?view=my-tasks', description: 'Tasks assigned to you', icon: 'tasks' },
      { id: 'committee-tasks', label: 'Committee tasks', href: '/work?view=committee', description: 'Everything your committee is working on', icon: 'work', keywords: 'assign team members' },
      { id: 'deliverables', label: 'Deliverables', href: '/work?view=deliverables', description: 'Event outputs and who owns them', icon: 'deliverables' },
    ]
    case 'tasks': return [
      { id: 'my-tasks', label: 'My tasks', href: '/tasks?view=assigned', description: 'Tasks assigned to you', icon: 'tasks' },
      { id: 'committee-tasks', label: 'Committee tasks', href: '/tasks?view=unit', description: 'Everything your committee is working on', icon: 'work' },
    ]
    case 'event': case 'calendar': return [
      { id: 'month', label: 'Calendar', href: '/calendar?view=month', description: 'Meetings, deadlines and event dates by month', icon: 'calendar', keywords: 'schedule month meeting events' },
      { id: 'agenda', label: 'Agenda', href: '/calendar?view=agenda', description: 'Committee work as a dated list', icon: 'agenda', keywords: 'list timeline' },
      { id: 'gantt', label: 'Gantt chart', href: '/calendar?view=gantt', description: 'Committee work laid out over the weeks', icon: 'timeline', keywords: 'planning chart timeline plan weeks' },
    ]
    case 'requests': return [
      ...(can('department.review') ? [{ id: 'to-review', label: 'To review', href: '/inbox?view=review', description: 'Requests waiting for your OK', icon: 'inbox', keywords: 'approve inbox' }] : []),
      { id: 'between', label: 'Between committees', href: '/inbox?view=between', description: 'What committees asked of each other', icon: 'working' },
      { id: 'handovers', label: 'Handovers', href: '/inbox?view=handovers', description: 'Finished work passed between committees', icon: 'deliverables', keywords: 'handoff pass on' },
      { id: 'my-requests', label: 'My requests', href: '/inbox?view=mine', description: 'What you asked other committees for', icon: 'department' },
    ]
    case 'team': return [
      ...(head ? [{ id: 'my-committee', label: 'My committee', href: '/team?view=committee', description: 'Who owes what in the committee you lead', icon: 'committee', keywords: 'members workload' }] : []),
      { id: 'links', label: 'Committee links', href: '/team?view=links', description: 'Drive folders, trackers and group chats', icon: 'links', keywords: 'quick links drive folder gdrive google sheet tracker group chat messenger add link files resources' },
      { id: 'people', label: 'People', href: '/team?view=people', description: 'Everyone in the core team and how to reach them', icon: 'people', keywords: 'directory contacts members' },
      { id: 'committees', label: 'Committees', href: '/team?view=committees', description: 'What each committee does and who leads it', icon: 'team.committeePages', keywords: 'teams departments heads' },
      ...(tabSetFor(context) === 'head' ? [{ id: 'who-to-ask', label: 'Who do I ask', href: '/team?view=ask', description: 'Who to ask about a poster, a room, money or anything else', icon: 'team.whoToAsk', keywords: 'help contact' }] : []),
    ]
    default: return []
  }
}

/** The view a page opens with when its address has no `?view=`. */
export function defaultViewOf(path: string, context: NavigationContext): string | null {
  return path === '/work' ? 'my-tasks' : path === '/tasks' ? 'assigned' : path === '/calendar' ? 'month' : path === '/team' ? (context.capabilities.includes('committee.manage') ? 'committee' : 'people')
    : path === '/inbox' ? (context.capabilities.includes('department.review') ? 'review' : 'between') : null
}

/** Any one of these shows the Desk tab. */
export const deskCapabilities: readonly NavigationCapability[] = ['finance.review', 'mcd.review', 'feedback.review', 'department.review', 'reports.view', 'admin.configure', 'roles.manage', 'mentoring.view']

export const setupNavigation: NavigationContext = { audience: 'setup', capabilities: [] }

const member = ['setup', 'core'] as const
const core = ['core'] as const

// Order inside a tab is the order of the sidebar sub-items. Ids are stable: published
// site wording and saved layouts refer to them.
//
// Round 10 declutter (email-previews/round10/ia-plan.md): heads get one page per job with views
// (?view=) instead of a page per view. Pages that became a view keep their item (wording, routes,
// search) but have no head `tab`, so they leave the heads' sidebar; members keep theirs via memberTab.
export const navigationItems: readonly NavigationItem[] = [
  // Today
  { id: 'overview', label: 'Today', href: '/', description: 'What needs you now', group: 'workspace', audiences: member, tab: 'today', hub: true },
  { id: 'notifications', label: 'Notifications', href: '/notifications', description: 'Updates and reminder settings', group: 'account', audiences: ['setup', 'core', 'guest'], tab: 'today' },
  { id: 'announcements', label: 'Announcements', href: '/announcements', description: 'Messages from the PMs and committees', group: 'workspace', audiences: member, tab: 'today' },
  // Work
  { id: 'work', label: 'Tasks', href: '/work', description: 'Mine, the committee\'s and deliverables', group: 'workspace', audiences: member, tab: 'work', hub: true },
  { id: 'tasks', label: 'Tasks', href: '/tasks', description: 'Your tasks and deadlines', group: 'workspace', audiences: ['setup', 'core', 'guest'], memberTab: 'tasks', memberHub: true },
  { id: 'deliverables', label: 'Deliverables', href: '/deliverables', description: 'Event outputs and who owns them', group: 'workspace', audiences: member, memberTab: 'tasks' },
  { id: 'working', label: 'Requests between committees', href: '/working-together', description: 'What committees asked of each other, and handovers', group: 'workspace', audiences: member, memberTab: 'help' },
  { id: 'requests', label: 'Request from another committee', href: '/requests', description: 'A room, budget, a poster or a hand from another team', group: 'workspace', audiences: member, tab: 'requests', memberTab: 'help' },
  { id: 'department', label: 'Requests to review', href: '/reviews', description: 'Requests and reviews sent to your committee', group: 'role', audiences: core, capability: 'department.review' },
  // One inbox for heads: reviews sent to the committee, requests between committees, handovers and their own requests.
  { id: 'inbox', label: 'Requests', href: '/inbox', description: 'Reviews, requests between committees and handovers', group: 'workspace', audiences: core, tab: 'requests', hub: true },
  { id: 'search', label: 'Find', href: '/search', description: 'Find work, guides and people', group: 'account', audiences: core },
  // Event
  { id: 'event', label: 'Event day', href: '/event', description: 'The countdown, run of show and event-day tools', group: 'workspace', audiences: member, tab: 'event', memberTab: 'calendar' },
  { id: 'calendar', label: 'Schedule', href: '/calendar', description: 'Meetings, deadlines and the Gantt chart', group: 'workspace', audiences: ['setup', 'core', 'guest'], tab: 'event', hub: true, memberTab: 'calendar', memberHub: true },
  { id: 'timeline', label: 'Timeline', href: '/working-together/timeline', description: 'Committee work laid out over time', group: 'workspace', audiences: member },
  // Publicity sign-off left Event (owner decision D1): MCD keeps it under Desk ("signoff" below),
  // heads reach it from Today. The id stays for site wording; with no tab it shows in no tab list.
  { id: 'publicity', label: 'Publicity sign-off', href: '/publicity', description: 'Final publicity and its sign-off', group: 'role', audiences: core, capability: 'committee.manage' },
  { id: 'inventory', label: 'Inventory', href: '/inventory', description: 'Equipment and borrowed items', group: 'workspace', audiences: core },
  { id: 'guests', label: 'Guest invitations', href: '/guests', description: 'Invite speakers and partners as guests', group: 'role', audiences: core, capability: 'roles.manage' },
  // Help (members' tab; heads find the same things under Team and Work)
  { id: 'help', label: 'Requests', href: '/help', description: 'Who to ask, your requests and asking another committee', group: 'workspace', audiences: member, memberTab: 'help', memberHub: true },
  // Team
  { id: 'team', label: 'Team', href: '/team', description: 'People, committees and who to ask', group: 'workspace', audiences: member, tab: 'team', hub: true },
  { id: 'people', label: 'People', href: '/people', description: 'Committee contacts and the member directory', group: 'workspace', audiences: member },
  { id: 'committee', label: 'My committee', href: '/committee', description: 'Work for the committee you lead', group: 'role', audiences: core, capability: 'committee.manage' },
  { id: 'resources', label: 'Start here', href: '/resources', description: 'Guides, templates and who to ask', group: 'workspace', audiences: ['setup', 'core', 'guest'], tab: 'team' },
  // Desk
  { id: 'desk', label: 'Desk', href: '/desk', description: 'Your role tools', group: 'role', audiences: core, tab: 'desk', hub: true },
  { id: 'finance', label: 'Budget', href: '/finance', description: 'Budget requests to review', group: 'role', audiences: core, capability: 'finance.review', tab: 'desk' },
  { id: 'signoff', label: 'Publicity sign-off', href: '/publicity', description: 'Review final publicity', group: 'role', audiences: core, capability: 'mcd.review', tab: 'desk' },
  { id: 'feedback', label: 'Check-ins', href: '/prism', description: 'PRISM check-ins assigned to you', group: 'role', audiences: core, capability: 'feedback.review', tab: 'desk' },
  { id: 'mentoring', label: 'Mentoring', href: '/mentoring', description: 'Goals and check-ins with your mentees', group: 'role', audiences: core, capability: 'mentoring.view', tab: 'desk' },
  { id: 'reports', label: 'Reports', href: '/reports', description: 'Reports for your area', group: 'role', audiences: core, capability: 'reports.view', tab: 'desk' },
  { id: 'admin', label: 'Admin', href: '/admin', description: 'Workspace setup for administrators', group: 'role', audiences: core, capability: 'admin.configure', tab: 'desk' },
  // The developer's portal: every feature request, bug report and message, and app errors. Members who are
  // the developer find it under Help.
  { id: 'developer', label: 'Developer', href: '/developer', description: 'Feature requests, bug reports, messages and app errors', group: 'role', audiences: core, tab: 'desk', memberTab: 'help', developerOnly: true },
  // Guests: a speaker's two places, then anything else shared with them.
  { id: 'my-part', label: 'My part', href: '/my-part', description: 'What we need from you, and when', group: 'workspace', audiences: ['guest'] },
  { id: 'event-info', label: 'Event info', href: '/my-part/info', description: 'Where and when, and who to contact', group: 'workspace', audiences: ['guest'] },
  { id: 'shared', label: 'Shared with me', href: '/shared', description: 'Work shared with your guest account', group: 'workspace', audiences: ['guest'] },
  // Header menu
  { id: 'account', label: 'Settings', href: '/account', description: 'Profile, theme, alerts and the app', group: 'account', audiences: ['setup', 'core', 'guest'] },
]

// Areas that only exist when their optional workspace connection is configured
// (ProtectedShell passes the ids whose gateway API is present).
const optionalConnections = ['mentoring', 'inventory']

// Presentation only. Database/route authorization must be enforced separately.
export function getVisibleNavigation(context: NavigationContext): NavigationItem[] {
  return navigationItems.filter((item) => item.audiences.includes(context.audience)
    && (!optionalConnections.includes(item.id) || !!context.connected?.includes(item.id))
    && (!item.developerOnly || context.developer === true)
    && (!item.capability || context.capabilities.includes(item.capability)))
}

export function hasDesk(context: NavigationContext): boolean {
  return context.audience === 'core' && (context.developer === true || context.capabilities.some(capability => deskCapabilities.includes(capability)))
}

/** Regular members (no Desk capability, not a head) get the members' five tabs; guests get none. */
export function tabSetFor(context: NavigationContext): TabSet {
  return context.audience !== 'guest' && !hasDesk(context) && !context.capabilities.includes('committee.manage') ? 'member' : 'head'
}

/** Tabs shown to this person. Guests do not use tabs (see getGuestNavigation). */
export function getVisibleTabs(context: NavigationContext): Tab[] {
  if (context.audience === 'guest') return []
  if (tabSetFor(context) === 'member') return [...memberTabs]
  return tabs.filter(tab => tab.id !== 'desk' || hasDesk(context))
}

const tabOf = (item: NavigationItem, set: TabSet) => set === 'member' ? item.memberTab ?? item.tab : item.tab
const hubOf = (item: NavigationItem, set: TabSet) => set === 'member' ? item.memberHub ?? (item.hub && !item.memberTab) : item.hub

/** Sub-pages under a tab, without the tab's own landing page. */
export function getTabItems(context: NavigationContext, tab: TabId, visible = getVisibleNavigation(context)): NavigationItem[] {
  const set = tabSetFor(context)
  const landing = getVisibleTabs(context).find(t => t.id === tab)?.href
  const seen = new Set<string>()
  return visible.filter(item => {
    if (tabOf(item, set) !== tab || hubOf(item, set) || item.href === landing || seen.has(item.href)) return false
    seen.add(item.href)
    return true
  })
}

/**
 * Guests keep two places: their part (which also lists any task or deliverable shared with them,
 * one row and one date each) and event info. /tasks and /shared send guests to My part.
 */
export function getGuestNavigation(context: NavigationContext): NavigationItem[] {
  const ids = ['my-part', 'event-info']
  const visible = getVisibleNavigation(context)
  return ids.flatMap(id => visible.filter(item => item.id === id))
}

const headPrefixes: [RegExp, TabId][] = [
  [/^\/(?:notifications|announcements|overview)(?:\/|$)/, 'today'],
  [/^\/working-together\/timeline(?:\/|$)/, 'event'],
  [/^\/(?:inbox|working-together|requests|reviews|department)(?:\/|$)/, 'requests'],
  [/^\/(?:work|tasks|deliverables|search)(?:\/|$)/, 'work'],
  [/^\/(?:event|calendar|inventory|guests)(?:\/|$)/, 'event'],
  [/^\/(?:team|people|committee|resources|help|guest-preview)(?:\/|$)/, 'team'],
  [/^\/(?:desk|finance|publicity|prism|feedback|mentoring|reports|admin|archive|handover|developer)(?:\/|$)/, 'desk'],
]

const memberPrefixes: [RegExp, TabId][] = [
  [/^\/(?:notifications|announcements|overview)(?:\/|$)/, 'today'],
  [/^\/working-together\/timeline(?:\/|$)/, 'calendar'],
  [/^\/team\/ask(?:\/|$)/, 'help'],
  [/^\/(?:help|inbox|requests|working-together|developer)(?:\/|$)/, 'help'],
  [/^\/(?:tasks|work|deliverables|search)(?:\/|$)/, 'tasks'],
  [/^\/(?:calendar|event|inventory)(?:\/|$)/, 'calendar'],
  [/^\/(?:team|people|committee|resources)(?:\/|$)/, 'team'],
]

/** Which tab a path belongs to; null for Account, privacy and other header pages. Heads' set unless told otherwise. */
export function tabForPath(path: string, set: TabSet = 'head'): TabId | null {
  if (path === '/' || path === '') return 'today'
  return (set === 'member' ? memberPrefixes : headPrefixes).find(([pattern]) => pattern.test(path))?.[1] ?? null
}

// Kept for older imports: the mobile bar is now the tab bar.
export function getMobilePrimaryNavigation(context: NavigationContext): NavigationItem[] {
  return context.audience === 'guest' ? getGuestNavigation(context) : []
}

/**
 * Pages that became a view of another page (round 10 declutter). The router sends the old address
 * to `to?view=<view>`, keeping the query string; the old page's own `view` moves to `tab`.
 * `headsOnly`: members still use the old page from their own tabs, so only heads are moved.
 */
export type MovedPage = { from: string; to: string; view: string; headsOnly?: boolean }
export const movedPages: readonly MovedPage[] = [
  { from: '/tasks', to: '/work', view: 'tasks', headsOnly: true },
  { from: '/deliverables', to: '/work', view: 'deliverables', headsOnly: true },
  { from: '/reviews', to: '/inbox', view: 'review' },
  { from: '/working-together', to: '/inbox', view: 'between', headsOnly: true },
  { from: '/working-together/handoffs', to: '/inbox', view: 'handovers', headsOnly: true },
  { from: '/requests/mine', to: '/inbox', view: 'mine', headsOnly: true },
  { from: '/working-together/timeline', to: '/calendar', view: 'agenda' },
  { from: '/event/run-of-show', to: '/event', view: 'run-of-show' },
  { from: '/event/war-room', to: '/event', view: 'war-room' },
  { from: '/event/qr', to: '/event', view: 'qr' },
  { from: '/inventory', to: '/event', view: 'inventory' },
  { from: '/people', to: '/team', view: 'people' },
  { from: '/team/committees', to: '/team', view: 'committees' },
  { from: '/committee', to: '/team', view: 'committee' },
  { from: '/team/ask', to: '/team', view: 'ask', headsOnly: true },
]

/** The old timeline's own views, as Schedule views. */
const timelineViews: Record<string, string> = { list: 'agenda', calendar: 'month', gantt: 'gantt' }

/** Where an old address lives now, with its query string carried over; null when it has not moved for this person. */
export function movedHref(path: string, search: string, set: TabSet): string | null {
  const clean = path.length > 1 ? path.replace(/\/$/, '') : path
  const moved = movedPages.find(page => page.from === clean)
  if (!moved || (moved.headsOnly && set !== 'head')) return null
  const old = new URLSearchParams(search)
  const next = new URLSearchParams()
  const inner = old.get('view')
  next.set('view', moved.from === '/working-together/timeline' ? timelineViews[inner ?? 'list'] ?? 'agenda' : moved.view)
  if (inner !== null && moved.from !== '/working-together/timeline') next.set('tab', inner)
  for (const [key, value] of old) if (key !== 'view') next.append(key, value)
  return moved.to + '?' + next.toString()
}
