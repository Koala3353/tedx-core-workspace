import { Link } from 'react-router'
import { AlertTriangle } from 'lucide-react'
import { ChartCard, ChartGrid, RankedBars, Stats, TrendChart } from '../../components/charts'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { formatDate, timeAgo } from '../../lib/format'
import { allFeatureKinds, featureStatuses, type FeatureRequestSummary } from '../feature-requests/api'
import { byWait, waitsForDeveloper } from '../feature-requests/DeveloperInbox'
import { kindIcon, kindLabel, kindPlural, plural, statusText } from '../feature-requests/parts'
import type { DeveloperHealth, DeveloperInsights, DeveloperOverview } from './api'
import type { Part } from './DeveloperPortal'
import { hoursText, problems, shortDay, ticketPath, weakChannels } from './words'

/* What needs the developer now, then how things have been going. */
const flow = [{ key: 'in', label: 'Came in' }, { key: 'closed', label: 'Closed' }]
const areaSeries = [{ key: 'open', label: 'Open' }, { key: 'closed', label: 'Closed' }]
const SHOWN = 5

export function OverviewPanel({ data: o, tickets, insights, health, onRetry }: {
  data: DeveloperOverview; tickets: Part<FeatureRequestSummary[]>; insights: Part<DeveloperInsights>; health: Part<DeveloperHealth>; onRetry: () => void
}) {
  const i = insights.state === 'ready' ? insights.data : null
  const h = health.state === 'ready' ? health.data : null
  const since = new Map(i?.tickets.waiting.map(w => [w.id, w.since]))
  const all = tickets.state === 'ready' ? tickets.data ?? [] : []
  const started = (t: FeatureRequestSummary) => since.get(t.id) ?? t.updatedAt
  const waiting = all.filter(t => waitsForDeveloper(t, false)).sort(byWait)
  const oldest = waiting.map(started).sort()[0]
  const wrong = h ? problems(h) : []
  const weak = i ? weakChannels(i) : []
  const newErrors = i ? i.errors.newSinceYesterday : o.errors.newThisWeek

  return <div className="dp-view">
    <Stats items={[
      { label: 'Waiting for you', value: o.attention, to: '?view=inbox&status=waiting', tone: o.attention ? 'warn' : undefined, sub: oldest ? `Oldest from ${timeAgo(oldest)}` : 'Nobody is waiting' },
      { label: i ? 'New errors since yesterday' : 'New errors this week', value: newErrors, to: '?view=errors', tone: newErrors ? 'warn' : undefined, sub: `${plural(o.errors.groups, 'open cause')}` },
      ...(health.state !== 'ready' || h ? [{ label: 'Services', value: h ? (wrong.length ? plural(wrong.length, 'problem') : 'Running') : health.state === 'loading' ? 'Checking' : 'Not known', to: '?view=health', tone: wrong.length ? 'warn' as const : undefined,
        sub: wrong[0] ?? (h ? 'Jobs and database are fine' : health.state === 'loading' ? undefined : 'The check did not load') }] : []),
      ...(i ? [{ label: 'People this week', value: i.activity.peopleThisWeek, sub: `${i.activity.people} in the last 28 days` }] : [{ label: 'New this week', value: o.newThisWeek, sub: 'Tickets sent in 7 days' }]),
    ]} />

    <section className="fr-section" aria-labelledby="dp-now">
      <div className="fr-section__head"><h2 id="dp-now" className="fr-h2">Needs you now</h2>
        {waiting.length > SHOWN ? <Link className="fr-textbtn" to="?view=inbox&status=waiting">See all {waiting.length}</Link> : null}</div>
      {tickets.state === 'loading' ? <SectionLoader rows={3} label="Loading tickets" />
        : tickets.state === 'error' ? <InlineError title="The tickets did not load" onRetry={onRetry} />
        : waiting.length === 0 && !weak.length ? <StageEmptyState compact title="Nobody is waiting for you" description="There are no new reports or answers right now." />
        : <ul className="fr-rows">
          {waiting.slice(0, SHOWN).map(t => { const Icon = kindIcon[t.kind]
            return <li key={t.id}><Link className="fr-row fr-row--ticket" to={ticketPath(t.id)}>
              <Icon className="fr-row__icon" size={18} aria-label={kindLabel[t.kind]} />
              <span className="fr-row__txt"><span className="fr-row__title">{t.title}</span>
                <span className="fr-row__meta">{t.urgency === 'high' ? <span className="fr-urgent">Urgent</span> : null}<span>{t.requester.name} {t.status === 'new' && t.lastReplyFromDeveloper === null ? 'sent this' : 'answered'} {timeAgo(started(t))}</span></span></span>
            </Link></li> })}
          {weak.length ? <li><Link className="fr-row fr-row--ticket" to="?view=health"><AlertTriangle className="fr-row__icon" size={18} aria-hidden="true" /><span className="fr-row__txt"><span className="fr-row__title">Some notifications are not arriving</span>
            <span className="fr-row__meta">{weak.map(w => `${w.failed} failed by ${w.channel === 'device' ? 'phone alert' : w.channel}`).join(', ')}</span></span></Link></li> : null}
        </ul>}
    </section>

    {insights.state === 'error' ? <InlineError title="The statistics did not load" onRetry={onRetry} />
      : insights.state === 'ready' && !i ? <p className="fr-callout">More statistics show here once migration 20261227130000_developer_insights.sql is applied.</p> : null}
    {insights.state === 'loading' ? <SectionLoader rows={4} label="Loading statistics" /> : <ChartGrid>
      {i ? <Flow i={i} /> : null}
      <ChartCard title="Tickets by status" say={`${plural(o.counts.all - o.counts.done - o.counts.declined, 'ticket is', 'tickets are')} open out of ${o.counts.all}.`} empty={o.counts.all ? false : 'No tickets yet.'}
        table={{ head: ['Status', 'Tickets'], rows: featureStatuses.map(s => [statusText(s, undefined, true), o.counts[s]]) }}>
        <RankedBars series={[{ key: 'n', label: 'Tickets' }]} rows={featureStatuses.filter(s => o.counts[s]).map(s => ({ key: s, label: statusText(s, undefined, true), to: `?view=inbox&status=${s}`, values: { n: o.counts[s] } }))} />
      </ChartCard>
      <ChartCard title="Tickets by kind" say={kindSentence(o)} empty={o.counts.all ? false : 'No tickets yet.'} table={{ head: ['Kind', 'Tickets'], rows: allFeatureKinds.map(k => [kindPlural[k], o.kinds[k]]) }}>
        <RankedBars series={[{ key: 'n', label: 'Tickets' }]} rows={[...allFeatureKinds].sort((a, b) => o.kinds[b] - o.kinds[a]).map(k => ({ key: k, label: kindPlural[k], to: `?view=inbox&status=all&kind=${k}`, values: { n: o.kinds[k] } }))} />
      </ChartCard>
      {i ? <>
        <ChartCard title="Tickets by part of the portal" legend={areaSeries} empty={i.tickets.areas.length ? false : 'No tickets yet.'}
          say={i.tickets.areas[0] ? `${areaName(i.tickets.areas[0].area)} gets the most, with ${plural(i.tickets.areas[0].open + i.tickets.areas[0].closed, 'ticket')}.` : undefined}
          table={{ head: ['Part', 'Open', 'Closed'], rows: i.tickets.areas.map(a => [areaName(a.area), a.open, a.closed]) }}>
          <RankedBars series={areaSeries} rows={i.tickets.areas.map(a => ({ key: a.area || '-', label: areaName(a.area), values: { open: a.open, closed: a.closed } }))} />
        </ChartCard>
        <ChartCard title="What breaks most" empty={i.errors.top.length ? false : 'No open errors right now.'}
          say={i.errors.top[0] ? `The top cause happened ${plural(i.errors.top[0].hits, 'time')} in all${i.errors.top[0].people ? ` and reached ${plural(i.errors.top[0].people, 'person', 'people')} in the last 8 days` : ''}.` : undefined}
          table={{ head: ['Error', 'Page', 'Times', 'People, 8 days'], rows: i.errors.top.map(e => [e.message, e.route, e.hits, e.people]) }}>
          <RankedBars series={[{ key: 'hits', label: 'Times' }]} rows={i.errors.top.map(e => ({ key: e.fingerprint, label: e.message.length > 80 ? e.message.slice(0, 78) + '...' : e.message,
            to: `?view=errors&q=${encodeURIComponent(e.message.slice(0, 60))}`, values: { hits: e.hits }, note: plural(e.hits, 'time') }))} />
        </ChartCard>
        <ChartCard wide title="People using the workspace" say={`${plural(i.activity.peopleThisWeek, 'person', 'people')} opened it in the last 7 days.`} empty={i.activity.people ? false : 'Nobody has opened it in the last 28 days.'}
          table={{ head: ['Day', 'People'], rows: i.activity.days.map(d => [formatDate(d.day), d.people]) }}>
          <TrendChart kind="lines" label="People per day" height={180} series={[{ key: 'people', label: 'People' }]} points={i.activity.days.map(d => ({ label: shortDay(d.day), values: { people: d.people } }))} />
        </ChartCard>
      </> : null}
    </ChartGrid>}
  </div>
}

