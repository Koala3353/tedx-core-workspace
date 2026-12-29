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

/** Regular members and heads differ in a few words and in what the tour shows. */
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
  /** Only for the workspace developer (context.developer). */
  developerOnly?: boolean
}

/** Any one of these means the person has a role tool, so they get the heads' words. */
export const deskCapabilities: readonly NavigationCapability[] = ['finance.review', 'mcd.review', 'feedback.review', 'department.review', 'reports.view', 'admin.configure', 'roles.manage', 'mentoring.view']

export const setupNavigation: NavigationContext = { audience: 'setup', capabilities: [] }

const member = ['setup', 'core'] as const
const core = ['core'] as const

// Pages by id. Ids are stable: published site wording and saved layouts refer to them. Which of them
// a person sees in the menu, and in what order, is decided by getMenu below.
export const navigationItems: readonly NavigationItem[] = [
  { id: 'overview', label: 'Today', href: '/', description: 'What needs you now', group: 'workspace', audiences: member },
  { id: 'tasks', label: 'My tasks', href: '/tasks', description: 'Tasks assigned to you', group: 'workspace', audiences: ['setup', 'core', 'guest'] },
  { id: 'calendar', label: 'Calendar', href: '/calendar', description: 'Meetings, deadlines and the Gantt chart', group: 'workspace', audiences: ['setup', 'core', 'guest'] },
  { id: 'help', label: 'Requests', href: '/help', description: 'Who to ask, your requests and asking another committee', group: 'workspace', audiences: member },
  { id: 'requests', label: 'Request from another committee', href: '/requests', description: 'A room, budget, a poster or a hand from another team', group: 'workspace', audiences: member },
  { id: 'working', label: 'Requests between committees', href: '/working-together', description: 'What committees asked of each other, and handovers', group: 'workspace', audiences: member },
  { id: 'notifications', label: 'Notifications', href: '/notifications', description: 'Updates and reminder settings', group: 'account', audiences: ['setup', 'core', 'guest'] },
  { id: 'announcements', label: 'Announcements', href: '/announcements', description: 'Messages from the PMs and committees', group: 'workspace', audiences: member },
  { id: 'search', label: 'Find', href: '/search', description: 'Find work, guides and people', group: 'account', audiences: core },
  // The committee's own pages
  { id: 'committee', label: 'Overview', href: '/committee', description: 'Work for the committee you lead', group: 'role', audiences: core, capability: 'committee.manage' },
  { id: 'approve', label: 'To approve', href: '/approve', description: 'Work, requests and handovers waiting for an answer', group: 'workspace', audiences: core },
  { id: 'committee-tasks', label: 'Committee tasks', href: '/committee/tasks', description: 'Everything your committee is working on', group: 'workspace', audiences: core },
  { id: 'files', label: 'Files and links', href: '/files', description: 'Drive folders, trackers and group chats', group: 'workspace', audiences: core },
  // Every committee
  { id: 'committees', label: 'All committees', href: '/committees', description: 'How each committee is doing, most urgent first', group: 'role', audiences: core },
  { id: 'deliverables', label: 'Deliverables', href: '/deliverables', description: 'Event outputs and who owns them', group: 'workspace', audiences: member },
  { id: 'speakers', label: 'Speakers', href: '/speakers', description: 'Speakers, nominations and guest invitations', group: 'workspace', audiences: core },
  { id: 'reports', label: 'Reports', href: '/reports', description: 'Reports for your area', group: 'role', audiences: core, capability: 'reports.view' },
  // Role tools
  { id: 'finance', label: 'Budget', href: '/finance', description: 'Budget requests to review', group: 'role', audiences: core, capability: 'finance.review' },
  { id: 'signoff', label: 'Publicity sign-off', href: '/publicity', description: 'Review final publicity', group: 'role', audiences: core, capability: 'mcd.review' },
  { id: 'publicity', label: 'Publicity sign-off', href: '/publicity', description: 'Final publicity and its sign-off', group: 'role', audiences: core, capability: 'committee.manage' },
  { id: 'feedback', label: 'Check-ins', href: '/prism', description: 'PRISM check-ins assigned to you', group: 'role', audiences: core, capability: 'feedback.review' },
  { id: 'mentoring', label: 'Mentoring', href: '/mentoring', description: 'Goals and check-ins with your mentees', group: 'role', audiences: core, capability: 'mentoring.view' },
  { id: 'admin', label: 'Setup', href: '/admin', description: 'What still needs setting up', group: 'role', audiences: core, capability: 'admin.configure' },
  { id: 'developer', label: 'Developer', href: '/developer', description: 'Reports, ideas, app errors and system health', group: 'role', audiences: core, developerOnly: true },
  // Everyone
  { id: 'people', label: 'People', href: '/people', description: 'Everyone in the core team, and what each committee does', group: 'workspace', audiences: member },
  { id: 'event', label: 'Event day', href: '/event', description: 'The countdown, run of show and event-day tools', group: 'workspace', audiences: member },
  { id: 'resources', label: 'Start here', href: '/resources', description: 'Guides, templates and where to start', group: 'workspace', audiences: ['setup', 'core', 'guest'] },
  // Guests: a speaker's two places, then anything else shared with them.
  { id: 'my-part', label: 'My part', href: '/my-part', description: 'What we need from you, and when', group: 'workspace', audiences: ['guest'] },
  { id: 'event-info', label: 'Event info', href: '/my-part/info', description: 'Where and when, and who to contact', group: 'workspace', audiences: ['guest'] },
  { id: 'shared', label: 'Shared with me', href: '/shared', description: 'Work shared with your guest account', group: 'workspace', audiences: ['guest'] },
  // Header menu
  { id: 'account', label: 'Settings', href: '/account', description: 'Profile, theme, alerts and the app', group: 'account', audiences: ['setup', 'core', 'guest'] },
]

