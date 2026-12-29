import { PREFETCH_FRESH_MS, cachedRead, followRead, peekRead } from '../../lib/readCache'
import { useEffect, useState, type ReactNode } from 'react'
import { Link, useParams, useRouteLoaderData } from 'react-router'
import { ArrowRight, BookOpen, CalendarDays, Check, Send, Target } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { Avatar, Card, Row, RowList, StatusPill } from '../../components/stage'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { useListEnter } from '../../components/useListEnter'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { Resource } from '../resources/api'
import { formatDay, formatDue, formatTime } from '../shared/dates'
import { health, healthLabel, healthTone } from '../war-room/model'
import { findUnit, leadContacts, roleLabel, type Board, type BoardAsk, type BoardDeliverable, type BoardUnit } from './board'
import { committeeContent, contentForCode, type CommitteeContent } from './content'
import { useBoard } from './useBoard'
import type { CommitteePagesApi } from './api'
import { QuickLinks } from '../committee-links/QuickLinks'
import { askFor, groupRole, joinNames, leadGroup, messageHref } from '../who-to-ask/askPerson'
import { MessageLinks } from '../who-to-ask/MessageLinks'
import { useProjectManagers } from '../who-to-ask/useAsk'
import './committee-pages.css'

function useMember(): WorkspaceContext | null {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  return context && !isGuest(context) ? context : null
}

const guestState = (title: string) => <div className="cp-page">
  <PageHeading title={title} />
  <StageEmptyState framed art="noAccess" title="Not available for guests" description="Committee pages are for core members." action={<Link className="button button--secondary" to="/shared">Shared with me</Link>} />
</div>

function BoardGate({ state, title, children }: { state: ReturnType<typeof useBoard>; title: ReactNode; children: (board: Board) => ReactNode }) {
  if (state.board) return <>{children(state.board)}</>
  if (state.unavailable) return <div className="cp-page">{title}<StageEmptyState framed art="noAccess" title="Committee pages aren't switched on yet" description="They appear once the latest workspace update is installed. In the meantime, check People." action={<Link className="button button--secondary" to="/people">People</Link>} /></div>
  if (state.error) return <div className="cp-page">{title}<InlineError title="This page didn't load" description={state.error} onRetry={state.reload} /></div>
  return <div className="cp-page">{title}<SectionLoader rows={4} label="Loading committees" /></div>
}

/** Teams described in the Primer that live inside this committee because they have no committee of their own. */
function innerTeams(content: CommitteeContent | null, units: readonly BoardUnit[]) {
  if (!content) return { inside: [], linked: [] as { content: CommitteeContent; unit: BoardUnit }[] }
  const children = committeeContent.filter(c => c.parent === content.key)
  return {
    inside: children.filter(c => !findUnit(units, c.codes)),
    linked: children.flatMap(c => { const unit = findUnit(units, c.codes); return unit ? [{ content: c, unit }] : [] }),
  }
}

const pagePath = (unit: BoardUnit) => '/team/committees/' + encodeURIComponent(unit.code)

// ── Index ────────────────────────────────────────────────────────────────

export function CommitteeIndexPage({ api }: { api?: CommitteePagesApi }) {
  const member = useMember()
  if (!member) return guestState('Committees')
  return <CommitteeIndexBody key={member.termId} api={api} termId={member.termId} />
}

