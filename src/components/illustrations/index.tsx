import { Bell, Megaphone, CalendarDays, ClipboardList, Folder, Inbox, LayoutGrid, Link2, Lock, MessageCircle, Mic, Power, Search, Share2, Users } from 'lucide-react'
import { DotShape, type DotPicture } from '../stage/DotShape'

/**
 * Pictures for empty states, all made of the portal's red dots: they rise, form the picture once and stay put.
 * Decorative only: always aria-hidden. New pages should prefer StageEmptyState art="...".
 */
export type IllustrationProps = { size?: number; className?: string }
const draw = (picture: DotPicture) => function Picture({ size = 112, className }: IllustrationProps) {
  return <DotShape className={'st-picture' + (size < 100 ? ' st-picture--small' : '') + (className ? ' ' + className : '')} picture={picture} motion="none" enter="rise" dots={size < 100 ? 200 : 280} rest={3} />
}

export const EmptyInbox = draw(Inbox)
export const EmptyCalendar = draw(CalendarDays)
export const EmptyTasks = draw(ClipboardList)
export const EmptyLinks = draw(Link2)
export const EmptySearch = draw(Search)
export const EmptyPeople = draw(Users)
export const EmptyBoard = draw(LayoutGrid)
export const AllDone = draw('done')
export const NothingShared = draw(Share2)
export const NotSwitchedOn = draw(Power)
export const EmptyStage = draw(Mic)
export const EmptyAnnouncements = draw(Megaphone)
export const EmptyNotifications = draw(Bell)
export const EmptyFiles = draw(Folder)
export const EmptyComments = draw(MessageCircle)
export const NoAccess = draw(Lock)
