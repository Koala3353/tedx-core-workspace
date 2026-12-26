import { useState, type CSSProperties } from 'react'
import { ChevronDown } from 'lucide-react'
import { Link } from 'react-router'
import { addDays, daysBetween, labelDay, weekStart } from '../war-room/model'
import type { InsightDeliverable, Insights } from './api'
import { many } from './say'

const month = new Intl.DateTimeFormat('en-GB', { month: 'short', timeZone: 'UTC' })
const estimate = 14
const look = (d: InsightDeliverable) => d.state === 'accepted' ? 'done' : d.late ? 'late' : 'open'
export const deliverableWords = (d: InsightDeliverable) => d.state === 'accepted' ? 'Accepted' : d.late ? 'Late' : d.state === 'submitted' ? 'Waiting for an OK' : d.state === 'in_progress' ? 'In progress' : 'Not started'

/**
 * Deliverables over the weeks until the event, grouped by committee. Each committee row shows the span of its open
 * tasks; its deliverables open under it. The planning Gantt in the calendar stays the place to change dates.
 */
export function DeliverableGantt({ v }: { v: Insights }) {
  const groups = v.committees.map(c => ({ c, name: v.units.find(u => u.id === c.unitId)?.name ?? '', dated: v.deliverables.filter(d => d.unitId === c.unitId && d.due), undated: v.deliverables.filter(d => d.unitId === c.unitId && !d.due) }))
    .filter(g => g.c.end || g.dated.length || g.undated.length)
  const [closed, setClosed] = useState<Record<string, boolean>>({})
  const fold = v.deliverables.length > 24
  const event = v.eventOn && v.eventOn >= v.today ? v.eventOn : null
  const starts = [...groups.map(g => g.c.start), ...v.deliverables.map(d => d.start ?? (d.due ? addDays(d.due, -estimate) : null))].filter((x): x is string => !!x)
  const ends = [...groups.map(g => g.c.end), ...v.deliverables.map(d => d.due), event].filter((x): x is string => !!x)
  // Old start dates would squeeze the weeks that matter, so the chart begins at most four weeks back.
  const oldest = addDays(v.today, -28), first = [...starts, v.today].sort()[0]
  const from = weekStart(first < oldest ? oldest : first)
  const to = addDays([...ends, addDays(v.today, 28)].sort().at(-1)!, 3)
  const width = daysBetween(from, to)
  const at = (day: string) => Math.min(100, Math.max(0, daysBetween(from, day) / width * 100))
  const box = (start: string, end: string) => { const l = at(start), r = at(addDays(end, 1)); return { left: l + '%', width: Math.max(1, r - l) + '%' } as CSSProperties }
  const months: string[] = []
  for (let m = from.slice(0, 8) + '01'; m <= to; m = addDays(m, 32).slice(0, 8) + '01') if (m >= from) months.push(m)
  const lines = <>{months.map(m => <i key={m} className="ins-gantt__month" style={{ left: at(m) + '%' }} />)}<i className="ins-gantt__today" style={{ left: at(v.today) + '%' }} />{event ? <i className="ins-gantt__event" style={{ left: at(event) + '%' }} /> : null}</>

  return <div className="ins-gantt">
    <ul className="ch__legend"><li><i className="ch__key" style={{ '--c': 'var(--ch-1)' } as CSSProperties} aria-hidden="true" />Deliverable</li><li><i className="ch__key" style={{ '--c': 'var(--ch-2)' } as CSSProperties} aria-hidden="true" />Late</li><li><i className="ch__key" style={{ '--c': 'var(--ch-3)' } as CSSProperties} aria-hidden="true" />Accepted</li><li><i className="ch__key ins-gantt__key" aria-hidden="true" />Open tasks</li></ul>
    <div className="ins-gantt__row ins-gantt__axis" aria-hidden="true"><span /><div className="ins-gantt__track">
      {months.filter(m => Math.abs(at(m) - at(v.today)) > 9 && (!event || at(event) - at(m) > 18 || at(m) - at(event) > 4) && at(m) < 94).map(m => <span key={m} style={{ left: at(m) + '%' }}>{month.format(new Date(m + 'T00:00:00Z'))}</span>)}
      <b style={{ left: at(v.today) + '%' }}>Today</b>{event ? <b className="ins-gantt__end" style={{ left: at(event) + '%' }}>{labelDay(event)}</b> : null}</div></div>
    <ul>{groups.map(({ c, name, dated, undated }) => {
      const count = dated.length + undated.length, open = count > 0 && !(closed[c.unitId] ?? fold)
      const span = c.end ? `${many(c.open, 'open task')}, ${c.start && c.start !== c.end ? `${labelDay(c.start)} to ` : 'due '}${labelDay(c.end)}` : c.open ? `${many(c.open, 'open task')}, no dates` : 'No open tasks'
      const label = <><span className="ins-gantt__name">{name}</span><span className="ins-gantt__meta">{span}</span></>
      return <li key={c.unitId}>
        <div className="ins-gantt__row ins-gantt__row--unit">
          {count ? <button type="button" className="ins-gantt__label" aria-expanded={open} onClick={() => setClosed({ ...closed, [c.unitId]: open })}><span>{label}</span><span className="ins-gantt__meta">{count}<span className="visually-hidden"> {count === 1 ? 'deliverable' : 'deliverables'}</span></span><ChevronDown size={16} aria-hidden="true" /></button> : <div className="ins-gantt__label"><span>{label}</span></div>}
          <div className="ins-gantt__track" aria-hidden="true">{lines}{c.end ? <span className="ins-gantt__span" style={box(c.start ?? c.end, c.end)} /> : null}</div>
        </div>
        {open ? <ul>{[...dated, ...undated].map(d => <li key={d.id}><Link className="ins-gantt__row" to={'/deliverables/' + d.id}>
          <span className="ins-gantt__label"><span><span className="ins-gantt__title">{d.title}</span><span className="ins-gantt__meta">{deliverableWords(d)}{d.due ? `, due ${labelDay(d.due)}` : ', no due date'}{d.total ? `, ${d.done} of ${d.total} tasks done` : ''}</span></span></span>
          <span className="ins-gantt__track" aria-hidden="true">{lines}{d.due ? <span className="ins-gantt__bar" data-look={look(d)} data-guess={d.start ? undefined : ''} style={box(d.start ?? addDays(d.due, -estimate), d.due)}>{d.total && d.state !== 'accepted' ? <i style={{ width: d.done / d.total * 100 + '%' }} /> : null}</span> : null}</span>
        </Link></li>)}</ul> : null}
      </li>
    })}</ul>
  </div>
}
