import { navigationItems } from './navigation'

export type PageTitle = { title: string; parent?: { label: string; href: string } }

const id = '[0-9a-f-]{36}'
const label = (href: string, fallback: string) => navigationItems.find(item => item.href === href)?.label ?? fallback
const up = (href: string, fallback: string) => ({ label: label(href, fallback), href })

// Sub-pages show their own name with a link up one level, never a generic "Core workspace".
const subPages: [RegExp, (labels: (href: string, fallback: string) => string) => PageTitle][] = [
  [new RegExp(`^/tasks/${id}$`), () => ({ title: 'Task', parent: up('/tasks', 'My tasks') })],
  [new RegExp(`^/deliverables/${id}$`), () => ({ title: 'Deliverable', parent: up('/deliverables', 'Deliverables') })],
  [new RegExp(`^/working-together/handoffs/${id}$`), () => ({ title: 'Handover request', parent: { label: 'Handovers', href: '/working-together/handoffs' } })],
  [new RegExp(`^/working-together/${id}$`), () => ({ title: 'Request', parent: up('/working-together', 'Requests between committees') })],
  [/^\/requests\/mine$/, () => ({ title: 'My requests', parent: up('/help', 'Requests') })],
  [new RegExp(`^/requests/services/${id}/new$`), () => ({ title: 'New request', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/services/${id}/preview$`), () => ({ title: 'Form preview', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/services/${id}$`), () => ({ title: 'Service details', parent: up('/requests', 'Request from another committee') })],
  [new RegExp(`^/requests/${id}/${id}$`), () => ({ title: 'Request', parent: { label: 'My requests', href: '/requests/mine' } })],
  [new RegExp(`^/reviews/${id}/${id}$`), () => ({ title: 'Review', parent: up('/approve', 'To approve') })],
  [new RegExp(`^/finance/reviews/${id}/${id}$`), () => ({ title: 'Budget review', parent: up('/finance', 'Budget') })],
  [new RegExp(`^/finance/${id}/${id}$`), () => ({ title: 'Budget request', parent: up('/finance', 'Budget') })],
  [new RegExp(`^/publicity/${id}/${id}$`), () => ({ title: 'Publicity item', parent: up('/publicity', 'Publicity sign-off') })],
  [new RegExp(`^/inventory/${id}$`), () => ({ title: 'Inventory item', parent: { label: 'Inventory', href: '/event?view=inventory' } })],
  [new RegExp(`^/announcements/${id}$`), () => ({ title: 'Announcement', parent: up('/announcements', 'Announcements') })],
  [/^\/prism\/.+/, () => ({ title: 'Check-in', parent: up('/prism', 'Check-ins') })],
  [/^\/admin\/access$/, () => ({ title: 'Roles and access', parent: { label: 'People and roles', href: '/team/setup' } })],
  [/^\/admin\/imports$/, () => ({ title: 'Imports', parent: { label: 'People and roles', href: '/team/setup' } })],
  [/^\/admin\/data$/, () => ({ title: 'Data', parent: up('/admin', 'Setup') })],
  [/^\/admin\/process$/, () => ({ title: 'Process', parent: up('/admin', 'Setup') })],
  [/^\/admin\/config(?:\/.*)?$/, () => ({ title: 'Services', parent: up('/admin', 'Setup') })],
  [/^\/admin\/layouts$/, () => ({ title: 'Today layouts', parent: up('/admin', 'Setup') })],
  [/^\/admin\/visibility$/, () => ({ title: 'Visibility and security', parent: up('/admin', 'Setup') })],
  [/^\/admin\/announcements$/, () => ({ title: 'Publish announcements', parent: up('/announcements', 'Announcements') })],
  [/^\/admin\/privacy$/, () => ({ title: 'Privacy', parent: up('/admin', 'Setup') })],
  [/^\/admin\/privacy\/retention$/, () => ({ title: 'Retention', parent: { label: 'Privacy', href: '/admin/privacy' } })],
  [/^\/admin\/privacy\/emergency$/, () => ({ title: 'Temporary access', parent: { label: 'Privacy', href: '/admin/privacy' } })],
  [/^\/admin\/privacy\/disposition$/, () => ({ title: 'Data sources', parent: { label: 'Privacy', href: '/admin/privacy' } })],
  [/^\/admin\/privacy\/recovery$/, () => ({ title: 'Recovery status', parent: { label: 'Privacy', href: '/admin/privacy' } })],
  [/^\/archive(?:\/.*)?$/, () => ({ title: 'Archive', parent: up('/admin', 'Setup') })],
  [/^\/handover(?:\/.*)?$/, () => ({ title: 'Handover', parent: up('/admin', 'Setup') })],
  [/^\/privacy$/, () => ({ title: 'Privacy', parent: up('/account', 'Settings') })],
  [new RegExp(`^/privacy/requests/${id}$`), () => ({ title: 'Privacy request', parent: { label: 'Privacy', href: '/privacy' } })],
  [/^\/overview$/, () => ({ title: 'Classic overview', parent: up('/', 'Today') })],
  [/^\/team\/setup$/, () => ({ title: 'People and roles', parent: up('/admin', 'Setup') })],
  [/^\/team\/ask$/, () => ({ title: 'Who do I ask?', parent: up('/help', 'Requests') })],
  [/^\/team\/committees\/[^/]+$/, () => ({ title: 'Committee', parent: { label: 'Committees', href: '/people?view=committees' } })],
  [/^\/guest-preview(?:\/info)?$/, () => ({ title: 'Preview as guest', parent: { label: 'Speakers', href: '/speakers' } })],
  [/^\/event\/online-contest$/, () => ({ title: 'Online contest', parent: up('/event', 'Event day') })],
  [/^\/event\/tedify$/, () => ({ title: 'TEDify', parent: up('/event', 'Event day') })],
  [/^\/event\/check-in\/[^/]+$/, () => ({ title: 'Crew check-in', parent: up('/event', 'Event day') })],
  [new RegExp(`^/calendar/notes/${id}$`), () => ({ title: 'Meeting notes', parent: up('/calendar', 'Calendar') })],
  [/^\/developer$/, () => ({ title: 'Developer' })],
  [new RegExp(`^/developer/requests/${id}$`), () => ({ title: 'Ticket', parent: { label: 'Developer', href: '/developer?view=inbox' } })],
  [/^\/feature-requests$/, () => ({ title: 'Report a problem or idea' })],
  [new RegExp(`^/feature-requests/${id}$`), () => ({ title: 'Your report', parent: { label: 'Report a problem or idea', href: '/feature-requests' } })],
]

/** Title and parent for the header, from the visible (possibly re-worded) navigation. */
export function pageTitleFor(path: string, items: readonly { href: string; label: string }[] = navigationItems): PageTitle {
  const clean = path.length > 1 ? path.replace(/\/$/, '') : path
  const own = items.find(item => item.href === clean)
  if (own) return { title: own.label }
  const labels = (href: string, fallback: string) => items.find(item => item.href === href)?.label ?? fallback
  const match = subPages.find(([pattern]) => pattern.test(clean))
  if (!match) return { title: 'Workspace' }
  const result = match[1](labels)
  return result.parent ? { ...result, parent: { ...result.parent, label: labels(result.parent.href, result.parent.label) } } : result
}
