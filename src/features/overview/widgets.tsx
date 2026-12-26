import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { ArrowRightLeft, BookOpen, CalendarDays, Clock, Inbox, ListChecks, Package, type LucideIcon } from 'lucide-react'
import type { WidgetId } from '../../app/widgetCatalog'
import type { OverviewRow } from './api'
import type { Layout } from './layout'

/** Plain words and a destination for each Today section an admin or member can switch on. */
export const widgetInfo: Record<WidgetId, { label: string; hint: string; icon: LucideIcon; href: string; guestHref?: string }> = {
  waiting: { label: 'Waiting on others', hint: 'Work you handed off, waiting on someone else', icon: Clock, href: '/tasks' },
  tasks: { label: 'My tasks', hint: 'A shortcut to all your tasks', icon: ListChecks, href: '/tasks' },
  deliverables: { label: 'Deliverables', hint: 'Event outputs you own', icon: Package, href: '/deliverables' },
  working: { label: 'Requests between committees', hint: 'What committees asked of each other', icon: ArrowRightLeft, href: '/working-together' },
  reviews: { label: 'Requests and reviews', hint: 'Asks and reviews sent to you', icon: Inbox, href: '/approve?view=review' },
  calendar: { label: 'Coming up', hint: 'Meetings, deadlines and event dates', icon: CalendarDays, href: '/calendar' },
  resources: { label: 'Start here', hint: 'Guides, templates and who to ask', icon: BookOpen, href: '/resources' },
}

/** How many of the person's items a shortcut stands for, or null when it is just a link. */
export function widgetCount(id: WidgetId, items: OverviewRow[]): number | null {
  switch (id) {
    case 'waiting': return items.filter(i => i.lane === 'waiting').length
    case 'tasks': return items.filter(i => i.source === 'task' && i.lane === 'actionable').length
    case 'deliverables': return items.filter(i => i.source === 'deliverable').length
    case 'working': return items.filter(i => i.source === 'handoff').length
    case 'reviews': return items.filter(i => i.source === 'review' || i.source === 'request').length
    default: return null
  }
}

/** One shortcut tile: icon, name, a count line, and the whole tile opens the page. */
export function WidgetTile({ id, count, wide, illustrative = false, guest = false }: { id: WidgetId; count: number | null; wide: boolean; illustrative?: boolean; guest?: boolean }) {
  const info = widgetInfo[id], Icon = info.icon
  const line = count === null ? info.hint : count === 0 ? 'Nothing right now' : `${count} for you`
  const body = <>
    <span className="lw-tile__ic" aria-hidden="true"><Icon size={18} strokeWidth={1.75} /></span>
    <span className="lw-tile__txt"><span className="lw-tile__title">{info.label}</span><span className="lw-tile__meta">{line}</span></span>
  </>
  const cls = `lw-tile${wide ? ' lw-tile--wide' : ''}`
  if (illustrative) return <div className={cls} aria-label={`${info.label}: ${line}`}>{body}</div>
  return <Link className={`${cls} press`} to={guest && info.guestHref ? info.guestHref : info.href}>{body}</Link>
}

/**
 * The part of Today that follows the layout, in the layout's order. "Waiting on others" and
 * "Coming up" are full lists (the caller renders them); every other section is a shortcut tile.
 * Wide tiles take a full row; half-width tiles sit two to a row.
 */
export function LayoutSections({ layout, items, waiting, calendar, illustrative = false, guest = false, label = 'Your sections' }: {
  layout: Layout; items: OverviewRow[]; waiting?: ReactNode; calendar?: ReactNode; illustrative?: boolean; guest?: boolean; label?: string
}) {
  if (!layout.widgets.length) return null
  return <div className="lw-grid" role="group" aria-label={label}>
    {layout.widgets.map(w => {
      if (w.id === 'waiting' && waiting !== undefined) return waiting ? <div key={w.id} className="lw-span">{waiting}</div> : null
      if (w.id === 'calendar' && calendar !== undefined) return calendar ? <div key={w.id} className="lw-span">{calendar}</div> : null
      return <WidgetTile key={w.id} id={w.id} count={widgetCount(w.id, items)} wide={w.size === 'wide'} illustrative={illustrative} guest={guest} />
    })}
  </div>
}
