import { useShellServices } from '../../app/shellServices'
import { usePageRead } from '../today/reads'
import { teamHoursRead } from './api'
import { awayOn } from './team'
import { formatDay } from './words'

/** Tells a head when the person they picked has exams or is away on the due date. Shows nothing otherwise. */
export function AwayHint({ termId, memberId, date }: { termId: string; memberId: string; date: string }) {
  const api = useShellServices().gateway?.freeTime
  const team = usePageRead(api && memberId && date ? teamHoursRead(api, termId) : null).value
  const person = team?.people.find(p => p.memberId === memberId), away = person && awayOn(person, date)
  if (!person || !away) return null
  const until = away.to === away.from ? `on ${formatDay(away.from)}` : `from ${formatDay(away.from)} to ${formatDay(away.to)}`
  return <p className="field-hint" role="status" style={{ color: 'var(--warn)' }}>{person.name.split(' ')[0]} {away.kind === 'exams' ? 'has exams' : 'is away'} {until}, so another date may work better.</p>
}