// Areas that only exist when their optional workspace connection is configured
// (ProtectedShell passes the ids whose gateway API is present).
const optionalConnections = ['mentoring']

// Presentation only. Database/route authorization must be enforced separately.
export function getVisibleNavigation(context: NavigationContext): NavigationItem[] {
  return navigationItems.filter((item) => item.audiences.includes(context.audience)
    && (!optionalConnections.includes(item.id) || !!context.connected?.includes(item.id))
    && (!item.developerOnly || context.developer === true)
    && (!item.capability || context.capabilities.includes(item.capability)))
}

const has = (context: NavigationContext, ...wanted: NavigationCapability[]) => wanted.some(capability => context.capabilities.includes(capability))

/** Regular members (no role tool, not a head) get the members' words; everyone else the heads'. */
export function tabSetFor(context: NavigationContext): TabSet {
  return context.audience !== 'guest' && !context.developer && !context.capabilities.some(c => deskCapabilities.includes(c)) && !has(context, 'committee.manage') ? 'member' : 'head'
}

// ── The menu ───────────────────────────────────────────────────────────────────

/** One place in the menu. `bar` is its shorter name on the phone bar. */
export type MenuEntry = { id: string; label: string; href: string; description: string; icon: string; bar?: string; keywords?: string }
export type MenuGroup = { id: 'you' | 'committee' | 'all' | 'setup' | 'everyone'; label: string; entries: MenuEntry[] }
/** The viewer's committees, once known. Only names the group and hides it from PMs who lead no committee. */
export type MenuUnits = readonly { name: string }[] | null

/**
 * The whole menu in three parts: yours, your role's, and everyone's. Nothing is nested, so every page
 * is one press away. PMs and admins hold the same permissions, so they see both "All committees" and
 * "Setup"; one who also leads a committee sees that group too.
 */
