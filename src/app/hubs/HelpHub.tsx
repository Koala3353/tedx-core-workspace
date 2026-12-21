import { useCallback, useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { ChevronRight, FileText, Plus, Send } from 'lucide-react'
import { isGuest, type WorkspaceContext } from '../../features/auth/gateway'
import { useBoard } from '../../features/committee-pages/useBoard'
import type { BoardUnit } from '../../features/committee-pages/board'
import { askFor, askOwnLead, firstName, groupRole, joinFirstNames, joinNames, leadGroup, messageHref, type AskPerson } from '../../features/who-to-ask/askPerson'
import { MessageLinks } from '../../features/who-to-ask/MessageLinks'
import { useProjectManagers, useViewerIsPm } from '../../features/who-to-ask/useAsk'
import { bestService, resolveNeed } from '../../features/who-to-ask/api'
import { needs, type Need } from '../../features/who-to-ask/topics'
import type { RequestList, RequestState } from '../../features/requests/api'
import { openPalette } from '../../features/palette/events'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import { useShellServices } from '../shellServices'
import { usePeopleOptions } from '../../features/people/peopleOptions'
import { AskTedxCard } from '../../features/tedx-assist/AskTedx'
import './hubs.css'

/*
 * Help, the members' fourth tab (prototype "Help" phone). One door:
 *  1. "Who do I ask?" chips. They worked for everyone in testing, and always end at a person.
 *  2. My requests, with where each one stands.
 *  3. Request from another committee (the service catalog; deals between committees too).
 * A committee that isn't taking requests in the workspace yet shows its head instead.
 */

type Choice = Need | 'unsure'
const UNSURE = 'unsure'
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)

