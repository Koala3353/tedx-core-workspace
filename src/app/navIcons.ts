import { Bell, BookOpen, Code2, Boxes, BriefcaseBusiness, Building2, CalendarDays, ChartColumn, CircleHelp, CircleUser, Clapperboard, Contact, EyeOff, FileText, ChartGantt, Handshake, Inbox, LayoutList, ListChecks, MapPin, Megaphone, MessageCircleHeart, Mic, Milestone, Newspaper, Package, Presentation, QrCode, Search, Send, Settings, Share2, Siren, Sprout, Stamp, Sun, Ticket, Trophy, UserCog, UserPlus, Users, Wallet, type LucideIcon } from 'lucide-react'
import type { TabId } from './navigation'

/** One icon per navigation item id; unknown ids fall back to a document. */
const navIcons: Record<string, LucideIcon> = {
  visibility: EyeOff,
  overview: Sun,
  notifications: Bell,
  announcements: Newspaper,
  work: LayoutList,
  tasks: ListChecks,
  deliverables: Package,
  working: Handshake,
  requests: Send,
  department: Inbox,
  inbox: Inbox,
  search: Search,
  event: Ticket,
  calendar: CalendarDays,
  timeline: ChartGantt,
  progress: Milestone,
  publicity: Megaphone,
  inventory: Boxes,
  guests: UserPlus,
  team: Users,
  people: Contact,
  committee: Users,
  resources: BookOpen,
  desk: BriefcaseBusiness,
  finance: Wallet,
  signoff: Stamp,
  feedback: MessageCircleHeart,
  mentoring: Sprout,
  reports: ChartColumn,
  admin: Settings,
  developer: Code2,
  shared: Share2,
  account: CircleUser,
  'my-part': Mic,
  help: CircleHelp,
  'event-info': MapPin,
  // Hub slots and pages without a navigation item.
  'event.warRoom': Siren,
  'event.runOfShow': Clapperboard,
  'event.contestBoard': Trophy,
  'event.tedifyBoard': Presentation,
  'team.setup': UserCog,
  'team.whoToAsk': CircleHelp,
  'team.committeePages': Building2,
  speakers: Mic,
  qr: QrCode,
}

const tabIcons: Record<TabId, LucideIcon> = { today: Sun, work: LayoutList, event: Ticket, team: Users, desk: BriefcaseBusiness, tasks: ListChecks, calendar: CalendarDays, help: CircleHelp }

export function navIcon(id: string): LucideIcon { return navIcons[id] ?? FileText }
export function tabIcon(id: TabId): LucideIcon { return tabIcons[id] }

/**
 * Bottom-bar icons, drawn inline so the selected tab can fill in (Stage, option A "Spotlight").
 * `f` shapes take a fill when selected; `d` details switch their stroke to the bar colour so they
 * cut through the fill. 24px grid, 1.75 stroke, from the approved prototype.
 */
export type BarShape = { tag: 'path' | 'circle' | 'rect'; part?: 'f' | 'd'; attrs: Record<string, string | number> }
const p = (d: string, part?: 'f' | 'd'): BarShape => ({ tag: 'path', part, attrs: { d } })
export const barIcons: Record<TabId, BarShape[]> = {
  today: [{ tag: 'circle', part: 'f', attrs: { cx: 12, cy: 12, r: 4.2 } }, p('M12 2v2M12 20v2M4.93 4.93l1.41 1.41M17.66 17.66l1.41 1.41M2 12h2M20 12h2M6.34 17.66l-1.41 1.41M19.07 4.93l-1.41 1.41')],
  tasks: [{ tag: 'rect', part: 'f', attrs: { x: 3.5, y: 3.5, width: 17, height: 17, rx: 5 } }, p('m8.2 12.4 2.6 2.6 5-5.4', 'd')],
  calendar: [{ tag: 'rect', part: 'f', attrs: { x: 3, y: 4.5, width: 18, height: 17, rx: 3.5 } }, p('M16 2.5v4M8 2.5v4'), p('M3.5 10.5h17', 'd')],
  help: [p('M7.9 20A9 9 0 1 0 4 16.1L2 22Z', 'f'), p('M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3M12 17h.01', 'd')],
  team: [{ tag: 'circle', part: 'f', attrs: { cx: 9, cy: 7, r: 4 } }, p('M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2Z', 'f'), p('M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75')],
  work: [{ tag: 'rect', part: 'f', attrs: { x: 2, y: 7, width: 20, height: 14, rx: 3 } }, p('M16 7V5a2 2 0 0 0-2-2h-4a2 2 0 0 0-2 2v2'), p('M2.5 13h19', 'd')],
  event: [p('M2 9a3 3 0 0 1 0 6v2a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2v-2a3 3 0 0 1 0-6V7a2 2 0 0 0-2-2H4a2 2 0 0 0-2 2Z', 'f'), p('M13 5v2M13 17v2M13 11v2', 'd')],
  desk: [{ tag: 'rect', part: 'f', attrs: { x: 3, y: 3, width: 7, height: 7, rx: 2 } }, { tag: 'rect', part: 'f', attrs: { x: 14, y: 3, width: 7, height: 7, rx: 2 } }, { tag: 'rect', part: 'f', attrs: { x: 14, y: 14, width: 7, height: 7, rx: 2 } }, { tag: 'rect', part: 'f', attrs: { x: 3, y: 14, width: 7, height: 7, rx: 2 } }],
}
