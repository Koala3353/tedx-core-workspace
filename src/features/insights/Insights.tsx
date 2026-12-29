import { uuidPattern as uuid } from '../../lib/uuid'
import { useCallback, useEffect, useRef, useState } from 'react'
import { cachedRead, peekRead } from '../../lib/readCache'
import { Link, useSearchParams } from 'react-router'
import { ChartCard, ChartGrid, HeatMap, RankedBars, Stats, TrendChart, type Series } from '../../components/charts'
import { Button, Row, RowList, StatusPill } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { HowThisWorks } from '../shared/HowThisWorks'
import { RefreshButton } from '../shared/RefreshButton'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { formatDateTime, formatDue } from '../shared/dates'
import { labelDay } from '../war-room/model'
import type { Insights as Data, InsightsOutcome, InsightWork } from './api'
import { DeliverableGantt, deliverableWords } from './DeliverableGantt'
import { blocks, days, many, nameOf, sayAnswers, sayCommittees, sayDue, sayFlow, sayOne, sayPeople, sayReach, sayUsage, sayWaiting, sums, waitingName, weeksUntilEvent } from './say'
import './insights.css'

const periods = [4, 8, 12, 26]
const state: Series[] = [{ key: 'late', label: 'Late', slot: 2 }, { key: 'open', label: 'Open', slot: 1 }, { key: 'done', label: 'Done', slot: 3 }]
const load: Series[] = [{ key: 'late', label: 'Late', slot: 2 }, { key: 'open', label: 'Not late', slot: 1 }]
const wait: Series[] = [{ key: 'old', label: 'Over a week', slot: 2 }, { key: 'week', label: '2 to 7 days', slot: 1 }, { key: 'fresh', label: 'Under 2 days', slot: 3 }]
const answer: Series[] = [{ key: 'waiting', label: 'Still waiting', slot: 2 }, { key: 'slow', label: 'Took longer', slot: 1 }, { key: 'quick', label: 'Within 3 days', slot: 3 }]
const flow: Series[] = [{ key: 'added', label: 'Added', slot: 1 }, { key: 'finished', label: 'Finished', slot: 3 }]
const one: Series[] = [{ key: 'n', label: 'Tasks', slot: 1 }]

type State = { key: string; value: Data | null; problem: 'denied' | 'failed' | null }

/**
 * The dashboard on Reports. Project managers and admins see every committee; a head sees the committees they lead.
 * `onMissing` runs when the server function is not deployed yet, so Reports can show the weekly report instead.
 */
