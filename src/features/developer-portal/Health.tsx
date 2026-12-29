import { CircleAlert, CircleCheck } from 'lucide-react'
import { ChartCard, ChartGrid, RankedBars, Stats } from '../../components/charts'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { formatDate, timeAgo } from '../../lib/format'
import { plural } from '../feature-requests/parts'
import type { DeveloperHealth, DeveloperInsights } from './api'
import type { Part } from './DeveloperPortal'
import { channelName, msText, problems, sizeText, workerName } from './words'

/* Jobs and when they last ran, notification delivery, the database and the slowest calls. */
const sends = [{ key: 'sent', label: 'Sent' }, { key: 'failed', label: 'Failed' }]

export function HealthPanel({ health, insights, onRetry }: { health: Part<DeveloperHealth>; insights: Part<DeveloperInsights>; onRetry: () => void }) {
  if (health.state === 'loading') return <SectionLoader rows={6} label="Checking jobs and the database" />
  if (health.state === 'error') return <InlineError title="The health check did not load" onRetry={onRetry} />
  const i = insights.state === 'ready' ? insights.data : null
  const h = health.data
  if (!h) return <StageEmptyState framed art="noRequests" title="Not switched on yet" description="This page needs migration 20261227130000_developer_insights.sql." />
  const wrong = problems(h)
  const db = h.database
  const failed = i?.delivery.reduce((t, d) => t + d.failed, 0) ?? 0
  const sent = i?.delivery.reduce((t, d) => t + d.sent, 0) ?? 0
  return <div className="dp-view">
    <div className="dp-verdict" data-tone={wrong.length ? 'warn' : 'ok'}>
      {wrong.length ? <CircleAlert size={22} aria-hidden="true" /> : <CircleCheck size={22} aria-hidden="true" />}
      <div>{wrong.length ? wrong.map(w => <p key={w}>{w}</p>) : <p>Everything is running.</p>}<p className="fr-muted">Checked {timeAgo(h.at)}.</p></div>
    </div>
    {db ? <Stats items={[
      { label: 'Database size', value: sizeText(db.bytes), sub: h.tables?.[0] ? `Largest table uses ${sizeText(h.tables[0].bytes)}` : undefined },
      { label: 'Connections', value: `${db.connections} of ${db.maxConnections}`, sub: 'Open right now', tone: db.maxConnections && db.connections / db.maxConnections >= .8 ? 'warn' : undefined },
      ...(db.cacheHit !== null ? [{ label: 'Read from memory', value: `${db.cacheHit}%`, sub: 'Above 95% is healthy' }] : []),
      ...(i ? [{ label: 'Notifications failed', value: failed, sub: `${sent.toLocaleString('en-PH')} sent in 28 days` }] : []),
    ]} /> : null}
    <ChartGrid>
      <section className="ch" aria-labelledby="dp-jobs">
        <div className="ch__head"><div><h2 id="dp-jobs">Scheduled jobs</h2><p className="ch__say">When each one last ran.</p></div></div>
        <ul className="dp-jobs">
          {(h.workers ?? []).map(w => <li key={w.key}><span><b>{workerName[w.key]}</b><span>About every 15 minutes</span></span>
            <span data-tone={!w.lastRun || Date.parse(h.at) - Date.parse(w.lastRun) > 7_200_000 ? 'warn' : undefined}>{w.lastRun ? timeAgo(w.lastRun) : 'Never'}</span></li>)}
          {(h.scheduled ?? []).map(j => <li key={j.name}><span><b>{j.name}</b><span>{plural(j.runsToday, 'run')} in 24 hours, {j.failedToday ? `${j.failedToday} failed` : 'none failed'}</span></span>
            <span data-tone={j.status === 'failed' || !j.active ? 'warn' : undefined}>{!j.active ? 'Switched off' : j.lastRun ? timeAgo(j.lastRun) : 'Never'}</span></li>)}
        </ul>
      </section>
      {i ? <ChartCard title="Notification delivery" legend={sends}
        say={failed ? `${plural(failed, 'notification')} failed out of ${(sent + failed).toLocaleString('en-PH')} in the last 28 days.` : `All ${sent.toLocaleString('en-PH')} notifications went out in the last 28 days.`}
        empty={sent + failed ? false : 'No notifications were sent in the last 28 days.'}
        table={{ head: ['Channel', 'Sent', 'Failed', 'Waiting', 'Skipped'], rows: i.delivery.map(d => [channelName[d.channel], d.sent, d.failed, d.waiting, d.skipped]) }}>
        <RankedBars series={sends} rows={i.delivery.map(d => ({ key: d.channel, label: channelName[d.channel], values: { sent: d.sent, failed: d.failed }, note: d.failed ? `${d.failed} failed` : `${d.sent} sent` }))} />
      </ChartCard> : null}
      {h.slow ? <ChartCard title="Slowest calls" empty={h.slow.length ? false : 'No call has been used often enough to compare.'}
        say={h.slow[0] ? `${h.slow[0].name} takes ${msText(h.slow[0].meanMs)} on average${h.slowSince ? `, measured since ${formatDate(h.slowSince)}` : ''}.` : undefined}
        table={{ head: ['Call', 'Average ms', 'Slowest ms', 'Times used'], rows: h.slow.map(s => [s.name, s.meanMs, s.maxMs, s.calls]) }}>
        <RankedBars unit=" ms" series={[{ key: 'ms', label: 'Average' }]} rows={h.slow.map(s => ({ key: s.name, label: s.name, values: { ms: s.meanMs }, note: msText(s.meanMs) }))} />
      </ChartCard> : null}
      {h.tables?.length ? <ChartCard title="Largest tables" say={`${h.tables[0].table} is the largest, at ${sizeText(h.tables[0].bytes)}.`}
        table={{ head: ['Table', 'Size', 'Rows'], rows: h.tables.map(t => [t.table, sizeText(t.bytes), t.rows]) }}>
        <RankedBars unit=" KB" series={[{ key: 'kb', label: 'Size' }]} rows={h.tables.map(t => ({ key: t.table, label: t.table, values: { kb: Math.round(t.bytes / 1000) }, note: sizeText(t.bytes) }))} />
      </ChartCard> : null}
    </ChartGrid>
  </div>
}
