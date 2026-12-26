import { useEffect, useState } from 'react'
import { CalendarPlus } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import type { TeamCalendar } from '../../lib/clientState'
import './reach.css'

/** Google's own "add this calendar" link: cid is the calendar id in base64, without padding. */
export function googleAddUrl(calendarId: string): string {
  const cid = btoa(calendarId).replace(/=+$/, '')
  return 'https://calendar.google.com/calendar/u/0?cid=' + encodeURIComponent(cid)
}

/** The shared team calendar, once per page. undefined while loading, null when none is connected. */
export function useTeamCalendar(term: string | undefined): TeamCalendar | null | undefined {
  const { clientState } = useShellServices()
  const [value, setValue] = useState<TeamCalendar | null | undefined>(undefined)
  useEffect(() => {
    if (!term || !clientState?.teamCalendar) { setValue(null); return }
    let live = true
    void clientState.teamCalendar(term).then(result => { if (live) setValue(result) }, () => { if (live) setValue(null) })
    return () => { live = false }
  }, [term, clientState])
  return value
}

/**
 * "Add the team calendar": one link that adds the shared Google Calendar the workspace already fills
 * (meetings, deadlines and event dates) to the person's own Google Calendar. Shown in Settings >
 * Connections and on Calendar. Says nothing while no calendar is connected, unless `explain`.
 */
export function TeamCalendarLink({ term, explain = false, compact = false }: { term: string; explain?: boolean; compact?: boolean }) {
  const { clientState } = useShellServices()
  const calendar = useTeamCalendar(term)
  if (calendar === undefined) return explain ? <p className="muted" role="status">Checking the team calendar…</p> : null
  if (!calendar) return explain ? <p className="muted">The team calendar isn't connected yet, but meetings and deadlines are still on Calendar.</p> : null
  return <div className={'team-calendar' + (compact ? ' team-calendar--compact' : '')}>
    {compact ? null : <p>See every meeting, deadline and event date in your own Google Calendar, next to your classes. It updates on its own.</p>}
    <a className={'button button--sm' + (compact ? ' button--secondary' : '')} href={googleAddUrl(calendar.calendarId)} target="_blank" rel="noopener noreferrer"
      onClick={() => { void clientState?.recordReach?.('calendar') }}>
      <CalendarPlus size={16} strokeWidth={1.75} aria-hidden="true" /><span className="team-calendar__long">Add the team calendar</span><span className="team-calendar__short" aria-hidden="true">Team calendar</span></a>
    {compact ? null : <p className="team-calendar__note">Opens Google Calendar with your school account. If it says you don't have access, ask a PM to share {calendar.label || 'the team calendar'} with you.</p>}
  </div>
}