export function getMenu(context: NavigationContext, units: MenuUnits = null): MenuGroup[] {
  if (context.audience === 'guest') return []
  const admin = has(context, 'admin.configure', 'roles.manage')
  const head = has(context, 'committee.manage')
  const staff = tabSetFor(context) === 'head'
  const talent = !!units?.some(unit => /talent/i.test(unit.name))
  const own = admin ? !!units?.length : true
  const approve: MenuEntry = { id: 'approve', label: 'To approve', bar: 'Approve', href: '/approve', description: 'Work, requests and handovers waiting for an answer', icon: 'approve', keywords: 'review inbox requests between committees handover' }
  const speakers: MenuEntry = { id: 'speakers', label: 'Speakers', href: '/speakers', description: 'Speakers, nominations and guest invitations', icon: 'speakers', keywords: 'talent rehearsal guests nominate nominee nomination form responses' }
  const groups: MenuGroup[] = [{ id: 'you', label: 'You', entries: [
    { id: 'overview', label: 'Today', href: '/', description: 'What needs you now', icon: 'overview' },
    { id: 'tasks', label: 'My tasks', bar: 'Tasks', href: '/tasks', description: 'Tasks assigned to you', icon: 'tasks' },
    { id: 'calendar', label: 'Calendar', href: '/calendar', description: 'Meetings, deadlines and the Gantt chart', icon: 'calendar', keywords: 'schedule month meeting events free time class aisis notes' },
    { id: 'help', label: 'Requests', href: '/help', description: 'Who to ask, and what you asked other committees for', icon: 'requests', keywords: 'help ask borrow equipment room budget poster' },
    ...(has(context, 'mentoring.view') && context.connected?.includes('mentoring') ? [{ id: 'mentoring', label: 'Mentoring', href: '/mentoring', description: 'Goals and check-ins with your mentees', icon: 'mentoring' }] : []),
  ] }]
  const tools: MenuEntry[] = [
    ...(has(context, 'finance.review') ? [{ id: 'finance', label: 'Budget', href: '/finance', description: 'Budget requests to review', icon: 'finance', keywords: 'finance money' }] : []),
    ...(has(context, 'mcd.review') ? [{ id: 'signoff', label: 'Publicity sign-off', href: '/publicity', description: 'Review final publicity before it goes out', icon: 'signoff' }] : []),
    ...(has(context, 'feedback.review') ? [{ id: 'feedback', label: 'Check-ins', href: '/prism', description: 'PRISM check-ins assigned to you', icon: 'feedback', keywords: 'prism feedback' }] : []),
    ...(context.developer ? [{ id: 'developer', label: 'Developer', href: '/developer', description: 'Reports, ideas, app errors and system health', icon: 'developer' }] : []),
  ]
  const mine: MenuEntry[] = own ? [
    ...(head ? [{ id: 'committee', label: 'Overview', bar: 'Committee', href: '/committee', description: 'Who is doing what in the committee you lead', icon: 'committee', keywords: 'my committee members workload' }] : []),
    ...(staff && !admin ? [approve] : []),
    { id: 'committee-tasks', label: 'Committee tasks', href: '/committee/tasks', description: 'Everything your committee is working on', icon: 'work', keywords: 'assign team members' },
    { id: 'files', label: 'Files and links', bar: 'Files', href: '/files', description: 'Drive folders, trackers and group chats', icon: 'links', keywords: 'committee links quick links drive folder gdrive google sheet tracker group chat messenger add link files resources' },
    ...(talent && !admin ? [speakers] : []),
  ] : []
  if (mine.length || tools.length) groups.push({ id: 'committee', label: units?.length === 1 ? units[0].name : units && units.length > 1 ? 'Your committees' : own ? 'Your committee' : 'Your tools', entries: [...mine, ...tools] })
  if (admin) {
    groups.push({ id: 'all', label: 'All committees', entries: [
      { id: 'committees', label: 'Overview', bar: 'Committees', href: '/committees', description: 'How each committee is doing, most urgent first', icon: 'committees', keywords: 'all committees status war room risk late' },
      approve,
      { id: 'deliverables', label: 'Deliverables', href: '/deliverables', description: 'Event outputs and who owns them', icon: 'deliverables' },
      speakers,
      { id: 'announcements', label: 'Announcements', href: '/announcements', description: 'Messages to the team and to committees', icon: 'announcements' },
      ...(has(context, 'reports.view') ? [{ id: 'reports', label: 'Reports', href: '/reports', description: 'Charts of how the work is going', icon: 'reports' }] : []),
    ] })
    groups.push({ id: 'setup', label: 'Setup', entries: [
      ...(has(context, 'admin.configure') ? [{ id: 'setup', label: 'Checklist', href: '/admin', description: 'What still needs setting up', icon: 'setup', keywords: 'admin' }] : []),
      { id: 'setup-people', label: 'People and roles', href: '/team/setup', description: 'Add people, set their role and see who is set up', icon: 'team.setup', keywords: 'team setup members roster invite remove access' },
      ...(has(context, 'admin.configure') ? [
        { id: 'setup-committees', label: 'Committees', href: '/admin?view=committees', description: 'Committee names, codes and heads', icon: 'team.committeePages' },
        { id: 'setup-services', label: 'Services and phases', href: '/admin/config', description: 'What committees can be asked for, and project phases', icon: 'admin', keywords: 'process layouts service forms' },
        { id: 'setup-data', label: 'Visibility and data', href: '/admin/visibility', description: 'What members can see, and every record this term', icon: 'visibility', keywords: 'security export hide' },
      ] : []),
    ] })
  } else if (has(context, 'reports.view') || has(context, 'committee.manage')) groups.find(group => group.id === 'committee')?.entries.push({ id: 'reports', label: 'Reports', href: '/reports', description: 'Charts of how the work is going', icon: 'reports' })
  groups.push({ id: 'everyone', label: 'Everyone', entries: [
    { id: 'people', label: 'People', href: '/people', description: 'Everyone in the core team, and what each committee does', icon: 'people', keywords: 'directory contacts members team' },
    { id: 'event', label: 'Event day', href: '/event', description: 'The countdown, run of show and event-day tools', icon: 'event', keywords: 'war room inventory progress' },
    { id: 'resources', label: 'Start here', href: '/resources', description: 'Guides, templates and where to start', icon: 'resources', keywords: 'start here help' },
  ] })
  return groups
}