function CommitteeIndexBody({ api, termId }: { api?: CommitteePagesApi; termId: string }) {
  const state = useBoard(api?.board, termId)
  const enter = useListEnter(!!state.board?.units.length)
  const heading = <PageHeading title="Committees" description="What each committee does, who leads it and what it's working on now." />
  return <BoardGate state={state} title={heading}>{board => {
    const units = [...board.units].sort((a, b) => Number(b.delivery) - Number(a.delivery) || a.name.localeCompare(b.name))
    if (!units.length) return <div className="cp-page">{heading}<StageEmptyState framed art="noOneMatches" title="No committees yet" description="The roster isn't set up yet, which is why no committees are listed." /></div>
    return <div className="cp-page">
      {heading}
      <ul className={'cp-index ' + enter} aria-label="All committees">{units.map(unit => {
        const content = contentForCode(unit.code)
        const mine = board.deliverables.filter(d => d.unitId === unit.id && d.state !== 'cancelled')
        const risky = mine.filter(d => ['at_risk', 'behind'].includes(health(d, board.today))).length
        const heads = leadContacts(unit)
        const { inside } = innerTeams(content, board.units)
        return <li key={unit.id}>
          <Link className="card cp-card press" to={pagePath(unit)}>
            <span className="cp-card__top">
              <span className="cp-card__name">{unit.name}</span>
              <span className="cp-card__code">{unit.code}</span>
            </span>
            <span className="cp-card__desc">{content?.description ?? 'No description yet.'}</span>
            {inside.length ? <span className="cp-card__teams">Teams: {inside.map(c => c.name).join(', ')}</span> : null}
            <span className="cp-card__foot">
              <span className="cp-card__lead">
                {heads.length ? <span className="cp-card__avatars" aria-hidden="true">{heads.slice(0, 3).map(h => <Avatar key={h.id} name={h.name} size="sm" />)}</span> : null}
                <span>{heads.length ? (heads[0].role === 'head' ? 'Led by ' : heads.length > 1 ? 'Contacts: ' : 'Contact: ') + joinNames(heads, { max: 4 }) : 'No head listed yet'}</span>
              </span>
              <span className="cp-card__count">
                <span>{mine.length} {mine.length === 1 ? 'deliverable' : 'deliverables'}</span>
                {risky ? <StatusPill state="at_risk" label={`${risky} at risk`} tone="warn" /> : null}
              </span>
            </span>
            <ArrowRight className="cp-card__chev" size={18} aria-hidden="true" />
          </Link>
        </li>
      })}</ul>
    </div>
  }}</BoardGate>
}

/** The reads of one committee's page, under the names the page itself uses, so it finds them ready. */
export async function readCommitteePage(api: CommitteePagesApi, termId: string, code: string): Promise<void> {
  // Something seen before opens straight away; the page refreshes it in the background.
  const read = <T,>(name: string, args: unknown[], load: () => Promise<T>) => {
    const fresh = cachedRead(name, args, load, { maxAgeMs: PREFETCH_FRESH_MS })
    if (peekRead(name, args) === undefined) return fresh
    fresh.catch(() => undefined)
    return Promise.resolve()
  }
  const last = await read('committees.board', [termId], () => api.board(termId))
  const board = last ?? peekRead<Board>('committees.board', [termId])
  if (!board) return
  const unit = findUnit(board.units, [code])
  if (!unit) return
  await Promise.allSettled([
    read('links.unit', [termId, unit.id], () => api.readLinks(termId, unit.id)),
    read('committee.upcoming', [termId + unit.id + board.today], () => api.upcoming(termId, unit.id, board.today)),
    read('committee.upcoming', [termId + unit.id], () => api.pinned(termId, unit.id)),
  ])
}

// ── One committee ────────────────────────────────────────────────────────

export function CommitteePage({ api }: { api?: CommitteePagesApi }) {
  const member = useMember()
  const { code = '' } = useParams()
  if (!member) return guestState('Committee')
  return <CommitteeBody key={member.termId + code} api={api} termId={member.termId} viewerId={'memberId' in member ? member.memberId : null} code={code} />
}

function CommitteeBody({ api, termId, viewerId, code }: { api?: CommitteePagesApi; termId: string; viewerId: string | null; code: string }) {
  const state = useBoard(api?.board, termId)
  return <BoardGate state={state} title={<PageHeading title="Committee" />}>{board => {
    const unit = findUnit(board.units, [code])
    if (!unit) return <div className="cp-page"><PageHeading title="Committee not found" /><StageEmptyState framed art="noMatches" title={`No committee called "${code}" this term`} description="It may have been renamed. Pick one from the list." action={<Link className="button button--secondary" to="/team/committees">All committees</Link>} /></div>
    return <CommitteeOnePager api={api} termId={termId} viewerId={viewerId} board={board} unit={unit} />
  }}</BoardGate>
}

