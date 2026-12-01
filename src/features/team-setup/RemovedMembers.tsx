import { useState } from 'react'
import { Avatar, Button, Disclosure, Row, RowList, StageEmptyState, confirmSheet, toast } from '../../components/stage'
import { formatDateTime, timeAgo } from '../../lib/format'
import type { RemovedMember, RemovedMembers as Removed } from './api'
import { RestoreSummary, firstName, removedMeta } from './removal'

/**
 * People whose membership ended this term, each with Restore (confirm sheet, then restoreMember).
 * The removal history sits under a disclosure.
 */
export function RemovedMembers({ data, restore }: { data: Removed; restore: (member: RemovedMember) => Promise<string | null> }) {
  const [busy, setBusy] = useState<string | null>(null)

  function ask(member: RemovedMember) {
    void (async () => {
      const first = firstName(member.name)
      const ok = await confirmSheet({ title: `Restore ${member.name}?`, body: <RestoreSummary member={member} />, confirmLabel: `Restore ${first}`, cancelLabel: 'Cancel' })
      if (!ok) return
      setBusy(member.membershipId)
      const error = await restore(member)
      setBusy(null)
      if (error) toast(error, { tone: 'error' })
    })()
  }

  return <div className="ts-removed">
    {data.members.length ? <RowList label="Removed people">
      {data.members.map(m => <Row key={m.removalId} icon={<Avatar name={m.name} size="sm" />} title={m.name}
        meta={<>{removedMeta(m, timeAgo)}{m.work.length ? <span className="ts-removed__work"> · {m.work.length} item{m.work.length === 1 ? '' : 's'} waiting for a new owner</span> : null}</>}
        value={m.canRestore && data.canRestore
          ? <Button size="sm" variant="secondary" pending={busy === m.membershipId} pendingLabel="Restoring…" onClick={() => ask(m)} aria-label={`Restore ${m.name}`}>Restore</Button>
          : <span className="ts-muted">Can't restore</span>} />)}
    </RowList> : <StageEmptyState compact title="No one has been removed this term" description="When you remove someone, they show up here so you can bring them back." />}
    {data.history.length ? <Disclosure title="Removal history" meta={data.history.length}>
      <ul className="ts-history">{data.history.map((h, i) => <li key={h.membershipId + h.at + i}>
        <span>{h.kind === 'removed' ? `${h.byName} removed ${h.name}` : `${h.byName} restored ${h.name}`}{h.reason ? ` · ${h.reason}` : ''}</span>
        <time className="ts-muted" dateTime={h.at}>{formatDateTime(h.at)}</time>
      </li>)}</ul>
    </Disclosure> : null}
  </div>
}
