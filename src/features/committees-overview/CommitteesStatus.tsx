import { Link, useNavigate, useRouteLoaderData } from 'react-router'
import { StatusPill } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { useBoard } from '../committee-pages/useBoard'
import type { Board, BoardDeliverable, BoardUnit } from '../committee-pages/board'
import { health, healthLabel, healthRank, healthTone, labelDay, worst, type Health } from '../war-room/model'
import type { WarRoomApi } from '../war-room/api'
import './committees-overview.css'

type Line = { unit: BoardUnit; heads: string; done: number; total: number; late: number; undated: number; next: BoardDeliverable | null; health: Health | null }

/** One line per committee, worst first: behind, at risk, missing dates or a head, then the rest by name. */
export function committeeLines(board: Board): Line[] {
  const delivery = board.units.filter(unit => unit.delivery)
  const need = (line: Line) => healthRank[line.health ?? 'not_started'] >= 3 ? healthRank[line.health!] * 10 + line.late : !line.heads || line.undated ? 5 : 0
  return (delivery.length ? delivery : board.units).map(unit => {
    const mine = board.deliverables.filter(d => d.unitId === unit.id && d.state !== 'cancelled')
    const open = mine.filter(d => d.state !== 'accepted')
    return {
      unit, heads: unit.people.filter(person => person.role === 'head').map(person => person.name).join(', '),
      done: mine.reduce((n, d) => n + (d.tasksTotal ? d.tasksDone : d.state === 'accepted' ? 1 : 0), 0), total: mine.reduce((n, d) => n + (d.tasksTotal || 1), 0),
      late: open.filter(d => d.dueOn !== null && d.dueOn < board.today).length, undated: open.filter(d => d.dueOn === null).length,
      next: open.filter(d => d.dueOn !== null && d.dueOn >= board.today).sort((a, b) => a.dueOn!.localeCompare(b.dueOn!))[0] ?? null,
      health: worst(mine.map(d => health(d, board.today))),
    }
  }).sort((a, b) => need(b) - need(a) || a.unit.name.localeCompare(b.unit.name))
}

/** All committees > Status. */
export function CommitteesStatus({ api }: { api?: WarRoomApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const navigate = useNavigate()
  const { board, error, unavailable, reload } = useBoard(api?.board, context && !isGuest(context) ? context.termId : null)
  if (!board) return unavailable ? <StageEmptyState framed art="offline" title="Committee status isn't available" description="The connection isn't available right now. Please try again later." />
    : error ? <InlineError title="Couldn't load the committees" description={error} onRetry={reload} /> : <SectionLoader rows={8} label="Loading every committee" />
  const lines = committeeLines(board)
  if (!lines.length) return <StageEmptyState framed art="nothingAssigned" title="No committees yet" description="Add the committees first. Their progress follows after that." action={<Link className="button button--secondary" to="/admin?view=committees">Set up committees</Link>} />
  const charts = context && !isGuest(context) && ['admin.configure', 'roles.manage'].some(c => context.capabilities.includes(c))
  return <>{charts ? <p className="co-charts"><Link to="/reports">See the charts in Reports</Link></p> : null}<table className="co-table">
    <caption className="visually-hidden">How each committee is doing, most urgent first</caption>
    <thead><tr><th scope="col">Committee</th><th scope="col">Head</th><th scope="col">Work done</th><th scope="col">Late</th><th scope="col">Next deliverable</th><th scope="col">Status</th></tr></thead>
    <tbody>{lines.map(line => {
      const percent = line.total ? Math.round(line.done / line.total * 100) : 0
      const page = '/team/committees/' + encodeURIComponent(line.unit.code)
      // Anywhere on the row opens the committee; the name stays the real link for keyboards and new tabs.
      return <tr key={line.unit.id} onClick={event => { if (!(event.target as Element).closest('a') && !window.getSelection()?.toString()) void navigate(page) }}>
        <th scope="row"><Link to={page}>{line.unit.name}</Link></th>
        <td data-label="Head">{line.heads || <span className="co-warn">No head yet</span>}</td>
        <td data-label="Work done">{line.total ? <span className="co-done"><span className="co-bar" aria-hidden="true"><i style={{ width: percent + '%' }} /></span><span className="tnum">{line.done} of {line.total}</span></span> : <span className="co-none">Nothing yet</span>}</td>
        <td data-label="Late" className="tnum">{line.late ? <Link className="co-late" to={'/deliverables?overdue=1&unit=' + line.unit.id}>{line.late}</Link> : <span className="co-none">0</span>}</td>
        <td data-label="Next">{line.next ? <Link to={'/deliverables/' + line.next.id}>{line.next.title}<span className="co-day">{labelDay(line.next.dueOn!)}</span></Link> : <span className="co-none">{line.undated ? `${line.undated} without a date` : 'Nothing coming up'}</span>}</td>
        <td data-label="Status">{line.health ? <StatusPill state={line.health} tone={healthTone[line.health]} label={healthLabel[line.health]} /> : <span className="co-none">No deliverables</span>}</td>
      </tr>
    })}</tbody>
  </table></>
}
