import { formatDateTime, formatDay } from '../shared/dates'
import type { DeliverableDetail } from './api'

export function dateLabel(at: string | null, on: string | null): string {
  return at ? formatDateTime(at) : formatDay(on)
}

/** The facts that don't change what happens next. The owner, due date and committee are at the top of the page. */
export function DeliverableFacts({ item }: { item: DeliverableDetail }) {
  const moved = (item.originalDueAt ?? item.originalDueOn) !== (item.dueAt ?? item.dueOn)
  return <>
    {item.details ? <>
      <h3 className="dv-h">What it is for</h3><p className="record-text">{item.details.outcome ?? 'This isn\'t written yet.'}</p>
      <h3 className="dv-h">Working notes</h3><p className="record-text">{item.details.body || 'There are no notes yet.'}</p>
    </> : null}
    <dl className="deliverable-facts">
      <div><dt>Phase</dt><dd>{item.phase ?? 'Not set'}</dd></div>
      <div><dt>Committees helping</dt><dd>{item.supportingUnits.map(u => u.name).join(', ') || 'None'}</dd></div>
      {moved ? <div><dt>First due date</dt><dd>{dateLabel(item.originalDueAt, item.originalDueOn)}</dd></div> : null}
      <div><dt>Last updated</dt><dd><time dateTime={item.updatedAt}>{dateLabel(item.updatedAt, null)}</time></dd></div>
    </dl>
  </>
}