export function Insights({ read, onMissing }: { read: (unit: string | null, weeks: number) => Promise<InsightsOutcome>; onMissing: () => void }) {
  const [params, setParams] = useSearchParams()
  const unit = uuid.test(params.get('unit') ?? '') ? params.get('unit')! : ''
  const weeks = periods.includes(Number(params.get('weeks'))) ? Number(params.get('weeks')) : 8
  const key = unit + ':' + weeks
  const [data, setData] = useState<State>({ key: '', value: null, problem: null })
  const latest = useRef(0), missing = useRef(onMissing)
  useEffect(() => { missing.current = onMissing })
  const reload = useCallback(async () => {
    const call = ++latest.current
    const result = await cachedRead('reports.insights', [unit || null, weeks], () => read(unit || null, weeks))
    if (call !== latest.current) return
    if (result.kind === 'missing') { missing.current(); return }
    // A failed refresh keeps the numbers already on screen; a failed change of filter does not.
    setData(old => result.kind === 'ok' ? { key, value: result.value, problem: null } : { key, value: old.key === key ? old.value : null, problem: result.kind as 'denied' | 'failed' })
  }, [read, unit, weeks, key])
  // The last numbers for this choice show at once while the fresh ones load.
  useEffect(() => {
    const last = peekRead<Awaited<ReturnType<typeof read>>>('reports.insights', [unit || null, weeks])
    if (last?.kind === 'ok') setData(old => old.key === key && old.value ? old : { key, value: last.value, problem: null })
  }, [unit, weeks, key])
  useEffect(() => { void reload(); return () => { latest.current++ } }, [reload])
  useAutoRefresh(() => void reload(), { intervalMs: 5 * 60_000 })
  const change = (name: string, value: string) => { const next = new URLSearchParams(params); if (value) next.set(name, value); else next.delete(name); setParams(next, { replace: true }) }

  const v = data.value
  if (!v) return data.problem === 'denied' ? <StageEmptyState framed art="noAccess" title="These numbers aren't open to you" description="Project managers see every committee, and heads see the committee they lead." action={unit ? <Button variant="secondary" onClick={() => change('unit', '')}>Show my committees</Button> : undefined} />
    : data.problem ? <InlineError title="Couldn't load the dashboard" description="Check your connection and try again." onRetry={() => void reload()} /> : <SectionLoader rows={8} label="Loading the dashboard" />
  if (!v.units.length) return <StageEmptyState framed art="nothingAssigned" title="No committees yet" description="Add the committees first. Their progress follows after that." action={<Link className="button button--secondary" to="/admin?view=committees">Set up committees</Link>} />
  return <div className="ins" aria-busy={data.key !== key} data-stale={data.key !== key || undefined}>
    <div className="ins-filters" role="group" aria-label="Filters">
      {v.units.length > 1 ? <label><span>Committee</span><select value={unit} onChange={e => change('unit', e.target.value)}><option value="">{v.scope === 'all' ? 'Every committee' : 'All my committees'}</option>{v.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}</select></label> : <p className="ins-filters__only"><span>Committee</span><b>{v.units[0].name}</b></p>}
      <label><span>Period</span><select value={weeks} onChange={e => change('weeks', e.target.value === '8' ? '' : e.target.value)}>{periods.map(n => <option key={n} value={n}>Last {n} weeks</option>)}</select></label>
      <RefreshButton onRefresh={() => void reload()} updatedAt={v.asOf} />
    </div>
    {data.problem ? <p className="ins-note" role="status">We couldn't refresh just now. These are the numbers from {formatDateTime(v.asOf)}.</p> : null}
    <Dashboard v={v} unit={unit || (v.units.length === 1 ? v.units[0].id : '')} />
  </div>
}

function Dashboard({ v, unit }: { v: Data; unit: string }) {
  const s = sums(v), tasksHref = '/committee/tasks' + (unit ? '?unit=' + unit : '')
  const single = v.committees.length === 1
  const lateIn = v.committees.filter(c => c.late).length
  const busy = v.committees.filter(c => c.open || c.done)
  const ranked = [...busy].sort((a, b) => b.late - a.late || b.open - a.open || nameOf(v, a.unitId).localeCompare(nameOf(v, b.unitId)))
  const idle = v.committees.filter(c => !c.open && !c.done).map(c => nameOf(v, c.unitId))
  const dueWeeks = weeksUntilEvent(v), dueAt = (id: string, week: string) => v.due.find(d => d.unitId === id && d.week === week)?.n ?? 0
  const dueColumns = [...(v.due.some(d => d.week === 'late') ? [{ key: 'late', label: 'Late' }] : []), ...dueWeeks.map((w, i) => ({ key: w, label: 'Week of ' + labelDay(w), short: i === 0 || Number(w.slice(8)) <= 7 ? labelDay(w) : String(Number(w.slice(8))) })), ...(v.due.some(d => d.week === 'after') ? [{ key: 'after', label: 'After the event', short: 'After' }] : [])]
  const dueUnits = v.units.filter(u => v.due.some(d => d.unitId === u.id))
  const answers = [...v.answers].sort((a, b) => b.waiting + b.slow - a.waiting - a.slow || b.quick - a.quick)
  const waiting = [...v.waiting].sort((a, b) => b.oldestDays - a.oldestDays)
  const usage = v.usage?.state === 'available' ? v.usage.cells : []
  const byDay = (d: string, b: string) => usage.find(c => String(c.day) === d && String(c.block) === b)?.n ?? 0

  const status = single ? <ChartCard title="Where the tasks stand" say={busy.length ? sayOne(v) : undefined} empty={!busy.length && 'This committee has no tasks to show yet.'} more={{ to: tasksHref, label: 'Open committee tasks' }}
        table={{ head: ['Status', 'Tasks'], rows: [['Late', s.late], ['Due in 7 days', s.soon], ['Due later', s.open - s.late - s.soon - s.undated], ['No due date', s.undated], ['Done', s.done]] }}>
        <RankedBars series={one} rows={[['Late', s.late], ['Due in 7 days', s.soon], ['Due later', s.open - s.late - s.soon - s.undated], ['No due date', s.undated], ['Done', s.done]].map(([label, n]) => ({ key: String(label), label: String(label), values: { n: Number(n) } }))} />
      </ChartCard> : <ChartCard title="Which committees are falling behind" say={busy.length ? sayCommittees(v) : undefined} legend={state} empty={!busy.length && 'There are no committee tasks to show yet.'} more={{ to: '/committees', label: 'Open all committees' }}
        table={{ head: ['Committee', 'Late', 'Open, not late', 'Done', 'Stuck', 'No one assigned'], rows: ranked.map(c => [nameOf(v, c.unitId), c.late, c.open - c.late, c.done, c.stuck, c.unassigned]) }}>
        <RankedBars series={state} rows={ranked.map(c => ({ key: c.unitId, label: nameOf(v, c.unitId), to: '/committee/tasks?unit=' + c.unitId, values: { late: c.late, open: c.open - c.late, done: c.done }, note: c.late ? `${c.late} late` : `${c.open} open` }))} />
        {idle.length ? <p className="ins-note">No tasks yet: {idle.join(', ')}.</p> : null}
      </ChartCard>

  const flowCard = <ChartCard title="Is work getting finished faster than it is added" say={v.flow.some(f => f.added || f.finished) ? sayFlow(v) : undefined} legend={flow} empty={!v.flow.some(f => f.added || f.finished) && 'No tasks were added or finished in this period. A longer period may show more.'} more={{ to: tasksHref, label: 'Open the tasks' }}
        table={{ head: ['Week of', 'Added', 'Finished'], rows: v.flow.map(f => [labelDay(f.week), f.added, f.finished]) }}>
        <TrendChart kind="pairs" label="Tasks added and finished each week" series={flow} points={v.flow.map((f, i) => ({ label: i === v.flow.length - 1 ? 'This week' : labelDay(f.week), values: { added: f.added, finished: f.finished } }))} height={220} />
      </ChartCard>

  const dueCard = <ChartCard wide title="When deadlines pile up before the event" say={v.due.length ? sayDue(v) : undefined} empty={!v.due.length && `No open work has a due date yet.${s.undated ? ` ${many(s.undated, 'open task is', 'open tasks are')} missing one, and adding dates fills this chart.` : ''}`} more={{ to: '/calendar?view=gantt' + (unit ? '&unit=' + unit : ''), label: 'Open the Gantt chart' }}
        table={{ head: ['Week', ...(single ? ['Deadlines'] : [...dueUnits.map(u => u.code || u.name), 'Total'])], rows: dueColumns.map(c => [c.label, ...(single ? [] : dueUnits.map(u => dueAt(u.id, c.key))), dueUnits.reduce((n, u) => n + dueAt(u.id, c.key), 0)]) }}>
        {single ? <TrendChart label="Deadlines each week until the event" series={[{ key: 'n', label: 'Deadlines', slot: 1 }]} points={dueColumns.map(c => ({ label: c.key === 'late' || c.key === 'after' ? c.label : labelDay(c.key), values: { n: dueAt(dueUnits[0].id, c.key) } }))} height={200} />
          : <HeatMap label="Deadlines for each committee and week. Scroll sideways to see every week." rowHead="Committee" firstWidth="clamp(7rem, 18vw, 13rem)" cellWidth={36} rows={dueUnits.map(u => ({ key: u.id, label: u.name, to: '/committee/tasks?unit=' + u.id }))} columns={dueColumns} value={dueAt} />}
      </ChartCard>

  const waitCard = <ChartCard title="What is waiting for an OK" say={sayWaiting(v)} legend={wait} empty={!waiting.length && 'Nothing is waiting for an OK right now.'} more={{ to: '/approve', label: 'Open To approve' }}
        table={{ head: ['What', 'Under 2 days', '2 to 7 days', 'Over a week', 'Oldest, in days'], rows: waiting.map(w => [waitingName[w.kind], w.fresh, w.week, w.old, w.oldestDays]) }}>
        <RankedBars series={wait} rows={waiting.map(w => ({ key: w.kind, label: waitingName[w.kind], to: w.kind === 'task' ? tasksHref + (unit ? '&' : '?') + 'state=ready_for_review' : '/approve', values: { old: w.old, week: w.week, fresh: w.fresh } }))} />
      </ChartCard>

  const answerCard = <ChartCard title="Are requests between committees answered on time" say={answers.length ? sayAnswers(v) : undefined} legend={answer} empty={!answers.length && 'No committee asked another for anything in this period.'} more={{ to: '/approve?view=between', label: 'Open requests between committees' }}
        table={{ head: ['Receiving committee', 'Within 3 days', 'Took longer', 'Still waiting', 'Usual days to answer'], rows: answers.map(a => [nameOf(v, a.unitId), a.quick, a.slow, a.waiting, a.medianDays ?? 'No answers yet']) }}>
        <RankedBars series={answer} rows={answers.map(a => ({ key: a.unitId, label: nameOf(v, a.unitId), values: { waiting: a.waiting, slow: a.slow, quick: a.quick }, note: a.medianDays === null ? 'No answer yet' : `Usually ${a.medianDays} ${Number(a.medianDays) === 1 ? 'day' : 'days'}` }))} />
      </ChartCard>

  const ganttCard = <ChartCard wide title={single ? 'What the committee is making, and by when' : 'What each committee is making, and by when'} say={v.deliverables.length || v.committees.some(c => c.end) ? sayGantt(v) : undefined} empty={!v.deliverables.length && !v.committees.some(c => c.end) && 'There are no deliverables or dated tasks to place on the weeks yet.'} more={{ to: v.scope === 'all' ? '/committees?view=timeline' : '/calendar?view=gantt' + (unit ? '&unit=' + unit : ''), label: v.scope === 'all' ? 'Open the timeline' : 'Open the Gantt chart' }}
        table={v.deliverables.length ? { head: ['Deliverable', 'Committee', 'Start', 'Due', 'Status', 'Tasks done'], rows: v.deliverables.map(d => [d.title, nameOf(v, d.unitId), d.start ? labelDay(d.start) : 'Not set', d.due ? labelDay(d.due) : 'Not set', deliverableWords(d), d.total ? `${d.done} of ${d.total}` : 'No tasks']) }
          : { head: ['Committee', 'Open tasks', 'First date', 'Last date'], rows: v.committees.filter(c => c.end).map(c => [nameOf(v, c.unitId), c.open, c.start ? labelDay(c.start) : 'Not set', labelDay(c.end!)]) }}>
        <DeliverableGantt v={v} />
      </ChartCard>

  const reachCard = <ChartCard title="Can everyone be reached" say={v.reach.people ? sayReach(v) : undefined} empty={!v.reach.people && 'No one has been added to this committee yet.'} more={v.scope === 'all' ? { to: '/team/setup', label: 'Open People and roles' } : { to: '/people', label: 'Open People' }}
          table={{ head: ['', 'People', 'Out of'], rows: reachRows(v).map(r => [r.label, r.n, v.reach.people]) }}>
          <RankedBars series={[{ key: 'n', label: 'People', slot: 1 }]} max={v.reach.people} rows={reachRows(v).map(r => ({ key: r.label, label: r.label, values: { n: r.n }, note: `${r.n} of ${v.reach.people}` }))} />
          {v.reach.reminders === null ? <p className="ins-note">Telegram and reminders only show for groups of five or more. In a smaller group, a count could point at one person.</p> : null}
        </ChartCard>

  const usageCard = <ChartCard title="When the portal is used" say={usage.length ? sayUsage(usage) : undefined} empty={!usage.length && 'This stays hidden because fewer than five people saved a change in this period.'}
          table={{ head: ['Day', ...blocks.map(b => b.label)], rows: days.map((d, i) => [d, ...blocks.map(b => byDay(String(i + 1), b.key))]) }}>
          <HeatMap label="Changes saved for each day and time, Manila time" rowHead="Day" firstWidth="5.25rem" rows={days.map((d, i) => ({ key: String(i + 1), label: d }))} columns={blocks.map((b, i) => ({ ...b, short: i % 2 ? '' : b.short }))} value={byDay} />
        </ChartCard>

  return <>
    <Stats items={[
      { label: 'Late', value: s.late, tone: s.late ? 'warn' : undefined, sub: s.late ? single ? 'Past the due date' : `In ${many(lateIn, 'committee')}` : 'Nothing is past its date' },
      { label: 'Due in 7 days', value: s.soon, sub: s.soon ? 'Not late yet' : 'A quiet week ahead' },
      { label: 'Waiting for an OK', value: s.waiting, tone: s.oldest >= 7 ? 'warn' : undefined, sub: s.waiting ? s.oldest ? `Oldest is ${many(s.oldest, 'day')}` : 'All from today' : 'Nobody is waiting', to: '/approve' },
      { label: 'Stuck', value: s.stuck, tone: s.stuck ? 'warn' : undefined, sub: s.stuck ? 'Marked as stuck' : 'Nothing is blocked', to: tasksHref + (unit ? '&' : '?') + 'state=blocked' },
      { label: 'No one assigned', value: s.unassigned, sub: `Of ${many(s.open, 'open task')}` },
      { label: 'No due date', value: s.undated, sub: `Of ${many(s.open, 'open task')}` },
    ]} />

    <ChartGrid>
      {single ? <><div className="ins-stack">{status}{waitCard}</div>{flowCard}</> : <>{status}<div className="ins-stack">{flowCard}{waitCard}</div></>}
      {dueCard}
      {ganttCard}
      {v.usage ? <>{answerCard}{reachCard}<People v={v} href={tasksHref} />{usageCard}</> : <><People v={v} href={tasksHref} /><div className="ins-stack">{reachCard}{answerCard}</div></>}
    </ChartGrid>

    <WorkList v={v} href={tasksHref} />

    <HowThisWorks title="How these numbers work">
      <p>Tasks count for the committee that leads them. Cancelled and confidential tasks are left out, and so are deliverables you cannot open. The period changes what was added, finished, answered and saved, while everything else shows how things are right now.</p>
      <p>Requests between committees are requests for help, handovers and general requests. An answer counts as on time when it comes within 3 days. Budget and publicity cases are not included.</p>
      <p>The number of tasks per person is visible only to the head of that committee, and to project managers and admins. Portal use counts saved changes for the whole team together, and it never shows who made them.</p>
    </HowThisWorks>
  </>
}

function reachRows(v: Data) {
  const r = v.reach
  return [{ label: 'Signed in', n: r.signedIn }, ...(r.reminders === null ? [] : [{ label: 'Get reminders', n: r.reminders }]), ...(r.telegram === null ? [] : [{ label: 'Linked Telegram', n: r.telegram }])]
}

function sayGantt(v: Data): string {
  const open = v.deliverables.filter(d => d.state !== 'accepted'), late = open.filter(d => d.late).length, next = open.filter(d => d.due && !d.late)[0]
  if (!v.deliverables.length) return 'There are no deliverables yet. Until there are, this shows how long each committee\'s open tasks run.'
  if (!open.length) return `All ${many(v.deliverables.length, 'deliverable is', 'deliverables are')} accepted.`
  return `${late && open.length === 1 ? 'The one open deliverable is late' : late ? `${late} of ${many(open.length, 'open deliverable')} ${late === 1 ? 'is' : 'are'} late` : `${many(open.length, 'open deliverable')}, none of them late`}${next ? `, and the next one due is ${next.title} on ${labelDay(next.due!)}` : ''}.`
}

const shownPeople = 8
function People({ v, href }: { v: Data; href: string }) {
  const [all, setAll] = useState(false)
  const people = all ? v.people : v.people.slice(0, shownPeople)
  return <ChartCard title="Who has too much, and who has nothing" say={v.people[0]?.open ? sayPeople(v) : undefined} legend={load} empty={!v.people.length ? 'No one has been added to this committee yet.' : !v.people[0].open && `None of the ${many(v.people.length, 'person', 'people')} here has an open task yet.`} more={{ to: href, label: 'Open tasks by person' }}
    table={{ head: ['Person', 'Open tasks', 'Late'], rows: v.people.map(p => [p.name, p.open, p.late]) }}>
    <RankedBars series={load} rows={people.map(p => ({ key: p.id, label: p.name, values: { late: p.late, open: p.open - p.late }, note: p.late ? `${p.open}, ${p.late} late` : String(p.open) }))} />
    {v.people.length > shownPeople ? <button type="button" className="ins-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show all ${v.people.length} people`}</button> : null}
  </ChartCard>
}

const reasonWords: Record<InsightWork['reason'], string> = { late: 'Late', stuck: 'Stuck', unassigned: 'No one assigned', soon: 'Due soon' }
const reasonTone: Record<InsightWork['reason'], 'warn' | 'info'> = { late: 'warn', stuck: 'warn', unassigned: 'info', soon: 'info' }
const shownWork = 10
function WorkList({ v, href }: { v: Data; href: string }) {
  const [all, setAll] = useState(false)
  const { items, total } = v.work
  return <section aria-labelledby="ins-work"><h2 id="ins-work">Work to look at</h2>
    {!total ? <StageEmptyState level={3} framed compact title="Nothing needs a follow-up" description="No open task is late, stuck, unassigned or due in the next 7 days." /> : <>
      <p className="ins-note">{many(total, 'task')} late, stuck, unassigned or due in the next 7 days, with the most urgent first.</p>
      <RowList label="Work to look at">{(all ? items : items.slice(0, shownWork)).map(w => <Row key={w.id} to={'/tasks/' + w.id} title={w.title} meta={<span className="ins-work"><StatusPill state={w.reason} tone={reasonTone[w.reason]} label={reasonWords[w.reason]} /><span>{formatDue(w.due)}</span><span>{w.assignee ?? 'No one yet'}</span>{v.committees.length > 1 ? <span>{nameOf(v, w.unitId)}</span> : null}</span>} />)}</RowList>
      {items.length > shownWork ? <button type="button" className="ins-more" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show fewer' : `Show ${items.length === total ? 'all' : 'the first'} ${items.length}`}</button> : null}
      {total > items.length && all ? <p className="ins-note"><Link to={href}>Open committee tasks</Link> to see the rest.</p> : null}
    </>}
  </section>
}