function Flow({ i }: { i: DeveloperInsights }) {
  const t = i.tickets
  const came = t.weeks.reduce((n, w) => n + w.in, 0), closed = t.weeks.reduce((n, w) => n + w.closed, 0)
  return <ChartCard wide title="Tickets per week" legend={flow} say={`${came} came in and ${closed} were closed in the last 8 weeks.`} empty={came + closed ? false : 'No tickets in the last 8 weeks.'}
    table={{ head: ['Week of', 'Came in', 'Closed'], rows: t.weeks.map(w => [formatDate(w.week), w.in, w.closed]) }}>
    <TrendChart kind="lines" label="Tickets in and closed per week" height={180} series={flow} points={t.weeks.map(w => ({ label: shortDay(w.week), values: { in: w.in, closed: w.closed } }))} />
    <p className="dp-pace">Half of the people who wrote got a first answer within <b>{hoursText(t.firstReplyHours)}</b>, and half of the finished tickets were closed within <b>{hoursText(t.closeHours)}</b>. This covers the last 90 days.</p>
  </ChartCard>
}

const areaName = (a: string) => !a || a === 'Somewhere else' ? 'No page given' : a.startsWith('Client error') ? 'Made from an error' : a
function kindSentence(o: DeveloperOverview) {
  const top = [...allFeatureKinds].sort((a, b) => o.kinds[b] - o.kinds[a])[0]
  return `${kindPlural[top]} are the most common, with ${o.kinds[top]} of ${o.counts.all}.`
}
