import { useMemo } from 'react'
import { CalendarDays, CalendarPlus, CircleCheckBig, Flag, FolderOpen, LayoutGrid, ListChecks, Send, UserPlus, Users } from 'lucide-react'
import { Row } from '../../components/stage'
import type { OverviewApi } from '../overview/api'
import { overviewRead, usePageRead } from '../today/reads'
import type { LearnerRole } from '../onboarding/role'

type Job = { title: string; how: string; to: string; icon: typeof Send; for?: LearnerRole[] }
const leads: LearnerRole[] = ['head', 'pm']

/** The most common jobs, answered in one line each. Every row opens the screen that does it. */
const jobs: Job[] = [
  { icon: ListChecks, title: 'Finish a task', how: 'Open it, do the work, then press Mark done and slide to confirm.', to: '/tasks' },
  { icon: Flag, title: 'Say you are stuck', how: 'Open the task and press I\'m stuck, and your head sees why.', to: '/tasks' },
  { icon: UserPlus, title: 'Assign work', how: 'Write the task, pick who does it and when it is due.', to: '/tasks?new=1', for: leads },
  { icon: CircleCheckBig, title: 'Approve work', how: 'Accept it, or send it back with a note.', to: '/approve', for: ['head', 'pm', 'checker'] },
  { icon: CalendarPlus, title: 'Give tasks a date', how: 'Your committee page lists the ones without one.', to: '/committee', for: ['head'] },
  { icon: LayoutGrid, title: 'See every committee', how: 'The ones with late work are at the top.', to: '/committees', for: ['pm'] },
  { icon: Send, title: 'Ask another committee', how: 'Pick what you need, and your request goes to the right people.', to: '/help' },
  { icon: FolderOpen, title: 'Find a file', how: 'Drive folders, trackers and group chats are in Files and links.', to: '/files' },
  { icon: CalendarDays, title: 'Check what is coming up', how: 'Meetings, deadlines and event dates are on one calendar.', to: '/calendar' },
  { icon: Users, title: 'Find a person', how: 'Everyone on the team, with how to reach them.', to: '/people' },
]

export function Jobs({ role, overview, term }: { role: LearnerRole; overview?: OverviewApi; term: string }) {
  const read = usePageRead(overview ? overviewRead(overview, term) : null)
  // Straight to the one task that is open, when there is only one to choose.
  const only = useMemo(() => {
    const mine = read.value?.items.filter(row => row.source === 'task' && row.lane === 'actionable' && row.state !== 'ready_for_review') ?? []
    return mine.length === 1 ? '/tasks/' + mine[0].id : null
  }, [read.value])
  return <section className="resources-jobs" aria-labelledby="jobs-title">
    <h2 id="jobs-title">What do you want to do?</h2>
    <ul className="st-list resources-jobs__list">
      {jobs.filter(job => !job.for || job.for.includes(role)).map(job => <Row key={job.title} icon={<job.icon />} title={job.title} meta={job.how} to={job.to === '/tasks' && only ? only : job.to} />)}
    </ul>
  </section>
}