/**
 * The three places on the phone bar. With More that makes two on each side of Add, so Add sits in the
 * exact middle. Everything else is one press away under More, which carries To approve's count.
 */
export function getPhoneBar(context: NavigationContext, menu: MenuGroup[]): MenuEntry[] {
  const entries = menu.flatMap(group => group.entries)
  const ids = has(context, 'admin.configure', 'roles.manage') ? ['overview', 'committees', 'calendar']
    : has(context, 'committee.manage') ? ['overview', 'committee', 'calendar'] : ['overview', 'tasks', 'calendar']
  return ids.flatMap(id => entries.filter(entry => entry.id === id))
}

// Which entry a page lights up: the first id in the list that is in this person's menu.
const placeOf: [RegExp, string[]][] = [
  [/^\/announcements(?:\/|$)/, ['announcements', 'overview']],
  [/^\/(?:notifications|overview|search)(?:\/|$)/, ['overview']],
  [/^\/tasks(?:\/|$)/, ['tasks']],
  [/^\/committee\/tasks(?:\/|$)/, ['committee-tasks']],
  [/^\/committee(?:\/|$)/, ['committee']],
  [/^\/committees(?:\/|$)/, ['committees']],
  [/^\/deliverables(?:\/|$)/, ['deliverables', 'committee-tasks']],
  [/^\/(?:approve|reviews|working-together)(?:\/|$)/, ['approve', 'help']],
  [/^\/files(?:\/|$)/, ['files']],
  [/^\/calendar(?:\/|$)/, ['calendar']],
  [/^\/(?:help|requests|team\/ask)(?:\/|$)/, ['help']],
  [/^\/(?:speakers|guest-preview)(?:\/|$)/, ['speakers', 'event']],
  [/^\/(?:event|inventory)(?:\/|$)/, ['event']],
  // The Committees tab leads here, so it stays lit; everyone else comes from People.
  [/^\/team\/committees(?:\/|$)/, ['committees', 'people']],
  [/^\/people(?:\/|$)/, ['people']],
  [/^\/resources(?:\/|$)/, ['resources']],
  [/^\/reports(?:\/|$)/, ['reports']],
  [/^\/finance(?:\/|$)/, ['finance']],
  [/^\/publicity(?:\/|$)/, ['signoff', 'committee']],
  [/^\/prism(?:\/|$)/, ['feedback']],
  [/^\/mentoring(?:\/|$)/, ['mentoring']],
  [/^\/developer(?:\/|$)/, ['developer']],
  [/^\/(?:team\/setup|admin\/access|admin\/imports)(?:\/|$)/, ['setup-people']],
  [/^\/admin\/(?:config|process|layouts)(?:\/|$)/, ['setup-services']],
  [/^\/admin\/(?:data|visibility)(?:\/|$)/, ['setup-data']],
  [/^\/(?:admin|archive|handover)(?:\/|$)/, ['setup']],
]

