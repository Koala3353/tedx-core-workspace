import { cachedRead, prefetchRead, useCachedRead, type CachedState } from '../../lib/readCache'
import type { OverviewApi, OverviewResult } from '../overview/api'
import type { AnnouncementPage, AnnouncementsApi } from '../announcements/api'
import type { CalendarApi, CalendarResult } from '../calendar/api'
import type { TasksApi, TaskItem } from '../tasks/api'
import { comingUpWindow } from './model'

/**
 * The reads behind Today, Work and Event, named once so the pages and link-intent prefetch share
 * one cache entry (Today and Work both show read_overview; Today and Event the next three weeks).
 */
export type PageRead<T> = { name: string; args: readonly unknown[]; load: () => Promise<T> }

export const overviewRead = (api: OverviewApi, termId: string): PageRead<OverviewResult> =>
  ({ name: 'overview.read', args: [termId], load: () => api.read(termId) })

export const announcementsRead = (api: AnnouncementsApi, termId: string): PageRead<AnnouncementPage> =>
  ({ name: 'announcements.list', args: [termId, 1], load: () => api.list(termId, 1) })

/** The next three weeks of dates (from today in Manila), as Today and the Event hub show them. */
export function comingUpRead(api: CalendarApi, termId: string, range = comingUpWindow()): PageRead<CalendarResult> {
  return { name: 'calendar.read', args: [termId, range.from, range.to, null, 1], load: () => api.read(termId, range.from, range.to, null, 1) }
}

/** Stale-while-revalidate for one page read; `read` null skips it. */
export function usePageRead<T>(read: PageRead<T> | null, epoch = 0): CachedState<T> {
  return useCachedRead(read?.name ?? '', read ? read.args : null, read ? read.load : rejectMissing as () => Promise<T>, epoch)
}
const rejectMissing = () => Promise.reject(new Error('unavailable'))

export const prefetchPageRead = <T,>(read: PageRead<T>) => prefetchRead(read.name, read.args, read.load)

/**
 * Task detail shared by the record access check, the task page and row prefetch. A result less
 * than 5 s old (and from after the last write) is reused, so opening a task reads it once.
 */
export function cachedTaskDetail(api: TasksApi): TasksApi {
  const detail = api.detail
  if (!detail) return api
  return { ...api, detail: (id: string): Promise<TaskItem | null> => cachedRead('tasks.detail', [id], () => detail(id), { maxAgeMs: 5_000 }) }
}
