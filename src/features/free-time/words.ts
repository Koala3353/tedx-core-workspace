const manila = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'Asia/Manila' })
const long = new Intl.DateTimeFormat('en-GB', { weekday: 'long', day: 'numeric', month: 'short', timeZone: 'Asia/Manila' })
const at = (value: string) => new Date(value.length === 10 ? value + 'T00:00:00+08:00' : value)
/** "8 Mar" */
export const formatDay = (value: string) => manila.format(at(value))
/** "Monday 8 Mar" */
export const formatLongDay = (value: string) => long.format(at(value)).replace(',', '')
/** "Ana, Ben and 3 others" */
export function names(list: string[], max = 4): string {
  const first = list.map(n => n.split(' ')[0])
  if (first.length > max) return `${first.slice(0, max - 1).join(', ')} and ${first.length - max + 1} others`
  return first.length < 2 ? first.join('') : `${first.slice(0, -1).join(', ')} and ${first[first.length - 1]}`
}
const time = new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })
/** "Monday 28 Dec, 5:00 PM to 6:00 PM", or just the day for an all-day event. */
export function eventWhen(e: { allDay: boolean; startOn: string | null; startsAt: string | null; endsAt: string | null }): string {
  if (e.allDay || !e.startsAt || !e.endsAt) return e.startOn ? formatLongDay(e.startOn) : ''
  const same = formatDay(e.startsAt) === formatDay(e.endsAt)
  return `${formatLongDay(e.startsAt)}, ${time.format(at(e.startsAt))} to ${same ? '' : formatLongDay(e.endsAt) + ', '}${time.format(at(e.endsAt))}`
}