function CommitteeOnePager({ api, termId, viewerId, board, unit }: { api?: CommitteePagesApi; termId: string; viewerId: string | null; board: Board; unit: BoardUnit }) {
  const content = contentForCode(unit.code)
  const { inside, linked } = innerTeams(content, board.units)
  const parent = content?.parent ? committeeContent.find(c => c.key === content.parent) ?? null : null
  const parentUnit = parent ? findUnit(board.units, parent.codes) : null
  const service = unit.services[0] ?? null
  // Who to ask: every head (or contact), never yourself; a PM when no one is listed. Your own
  // committee has no "Ask us" card.
  const pms = useProjectManagers(termId, viewerId)
  const answer = askFor(unit, viewerId, pms)
  const leads = leadGroup(answer)
  const lead = leads[0] ?? null
  const ask = answer.viewerLeads ? null : service
    ? <div className="cp-ask__acts">
      <Link className="button button--primary" to={'/requests/services/' + service.id + '/new'}><Send size={18} strokeWidth={1.75} aria-hidden="true" />Ask us</Link>
      {lead && lead.role !== 'pm' ? <MessageLinks people={leads} /> : null}
    </div>
    : lead ? <div className="cp-ask__acts"><MessageLinks people={leads} primary /></div>
    : <Link className="button button--secondary" to="/people">Open People</Link>
  const askLine = service ? <>Send a <b>{service.label}</b> request so it's tracked.{lead && lead.role !== 'pm' ? ` For something quick, message ${joinNames(leads, { first: true, conj: 'or' })}.` : ''}</>
    : !lead ? `No one is listed for ${unit.name} yet. Find a project manager in People and they'll point you to the right person.`
    : lead.role === 'pm' ? `No head is listed yet, so ${joinNames(leads, { conj: 'or' })}, ${groupRole(leads)}, can help.`
    : `Message ${joinNames(leads, { conj: 'or' })}, ${groupRole(leads)}.`
  const deliverables = board.deliverables.filter(d => d.unitId === unit.id && d.state !== 'cancelled')
  const supporting = board.deliverables.filter(d => d.unitId !== unit.id && d.supportingUnitIds.includes(unit.id) && d.state !== 'cancelled')
  const incoming = board.asks.filter(a => a.toUnitId === unit.id)
  const outgoing = board.asks.filter(a => a.fromUnitId === unit.id && a.toUnitId !== unit.id)
  const unitName = (id: string | null) => board.units.find(u => u.id === id)?.name ?? 'another committee'

  return <article className="cp-page cp-one">
    <header className="cp-head">
      <p className="cp-head__code">{unit.code}</p>
      <h1>{unit.name}</h1>
      <p className="cp-head__lede">{content?.description ?? 'There is no description yet, but heads can add one in the committee content file.'}</p>
      {parentUnit && parentUnit.id !== unit.id ? <p className="cp-head__part">Part of <Link to={pagePath(parentUnit)}>{parentUnit.name}</Link></p> : null}
    </header>

    {ask ? <Card raised className="cp-ask" aria-label={'Ask ' + unit.name}>
      <div className="cp-ask__txt">
        <h2>Need something from {unit.name}?</h2>
        <p>{askLine}</p>
      </div>
      {ask}
    </Card> : null}

    <QuickLinks key={unit.id} api={api} termId={termId} unitId={unit.id} unitName={unit.name} />

    {content ? <div className="cp-primer">
      <Card className="cp-deliver" aria-labelledby="committee-delivers">
        <h2 id="committee-delivers">What we deliver</h2>
        <ul className="cp-ticks">{content.deliverables.map(d => <li key={d}><Check size={16} strokeWidth={2.2} aria-hidden="true" />{d}</li>)}</ul>
        {inside.map(team => <div key={team.key} className="cp-team">
          <h3>{team.name}</h3><p>{team.description}</p>
          <p className="cp-muted">{team.deliverables.join(' · ')}</p>
        </div>)}
        {linked.length ? <p className="cp-muted cp-also">Also with us: {linked.map((l, i) => <span key={l.unit.id}>{i ? ', ' : ''}<Link to={pagePath(l.unit)}>{l.unit.name}</Link></span>)}</p> : null}
      </Card>
      <Card className="cp-skills" aria-labelledby="committee-skills">
        <h2 id="committee-skills">Skills that help</h2>
        <ul className="cp-chips">{content.skills.map(s => <li key={s}>{s}</li>)}</ul>
      </Card>
    </div> : null}

    {!unit.people.length ? <section className="cp-section" aria-labelledby="cp-people-empty">
      <h2 className="cp-h" id="cp-people-empty">People</h2>
      <StageEmptyState level={3} compact art="noOneMatches" title="No one listed yet" description={`People in ${unit.name} show up here once the roster is set up. If you expected to see someone, ask a PM.`} />
    </section>
      : <RowList title="People" count={unit.people.length} action={<Link to="/people">Everyone</Link>}>
        {unit.people.map(p => {
          const self = p.id === viewerId
          return <Row key={p.id} icon={<Avatar name={p.name} size="sm" />} title={self ? `${p.name} (you)` : p.name}
            meta={roleLabel[p.role] + (p.signedIn === false ? ' · Not signed in yet' : '')} to={self ? undefined : messageHref(p)}
            label={self ? undefined : `Message ${p.name}, ${roleLabel[p.role]}`} />
        })}
      </RowList>}

    <section className="cp-section">
      {deliverables.length ? <RowList title="Deliverables" count={deliverables.length} action={<Link to={'/deliverables?unit=' + unit.id}>See all</Link>}>
        {deliverables.map(d => <DeliverableRow key={d.id} d={d} today={board.today} />)}
      </RowList> : <>
        <h2 className="cp-h">Deliverables</h2>
        <Card className="cp-quiet"><p>{unit.name} doesn't lead any deliverables yet.</p><Link className="button button--secondary button--sm" to={'/deliverables?unit=' + unit.id}>All {unit.name} deliverables</Link></Card>
      </>}
      {supporting.length ? <RowList title="Helping with" count={supporting.length} headingLevel={3}>
        {supporting.map(d => <DeliverableRow key={d.id} d={d} today={board.today} />)}
      </RowList> : null}
    </section>

    <section className="cp-section" aria-labelledby="cp-asks">
      <h2 className="cp-h" id="cp-asks">Open asks</h2>
      <div className="cp-asks">
        <AskList title="Asked of us" empty="Nothing waiting on us." asks={incoming} other={a => 'From ' + unitName(a.fromUnitId)} />
        <AskList title="We asked" empty="We're not waiting on anyone." asks={outgoing} other={a => 'To ' + unitName(a.toUnitId)} />
      </div>
    </section>

    <Upcoming api={api} termId={termId} unit={unit} today={board.today} />
    <Pinned api={api} termId={termId} unit={unit} />
  </article>
}

