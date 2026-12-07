import { navigationItems, type TabSet } from './navigation'

export type PageTitle = { title: string; parent?: { label: string; href: string } }

const id = '[0-9a-f-]{36}'
const label = (href: string, fallback: string) => navigationItems.find(item => item.href === href)?.label ?? fallback
const up = (href: string, fallback: string) => ({ label: label(href, fallback), href })

// Sub-pages show their own name with a link up one level, never a generic "Core workspace".
const subPages: [RegExp, (labels: (href: string, fallback: string) => string) => PageTitle][] = [
  [new RegExp(`^/tasks/${id}$`), () => ({ title: 'Task', parent: up('/tasks', 'Tasks') })],
  [new RegExp(`^/deliverables/${id}$`), () => ({ title: 'Deliverable', parent: up('/deliverables', 'Deliverables') })],
  [new RegExp(`^/working-together/handoffs/${id}$`), () => ({ title: 'Handover request', parent: { label: 'Handovers', href: '/working-together/handoffs' } })],
  [new RegExp(`^/working-together/${id}$`), () => ({ title: 'Request', parent: up('/working-together', 'Requests between committees') })],
  [/^\/requests\/mine$/, () => ({ title: 'My requests', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/services/${id}/new$`), () => ({ title: 'New request', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/services/${id}/preview$`), () => ({ title: 'Form preview', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/services/${id}$`), () => ({ title: 'Service details', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/${id}/${id}$`), () => ({ title: 'Request', parent: { label: 'My requests', href: '/requests/mine' } })],
  [new RegExp(`^/reviews/${id}/${id}$`), () => ({ title: 'Review', parent: up('/reviews', 'Inbox') })],
  [new RegExp(`^/finance/reviews/${id}/${id}$`), () => ({ title: 'Budget review', parent: up('/finance', 'Budget') })],
  [new RegExp(`^/finance/${id}/${id}$`), () => ({ title: 'Budget request', parent: up('/finance', 'Budget') })],
  [new RegExp(`^/publicity/${id}/${id}$`), () => ({ title: 'Publicity item', parent: up('/publicity', 'Publicity sign-off') })],
  [new RegExp(`^/inventory/${id}$`), () => ({ title: 'Inventory item', parent: { label: 'Inventory', href: '/event?view=inventory' } })],
  [new RegExp(`^/announcements/${id}$`), () => ({ title: 'Announcement', parent: up('/announcements', 'Announcements') })],
  [/^\/prism\/.+/, () => ({ title: 'Check-in', parent: up('/prism', 'Check-ins') })],
  [/^\/admin\/access$/, () => ({ title: 'Roles & access', parent: up('/admin', 'Admin') })],
  [/^\/admin\/imports$/, () => ({ title: 'Imports', parent: up('/admin', 'Admin') })],
  [/^\/admin\/data$/, () => ({ title: 'Data', parent: up('/admin', 'Admin') })],
  [/^\/admin\/process$/, () => ({ title: 'Process', parent: up('/admin', 'Admin') })],
  [/^\/admin\/config(?:\/.*)?$/, () => ({ title: 'Service setup', parent: up('/admin', 'Admin') })],
  [/^\/admin\/layouts$/, () => ({ title: 'Today layouts', parent: up('/admin', 'Admin') })],
  [/^\/admin\/visibility$/, () => ({ title: 'Visibility and security', parent: up('/account', 'Settings') })],
  [/^\/admin\/announcements$/, () => ({ title: 'Publish announcements', parent: up('/admin', 'Admin') })],
  [/^\/admin\/privacy$/, () => ({ title: 'Data & privacy', parent: up('/admin', 'Admin') })],
  [/^\/admin\/privacy\/retention$/, () => ({ title: 'Retention', parent: { label: 'Data & privacy', href: '/admin/privacy' } })],
  [/^\/admin\/privacy\/emergency$/, () => ({ title: 'Temporary access', parent: { label: 'Data & privacy', href: '/admin/privacy' } })],
  [/^\/admin\/privacy\/disposition$/, () => ({ title: 'Data sources', parent: { label: 'Data & privacy', href: '/admin/privacy' } })],
  [/^\/admin\/privacy\/recovery$/, () => ({ title: 'Recovery status', parent: { label: 'Data & privacy', href: '/admin/privacy' } })],
  [/^\/archive(?:\/.*)?$/, () => ({ title: 'Archive', parent: up('/desk', 'Desk') })],
  [/^\/handover(?:\/.*)?$/, () => ({ title: 'Handover', parent: up('/desk', 'Desk') })],
  [/^\/privacy$/, () => ({ title: 'Privacy', parent: up('/account', 'Settings') })],
  [new RegExp(`^/privacy/requests/${id}$`), () => ({ title: 'Privacy request', parent: { label: 'Privacy', href: '/privacy' } })],
  [/^\/overview$/, () => ({ title: 'Classic overview', parent: up('/', 'Today') })],
  [/^\/team\/setup$/, () => ({ title: 'Team setup', parent: up('/team', 'Team') })],
  [/^\/team\/ask$/, () => ({ title: 'Who do I ask?', parent: up('/team', 'Team') })],
  [/^\/team\/committees\/[^/]+$/, () => ({ title: 'Committee', parent: { label: 'Committees', href: '/team?view=committees' } })],
  [/^\/event\/speakers$/, () => ({ title: 'Speakers', parent: { label: 'Team', href: '/team?view=speakers' } })],
  [/^\/guest-preview(?:\/info)?$/, () => ({ title: 'Preview as guest', parent: { label: 'Speakers', href: '/team?view=speakers' } })],
  [/^\/event\/online-contest$/, () => ({ title: 'Online contest', parent: up('/event', 'Event') })],
  [/^\/event\/tedify$/, () => ({ title: 'TEDify', parent: up('/event', 'Event') })],
  [/^\/event\/check-in\/[^/]+$/, () => ({ title: 'Crew check-in', parent: up('/event', 'Event') })],
  [/^\/developer$/, () => ({ title: 'Developer', parent: up('/desk', 'Desk') })],
  [new RegExp(`^/developer/requests/${id}$`), () => ({ title: 'Ticket', parent: { label: 'Developer', href: '/developer?view=inbox' } })],
  [/^\/feature-requests$/, () => ({ title: 'Request a feature' })],
  [new RegExp(`^/feature-requests/${id}$`), () => ({ title: 'Your request', parent: { label: 'Request a feature', href: '/feature-requests' } })],
]

// Members reach some pages from a different tab than heads do, so "up" goes to their tab.
const memberParents: [RegExp, { label: string; href: string }][] = [
  [/^\/team\/ask$/, { label: 'Help', href: '/help' }],
  [/^\/requests\/mine$/, { label: 'Help', href: '/help' }],
]

/** Title and parent for the header, from the visible (possibly re-worded) navigation. */
export function pageTitleFor(path: string, items: readonly { href: string; label: string }[] = navigationItems, set: TabSet = 'head'): PageTitle {
  const clean = path.length > 1 ? path.replace(/\/$/, '') : path
  // Members call the Schedule page by their tab's name, Calendar.
  const title = set === 'member' && clean === '/calendar' ? { title: 'Calendar' } : headTitleFor(path, items)
  const parent = set === 'member' ? memberParents.find(([pattern]) => pattern.test(clean))?.[1] : undefined
  if (!parent) return title
  return { ...title, parent: { href: parent.href, label: items.find(item => item.href === parent.href)?.label ?? parent.label } }
}

function headTitleFor(path: string, items: readonly { href: string; label: string }[]): PageTitle {
  const clean = path.length > 1 ? path.replace(/\/$/, '') : path
  const own = items.find(item => item.href === clean)
  if (own) return { title: own.label }
  const labels = (href: string, fallback: string) => items.find(item => item.href === href)?.label ?? fallback
  const match = subPages.find(([pattern]) => pattern.test(clean))
  if (!match) return { title: 'Workspace' }
  const result = match[1](labels)
  return result.parent ? { ...result, parent: { ...result.parent, label: labels(result.parent.href, result.parent.label) } } : result
}