/** The menu entry the current page belongs to; null for Settings and other header pages. */
export function activeEntry(path: string, search: string, menu: MenuGroup[]): string | null {
  const ids = new Set(menu.flatMap(group => group.entries.map(entry => entry.id)))
  if (path === '/' || path === '') return 'overview'
  if (path === '/admin') {
    const view = new URLSearchParams(search).get('view')
    if (view === 'committees' && ids.has('setup-committees')) return 'setup-committees'
    if ((view === 'roles' || view === 'roster' || view === 'placements') && ids.has('setup-people')) return 'setup-people'
  }
  return placeOf.find(([pattern]) => pattern.test(path))?.[1].find(id => ids.has(id)) ?? null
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

// ── Old addresses ──────────────────────────────────────────────────────────────

/** The old timeline's own views, as Calendar views. */
const timelineViews: Record<string, string> = { list: 'agenda', calendar: 'month', gantt: 'gantt' }
const workScopes: Record<string, string> = { mine: '/tasks', committee: '/committee/tasks', between: '/approve?view=between', all: '/deliverables' }

/**
 * Where an old address lives now, with its query string carried over; null when it has not moved for
 * this person. Links in old emails, Telegram messages and notifications all pass through here.
 * `view` picks the target's view. A page that sat inside a view kept its own view in `tab`: it keeps
 * that name when it still sits inside one (`nested`), and becomes `view` again when it stands alone.
 */
export function movedHref(path: string, search: string, set: TabSet): string | null {
  const clean = path.length > 1 ? path.replace(/\/$/, '') : path
  const old = new URLSearchParams(search)
  const view = old.get('view'), tab = old.get('tab')
  const go = (to: string, own: string | null = null, options: { nested?: string | null; drop?: string[] } = {}) => {
    const next = new URLSearchParams()
    if (own) next.set('view', own)
    if (options.nested) next.set('tab', options.nested)
    for (const [key, value] of old) if (!['view', 'tab', 'scope', ...(options.drop ?? [])].includes(key)) next.append(key, value)
    return to + (next.size ? '?' + next.toString() : '')
  }
  switch (clean) {
    case '/work': {
      const scope = workScopes[old.get('scope') ?? '']
      if (scope) return scope
      // Shared with me, overdue and created by me are about the person, so they sit with their own tasks.
      if ((view === 'committee' || view === 'tasks') && tab && ['watching', 'overdue', 'created'].includes(tab)) return go('/tasks', tab)
      if (view === 'committee' || (view === 'tasks' && tab === 'unit')) return go('/committee/tasks')
      if (view === 'talent') return go('/committee/tasks', 'talent', { nested: tab })
      if (view === 'deliverables') return go('/deliverables', tab)
      return go('/tasks')
    }
    // The members' old "Committee tasks" chip. Everyone's committee list is its own page now.
    case '/tasks': return view === 'unit' ? go('/committee/tasks') : null
    case '/inbox': return view === 'mine' ? go('/requests/mine', tab) : go('/approve', view, { nested: tab })
    case '/reviews': return go('/approve', 'review', { nested: view })
    case '/working-together': return set === 'head' ? go('/approve', 'between', { nested: view }) : null
    case '/working-together/handoffs': return set === 'head' ? go('/approve', 'handovers', { nested: view }) : null
    case '/working-together/timeline': return go('/calendar', timelineViews[view ?? 'list'] ?? 'agenda')
    case '/team':
      if (view === 'links') return go('/files')
      if (view === 'committees') return go('/people', 'committees')
      if (view === 'ask') return go('/team/ask')
      if (view === 'speakers') return go('/speakers', tab)
      return view === 'committee' || (!view && set === 'head') ? go('/committee') : go('/people')
    case '/team/committees': return go('/people', 'committees')
    case '/desk': return '/'
    case '/guests': return go('/speakers', 'guests')
    case '/event': return view === 'nominations' ? go('/speakers', 'nominations') : null
    case '/event/speakers': return go('/speakers')
    case '/event/run-of-show': return go('/event', 'run-of-show', { nested: view })
    case '/event/war-room': return go('/event', 'war-room', { nested: view })
    case '/event/qr': return go('/event', 'qr', { nested: view })
    case '/inventory': return go('/event', 'inventory', { nested: view })
    default: return null
  }
}