function DeliverableRow({ d, today }: { d: BoardDeliverable; today: string }) {
  const h = health(d, today)
  const steps = d.state === 'accepted' ? 'Accepted' : d.state === 'submitted' ? 'Submitted for review' : d.tasksTotal ? `${d.tasksDone} of ${d.tasksTotal} steps done` : 'No checklist yet'
  const due = d.dueAt ?? d.dueOn ? formatDue(d.dueAt ?? d.dueOn) : 'No due date'
  return <Row to={'/deliverables/' + d.id} icon={<Target size={18} strokeWidth={1.75} />} title={d.title}
    meta={[due, d.ownerName, steps, d.waiting ? 'waiting on another committee' : null].filter(Boolean).join(' · ')}
    value={<StatusPill state={h} label={healthLabel[h]} tone={healthTone[h]} />}
    label={`Open ${d.title}, ${healthLabel[h]}, ${due}`} />
}

function AskList({ title, empty, asks, other }: { title: string; empty: string; asks: BoardAsk[]; other: (a: BoardAsk) => string }) {
  if (!asks.length) return <div className="cp-askcol"><h3 className="cp-h3">{title}</h3><p className="cp-none">{empty}</p></div>
  return <div className="cp-askcol"><RowList title={title} count={asks.length} headingLevel={3}>
    {asks.map(a => <Row key={a.kind + a.id} to={a.href} title={a.title}
      meta={[other(a), a.kind === 'handoff' ? 'Handoff' : 'Agreement', a.dueOn ? formatDue(a.dueOn) : null].filter(Boolean).join(' · ')}
      value={<StatusPill state={a.state} label={askState(a)} />} />)}
  </RowList></div>
}