export function HelpHub() {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const member = context && !isGuest(context) ? context : null
  const chips = useRef<HTMLDivElement>(null)
  const focusChips = useCallback(() => {
    chips.current?.scrollIntoView({ block: 'center', behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
    chips.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus({ preventScroll: true })
  }, [])
  return <div className="hub help-hub">
    <header className="hub-head">
      <div><h1>Requests</h1><p>Ask another committee for something, and see what you asked for. If you're not sure who, pick what you need.</p></div>
    </header>
    {member ? <WhoToAsk termId={member.termId} memberId={member.memberId} chipsRef={chips} /> : null}
    {member ? <MyRequests termId={member.termId} onAsk={focusChips} /> : null}
    <AskTedxCard />
    <section className="help-new" aria-label="Request from another committee">
      <Link className="button button--secondary button--block" to="/requests"><Plus size={18} strokeWidth={1.75} aria-hidden="true" />Request from another committee</Link>
      <p className="help-new__note">A committee that isn't taking requests yet shows who to message instead.</p>
      <p className="help-new__more"><Link to="/working-together">Requests between committees</Link></p>
    </section>
  </div>
}

/* ── 1. Who do I ask? ───────────────────────────────────────────────────────────── */

function WhoToAsk({ termId, memberId, chipsRef }: { termId: string; memberId: string; chipsRef: React.RefObject<HTMLDivElement | null> }) {
  const { gateway } = useShellServices()
  const board = useBoard(gateway?.whoToAsk?.board, termId)
  const [params, setParams] = useSearchParams()
  const picked = params.get('need')
  const choice: Choice | null = picked === UNSURE ? UNSURE : needs.find(n => n.id === picked) ?? null
  const choose = (id: string) => setParams(p => { const next = new URLSearchParams(p); next.set('need', id); return next }, { replace: true, preventScrollReset: true })
  const options = [...needs.map(n => ({ id: n.id, label: sentence(n.label) })), { id: UNSURE, label: "I'm not sure" }]
  return <section className="help-ask" aria-labelledby="help-ask-title">
    <h2 className="visually-hidden" id="help-ask-title">Who do I ask?</h2>
    <ChipGroup refEl={chipsRef} options={options} value={choice === UNSURE ? UNSURE : choice?.id ?? null} onPick={choose} />
    <div className="help-answer-slot" aria-live="polite">
      {choice ? <Answer key={typeof choice === 'string' ? choice : choice.id} choice={choice} board={board} termId={termId} memberId={memberId} /> : null}
    </div>
  </section>
}

/** A wrapping row of chips; the selected chip's pill slides to it in both directions. */
function ChipGroup({ options, value, onPick, refEl }: { options: { id: string; label: string }[]; value: string | null; onPick: (id: string) => void; refEl: React.RefObject<HTMLDivElement | null> }) {
  const pill = useRef<HTMLSpanElement>(null)
  const placed = useRef(false)
  const index = options.findIndex(o => o.id === value)
  useLayoutEffect(() => {
    const host = refEl.current, ind = pill.current
    if (!host || !ind) return
    const place = (snap: boolean) => {
      const button = host.querySelectorAll<HTMLButtonElement>('button')[index]
      if (!button) { ind.dataset.on = 'false'; placed.current = false; return }
      if (snap || !placed.current) ind.style.transition = 'none'
      ind.style.transform = `translate(${button.offsetLeft}px, ${button.offsetTop}px)`
      ind.style.width = `${button.offsetWidth}px`
      ind.style.height = `${button.offsetHeight}px`
      ind.dataset.on = 'true'
      if (snap || !placed.current) { void ind.offsetWidth; ind.style.transition = '' }
      placed.current = true
    }
    place(false)
    const observer = new ResizeObserver(() => place(true))
    observer.observe(host)
    return () => observer.disconnect()
  }, [index, refEl])
  function keys(event: KeyboardEvent<HTMLDivElement>) {
    const delta = event.key === 'ArrowRight' || event.key === 'ArrowDown' ? 1 : event.key === 'ArrowLeft' || event.key === 'ArrowUp' ? -1 : 0
    if (!delta) return
    event.preventDefault()
    const next = ((index < 0 ? 0 : index + delta) + options.length) % options.length
    onPick(options[next].id)
    refEl.current?.querySelectorAll<HTMLButtonElement>('button')[next]?.focus()
  }
  return <div className="help-chips" role="radiogroup" aria-label="I need" ref={refEl} onKeyDown={keys} data-tour="help-ask">
    <span className="help-chips__pill" ref={pill} aria-hidden="true" data-on="false" />
    {options.map((option, i) => <button key={option.id} type="button" role="radio" aria-checked={i === index}
      tabIndex={i === (index < 0 ? 0 : index) ? 0 : -1} onClick={() => onPick(option.id)}>{option.label}</button>)}
  </div>
}

type BoardState = ReturnType<typeof useBoard>

/** The committees this member sits in (from the board, else the people directory). */
function useOwnUnits(board: BoardState, termId: string, memberId: string): BoardUnit[] {
  const people = usePeopleOptions(termId).people
  const units = board.board?.units ?? []
  const byBoard = units.filter(unit => unit.people.some(p => p.id === memberId))
  if (byBoard.length) return byBoard
  const me = people?.find(p => p.memberId === memberId)
  return me ? units.filter(unit => me.committeeCodes.includes(unit.code)) : []
}

/** "I'm not sure": name the member's own head(s). A head gets their co-heads, then the PMs; never themselves. */
function UnsureAnswer({ board, termId, memberId }: { board: BoardState; termId: string; memberId: string }) {
  const own = useOwnUnits(board, termId, memberId)
  const pms = useProjectManagers(termId, memberId)
  const soloPm = useViewerIsPm(termId, memberId) && !pms.length
  const answer = askOwnLead(own, memberId, pms)
  const people = answer.people.slice(0, 3)
  const unitLabel = own.length === 1 ? own[0].name : 'your committee'
  const first = people[0]
  const title = first ? `Ask ${joinFirstNames(people)}` : soloPm ? "You're the project manager here" : answer.viewerLeads ? 'Ask a project manager' : 'Ask your committee head'
  const sub = !first ? (soloPm ? 'No other project manager is listed' : board.board ? 'No one else is listed yet. Find a project manager in People.' : 'Loading who to ask')
    : first.role === 'pm' ? (answer.viewerLeads ? `You lead ${unitLabel}, so start with a project manager` : 'Project managers know who handles what')
    : first.role === 'co-head' ? `${people.length > 1 && people[1].role === 'co-head' ? 'They also head' : `${firstName(first.name)} also heads`} ${unitLabel}`
    : `${people.filter(p => p.role === 'head').length > 1 ? 'Heads' : first.role === 'head' ? 'Head' : 'Main contact'} of ${unitLabel}`
  return <div className="help-answer">
    <div className="help-answer__who"><span className="help-answer__mark" aria-hidden="true">?</span><div>
      <b>{title}</b><span>{sub}</span>
    </div></div>
    <p>{soloPm && !first ? 'Search the whole workspace for a topic or a person, or check who leads each committee.' : `${people.length > 1 ? 'They know' : first ? `${firstName(first.name)} knows` : 'They know'} who handles what, and nobody minds the question. You can also search the whole workspace for a topic or a person.`}</p>
    <div className="help-answer__acts">
      {people.map((person, i) => <Link key={person.id} className={i === 0 ? 'button' : 'button button--secondary'} to={messageHref(person)}>Message {firstName(person.name)}</Link>)}
      {!people.length ? <Link className="button" to={soloPm ? '/team/committees' : '/people'}>{soloPm ? 'See every committee' : 'Open People'}</Link> : null}
      <button type="button" className="button button--secondary" onClick={() => openPalette()}>Search the workspace</button>
    </div>
  </div>
}

function Answer({ choice, board, termId, memberId }: { choice: Choice; board: BoardState; termId: string; memberId: string }) {
  const pms = useProjectManagers(termId, memberId)
  if (choice === UNSURE) return <UnsureAnswer board={board} termId={termId} memberId={memberId} />
  if (!board.board) {
    if (board.unavailable) return <StageEmptyState level={3} compact title="Contacts aren't switched on yet" description="They appear once the latest workspace update is installed. In the meantime, check People."
      action={<Link className="button button--secondary" to="/people">People</Link>} />
    if (board.error) return <InlineError title="Couldn't load who to ask" description={board.error} onRetry={board.reload} />
    return <Skeleton rows={2} label="Finding who to ask" />
  }
  return <NeedAnswer need={choice} unit={resolveNeed(choice, board.board.units)} memberId={memberId} pms={pms} />
}

function NeedAnswer({ need, unit, memberId, pms }: { need: Need; unit: BoardUnit | null; memberId: string; pms: AskPerson[] }) {
  const answer = askFor(unit, memberId, pms)
  // Every head (or contact, or PM) of the same kind, not just the first: co-heads all get a button.
  const leads = leadGroup(answer)
  const lead = leads[0] ?? null
  const names = joinNames(leads, { conj: 'or' }), firsts = joinNames(leads, { first: true, conj: 'or' })
  const message = (primary: boolean) => <MessageLinks people={leads} primary={primary} plain />
  if (!unit) return <div className="help-answer">
    <div className="help-answer__who"><span className="help-answer__mark" aria-hidden="true">?</span><div><b>No committee handles this yet</b><span>{sentence(need.label)}</span></div></div>
    <p>{lead ? `Ask ${names}, ${groupRole(leads)}. They'll point you to the right person.` : "Ask a project manager, and they'll point you to the right person."}</p>
    <div className="help-answer__acts">{lead ? message(false) : <Link className="button button--secondary" to="/people">Find a project manager</Link>}</div>
  </div>
  const service = bestService(unit, need.keywords)
  const initials = (lead?.name ?? unit.name).split(/\s+/).slice(0, 2).map(w => w[0]).join('').toUpperCase()
  const line = answer.viewerLeads ? (lead ? (lead.role === 'co-head' ? `You lead this, with ${joinNames(leads)}` : `You lead this. For help, ask ${names}, ${groupRole(leads)}`) : 'You lead this committee')
    : !lead ? 'No head is listed yet' : lead.role === 'pm' ? `No head is listed, so ask ${names}, ${groupRole(leads)}` : `Ask ${names}, ${groupRole(leads)}`
  const page = <Link className="button button--secondary" to={'/team/committees/' + encodeURIComponent(unit.code)}>{unit.name} page</Link>
  return <div className="help-answer">
    <div className="help-answer__who">
      <span className="help-answer__av" aria-hidden="true" style={{ ['--h' as string]: String((unit.code.charCodeAt(0) * 37) % 360) }}>{initials}</span>
      <div><b>{unit.name}{unit.code && unit.code !== unit.name ? ` (${unit.code})` : ''}</b><span>{line}</span></div>
    </div>
    {answer.viewerLeads ? <>
      <p>{unit.name} handles {need.label}, and that's your committee. {lead ? `If you want a second opinion, message ${firsts}.` : 'Open People to find a project manager if you need help.'}</p>
      <div className="help-answer__acts">{lead ? message(true) : <Link className="button" to="/people">Open People</Link>}</div>
    </> : service ? <>
      <p>{unit.name} handles {need.label}. Send a request so it's tracked, or message {lead ? firsts : 'a project manager'} if it's quick.</p>
      <div className="help-answer__acts">
        <Link className="button" to={'/requests/services/' + service.id + '/new'}><Send size={16} strokeWidth={1.75} aria-hidden="true" />Request from {unit.code || unit.name}</Link>
        {lead ? message(false) : page}
      </div>
    </> : <>
      <p>{unit.name} isn't taking requests in the workspace yet, so {lead ? `message ${names} directly` : 'check their committee page, or find a project manager in People'}.</p>
      <div className="help-answer__acts">{lead ? message(true) : page}</div>
    </>}
  </div>
}

/* ── 2. My requests ─────────────────────────────────────────────────────────────── */

const stateLabel: Record<RequestState, { label: string; tone: 'ok' | 'info' | 'warn' | 'plain' }> = {
  draft: { label: 'Draft', tone: 'plain' }, revision_draft: { label: 'Draft', tone: 'plain' }, paused: { label: 'Paused', tone: 'plain' },
  in_review: { label: 'Waiting', tone: 'info' }, needs_revision: { label: 'Needs changes', tone: 'warn' }, approved: { label: 'Accepted', tone: 'ok' },
  rejected: { label: 'Declined', tone: 'plain' }, completed: { label: 'Done', tone: 'ok' }, cancelled: { label: 'Cancelled', tone: 'plain' },
}

function MyRequests({ termId, onAsk }: { termId: string; onAsk: () => void }) {
  const { gateway } = useShellServices()
  const api = gateway?.requests
  const [list, setList] = useState<RequestList | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [tick, setTick] = useState(0)
  useEffect(() => {
    if (!api) return
    let live = true
    api.list(termId, 1).then(value => { if (live) { setList(value ?? { page: 1, pageSize: 20, total: 0, items: [] }); setError(null) } },
      (cause: unknown) => { if (live) setError(cause instanceof Error ? cause.message : 'Your requests could not load.') })
    return () => { live = false }
  }, [api, termId, tick])
  if (!api) return null
  const open = list?.items.filter(item => !['cancelled', 'rejected', 'completed'].includes(item.state)) ?? []
  const shown = (open.length ? open : list?.items ?? []).slice(0, 3)
  return <section className="help-group" aria-labelledby="help-mine">
    <h2 className="help-group__title" id="help-mine">My requests{list && list.total ? <span className="help-group__count">{list.total}</span> : null}
      {list && list.total > shown.length ? <Link className="help-group__more" to="/requests/mine">See all</Link> : null}</h2>
    {error ? <InlineError title="Couldn't load your requests" description={error} onRetry={() => setTick(n => n + 1)} />
      : !list ? <Skeleton rows={2} label="Loading your requests" />
      : !list.items.length ? <StageEmptyState level={3} compact art="noRequests" title="No requests yet"
        description="If you need a poster, a room or a budget, ask the right committee once and track it here."
        action={<button type="button" className="button button--secondary" onClick={onAsk}>Who do I ask?</button>} />
      : <ul className="help-list">{shown.map(item => {
        const state = stateLabel[item.state]
        return <li key={item.id}><Link className="help-row" to={`/requests/${item.termId}/${item.id}`}>
          <span className="help-row__ic" aria-hidden="true"><FileText size={18} strokeWidth={1.75} /></span>
          <span className="help-row__txt"><b>{item.title || item.typeLabel}</b><span>{item.typeLabel}{item.trackingId ? ` · ${item.trackingId}` : ''}</span></span>
          <span className={`help-chip help-chip--${state.tone}`}>{state.label}</span>
          <ChevronRight className="help-row__chev" size={16} strokeWidth={1.75} aria-hidden="true" />
        </Link></li>
      })}</ul>}
  </section>
}
