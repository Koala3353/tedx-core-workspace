import { CalendarPlus, Link2, ListChecks, Megaphone, Plus, Send, SquarePlus } from 'lucide-react'
import { Menu, type MenuEntry } from '../components/Menu'

const icon = { size: 16, strokeWidth: 1.75 } as const

/**
 * "Add" in the header: every everyday thing a person can create, from any page. Entries follow the
 * viewer's capabilities; the page each one opens (and the server) still checks.
 */
export function AddMenu({ capabilities }: { capabilities: readonly string[] }) {
  const manages = capabilities.includes('committee.manage') || capabilities.includes('admin.configure')
  const entries: MenuEntry[] = [
    { kind: 'link', label: 'Task', hint: manages ? 'Assign it to someone, or keep it yourself' : 'For yourself or your committee', to: '/tasks?compose=1', icon: <SquarePlus {...icon} /> },
    ...(manages ? [
      { kind: 'link' as const, label: 'Set of tasks', hint: 'From a template, with the dates filled in', to: '/committee/tasks?view=templates', icon: <ListChecks {...icon} /> },
      { kind: 'link' as const, label: 'Committee link', hint: 'A Drive folder, tracker or group chat', to: '/files?add=1', icon: <Link2 {...icon} /> },
      { kind: 'link' as const, label: 'Event or meeting', hint: 'It goes on the shared schedule', to: '/calendar?compose=1', icon: <CalendarPlus {...icon} /> },
    ] : []),
    { kind: 'link', label: 'Request', hint: 'Ask another committee for something', to: '/requests', icon: <Send {...icon} /> },
    ...(manages ? [{ kind: 'link' as const, label: 'Announcement', hint: capabilities.includes('admin.configure') ? 'A message to everyone or one committee' : 'A message to your committee', to: '/announcements/new', icon: <Megaphone {...icon} /> }] : []),
  ]
  return <Menu label="Add something" className="add-menu" triggerClassName="add-menu__button" tour="add" entries={entries}
    trigger={<><Plus className="icon" size={18} strokeWidth={2} aria-hidden="true" /><span className="add-menu__label">Add</span></>} />
}