function askState(a: BoardAsk): string {
  if (a.state === 'proposed') return 'Waiting for a reply'
  if (a.state === 'countered') return 'New terms offered'
  if (a.state === 'changes_requested') return 'Changes asked'
  if (a.state === 'accepted') return 'Agreed, in progress'
  return a.state.replaceAll('_', ' ')
}

function useLoad<T>(load: (() => Promise<T>) | null, key: string): { value: T | null; failed: boolean; retry: () => void } | null {
  const [state, setState] = useState<{ key: string; value: T | null; failed: boolean } | null>(() => { const last = peekRead<T>('committee.upcoming', [key]); return last === undefined ? null : { key, value: last, failed: false } })
  const [attempt, setAttempt] = useState(0)
  useEffect(() => {
    if (!load) return
    return followRead('committee.upcoming', [key], load, value => setState({ key, value, failed: false }), () => setState({ key, value: null, failed: true }), attempt)
    // The key identifies the request; the loader closure is recreated each render.
  }, [key, attempt])
  return state?.key === key ? { ...state, retry: () => { setState(null); setAttempt(n => n + 1) } } : null
}

function Upcoming({ api, termId, unit, today }: { api?: CommitteePagesApi; termId: string; unit: BoardUnit; today: string }) {
  const result = useLoad(api ? () => api.upcoming(termId, unit.id, today) : null, termId + unit.id + today)
  const all = <Link to="/calendar">Calendar</Link>
  if (api && result && !result.failed && result.value?.length) return <RowList title="Coming up" count={result.value.length} action={all}>
    {result.value.map(e => {
      const when = formatDay(e.startsAt ?? e.startOn) + (!e.allDay && e.startsAt ? ', ' + formatTime(e.startsAt) : '')
      return <Row key={e.key} icon={<CalendarDays size={18} strokeWidth={1.75} />} title={e.title} meta={[when, e.location].filter(Boolean).join(' · ')} to={e.href ?? undefined} />
    })}
  </RowList>
  return <section className="cp-section" aria-labelledby={'cp-up-' + unit.id}>
    <div className="cp-headrow"><h2 className="cp-h" id={'cp-up-' + unit.id}>Coming up</h2><span className="cp-act">{all}</span></div>
    {!api ? <Card className="cp-quiet"><p>The calendar isn't connected.</p></Card>
      : !result ? <SectionLoader rows={2} label="Loading the calendar" />
      : result.failed || !result.value ? <InlineError title="The calendar didn't load" description="The rest of this page still works." onRetry={result.retry} noDeveloper action={<Link className="button button--quiet button--sm" to="/calendar">Open the calendar</Link>} />
      : <StageEmptyState level={3} compact title="Nothing coming up" description="There is nothing on the calendar for the next 60 days." />}
  </section>
}

function Pinned({ api, termId, unit }: { api?: CommitteePagesApi; termId: string; unit: BoardUnit }) {
  const result = useLoad<Resource[]>(api ? () => api.pinned(termId, unit.id) : null, termId + unit.id)
  if (!api || !result || result.failed || !result.value) return null
  if (!result.value.length) return <section className="cp-section" aria-labelledby={'cp-pin-' + unit.id}>
    <h2 className="cp-h" id={'cp-pin-' + unit.id}>Pinned guides</h2>
    <Card className="cp-quiet"><p>There are no pinned guides yet. Heads pin their committee's how-tos from Start here.</p><Link className="button button--secondary button--sm" to="/resources">Open Start here</Link></Card>
  </section>
  return <RowList title="Pinned guides" count={result.value.length}>
    {result.value.map(r => <Row key={r.id} icon={<BookOpen size={18} strokeWidth={1.75} />} title={r.label} meta={r.essential ? 'Start here' : undefined} to={'/resources?resource=' + r.id} />)}
  </RowList>
}

