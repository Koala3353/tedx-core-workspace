import { useId, useState } from 'react'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { ArrowRight, MessageCircle, Search, Send, Users } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { InlineError, SectionLoader, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { useBoard } from '../committee-pages/useBoard'
import { findUnit, type BoardUnit } from '../committee-pages/board'
import { askFor, askRoleLabel, firstName, groupRole, joinNames, leadGroup, messageHref, type AskAnswer, type AskPerson } from './askPerson'
import { MessageLinks } from './MessageLinks'
import { useProjectManagers } from './useAsk'
import { bestService, resolveNeed, type WhoToAskApi } from './api'
import { matchTopics, needs, type Need } from './topics'
import './who-to-ask.css'

/*
 * "Who do I ask?": the chips that worked for everyone in testing, then one answer card that always
 * ends at a person (the head, the main contact, or your own head), then a topic search.
 */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const hue = (code: string) => String((code.charCodeAt(0) * 37 + (code.charCodeAt(1) || 0) * 11) % 360)
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase()

export function WhoToAskPage({ api }: { api?: WhoToAskApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const heading = <PageHeading title="Who do I ask?" description="Pick what you need, and you'll see the committee that handles it and the person to message." />
  if (!context || isGuest(context)) return <div className="who-to-ask">{heading}<StageEmptyState framed art="noAccess" title="Not available for guests" description="Ask the person who shared this workspace with you." action={<Link className="button button--secondary" to="/shared">Shared with me</Link>} /></div>
  return <WhoToAskBody key={context.termId} api={api} termId={context.termId} viewerId={context.memberId} heading={heading} />
}

function WhoToAskBody({ api, termId, viewerId, heading }: { api?: WhoToAskApi; termId: string; viewerId: string; heading: React.JSX.Element }) {
  const state = useBoard(api?.board, termId)
  const pms = useProjectManagers(termId, viewerId)
  const [params, setParams] = useSearchParams()
  const [query, setQuery] = useState(params.get('q') ?? '')
  const chipsLabel = useId(), searchId = useId()
  const selected = needs.find(n => n.id === params.get('need')) ?? null
  const choose = (need: Need) => setParams(p => { const next = new URLSearchParams(p); if (next.get('need') === need.id) next.delete('need'); else next.set('need', need.id); return next }, { replace: true, preventScrollReset: true })

  const units = state.board?.units ?? []
  const matches = matchTopics(query)
  const needHits = query.trim() ? needs.filter(n => (n.label + ' ' + n.keywords.join(' ')).toLowerCase().includes(query.trim().toLowerCase())) : []

  return <div className="who-to-ask">
    {heading}
    <section aria-labelledby={chipsLabel}>
      <h2 id={chipsLabel} className="who-to-ask__lead">I need…</h2>
      <div className="who-to-ask__chips">
        {needs.map(n => <button key={n.id} type="button" className="who-to-ask__chip" aria-pressed={selected?.id === n.id} onClick={() => choose(n)}>{sentence(n.label)}</button>)}
      </div>
    </section>

    <div className="who-to-ask__answer" aria-live="polite">
      {selected ? (!state.board ? (state.unavailable
        ? <StageEmptyState level={3} compact title="Contacts aren't switched on yet" description="They appear once the latest workspace update is installed. In the meantime, find the person in People." action={<Link className="button button--secondary" to="/people">People</Link>} />
        : state.error ? <InlineError title="Couldn't load who to ask" description={state.error} onRetry={state.reload} />
        : <SectionLoader rows={2} label="Finding who to ask" />)
        : <NeedAnswer key={selected.id} need={selected} unit={resolveNeed(selected, units)} viewerId={viewerId} pms={pms} />) : null}
    </div>

    <section className="who-to-ask__search">
      <label htmlFor={searchId} className="who-to-ask__lead">Or search a topic</label>
      <div className="who-to-ask__field">
        <Search className="icon" size={18} aria-hidden="true" />
        <input id={searchId} type="search" value={query} placeholder="Sponsors, LED wall, ushers…" autoComplete="off"
          onChange={e => { setQuery(e.target.value); setParams(p => { const next = new URLSearchParams(p); if (e.target.value.trim()) next.set('q', e.target.value); else next.delete('q'); return next }, { replace: true, preventScrollReset: true }) }} />
      </div>
      {query.trim() ? <div aria-live="polite">
        {!matches.length && !needHits.length ? <StageEmptyState level={3} compact art="noMatches" title={`No committee lists "${query.trim()}" yet`} description="Try another word, or pick a need above. If you are still stuck, a project manager knows who handles what." action={<Link className="button button--secondary" to="/team/committees">See every committee</Link>} /> : null}
        {needHits.length ? <div className="who-to-ask__chips who-to-ask__chips--small">{needHits.map(n => <button key={n.id} type="button" className="who-to-ask__chip" aria-pressed={selected?.id === n.id} onClick={() => choose(n)}>I need {n.label}</button>)}</div> : null}
        {matches.length ? <ul className="who-to-ask__results">{dedupe(matches.map(m => ({ ...m, unit: findUnit(units, m.group.codes) }))).map(m => <li key={m.key}>
          <TopicResult name={m.group.name} hits={m.hits} unit={m.unit} loaded={!!state.board} viewerId={viewerId} pms={pms} />
        </li>)}</ul> : null}
      </div> : null}
    </section>
  </div>
}

function dedupe<T extends { unit: BoardUnit | null; group: { name: string }; hits: string[] }>(list: T[]): (T & { key: string })[] {
  const seen = new Map<string, T & { key: string }>()
  for (const item of list) {
    const key = item.unit?.id ?? 'none:' + item.group.name
    const prior = seen.get(key)
    if (prior) prior.hits = [...new Set([...prior.hits, ...item.hits])]
    else seen.set(key, { ...item, hits: [...item.hits], key })
  }
  return [...seen.values()]
}

/** A message button for a person: their contact sheet in People (Messenger, Telegram, email). */
function MessageButton({ person, primary }: { person: AskPerson; primary?: boolean }) {
  return <Link className={'button' + (primary ? ' button--primary' : ' button--secondary')} to={messageHref(person)}>
    <MessageCircle size={16} strokeWidth={1.75} aria-hidden="true" />Message {firstName(person.name)}</Link>
}

/** "Ask Migs or Pia, the heads of STAGEMAN", or for your own committee "You lead this. Ask Kai, a project manager". */
function whoLine(answer: AskAnswer, unit: BoardUnit): string {
  const leads = leadGroup(answer), lead = leads[0]
  const names = joinNames(leads, { conj: 'or' })
  if (answer.viewerLeads) return lead ? `You lead this. ${lead.role === 'co-head' ? `${joinNames(leads)} ${leads.length > 1 ? 'also head' : 'also heads'} it` : `Ask ${names}, ${groupRole(leads)}`}` : 'You lead this committee'
  if (!lead) return 'No head is listed yet'
  return lead.role === 'pm' ? `No head is listed. Ask ${names}, ${groupRole(leads)}` : `Ask ${names}, ${groupRole(leads, unit.code || unit.name)}`
}

function Who({ unit, answer }: { unit: BoardUnit; answer: AskAnswer }) {
  const lead = answer.people[0]
  return <div className="who-to-ask__who">
    <span className="who-to-ask__av" aria-hidden="true" style={{ ['--h' as string]: hue(unit.code || unit.name) }}>{initials(lead?.name ?? unit.name)}</span>
    <div><b>{unit.name}{unit.code && unit.code !== unit.name ? ` (${unit.code})` : ''}</b>
      <span>{whoLine(answer, unit)}</span></div>
  </div>
}

/** Everyone after the first group (whose buttons are already shown), e.g. PMs after the co-heads. */
function OtherContacts({ people, skip = 1 }: { people: AskPerson[]; skip?: number }) {
  if (people.length <= skip) return null
  return <ul className="who-to-ask__people">{people.slice(skip, skip + 3).map(p => <li key={p.id}>
    <span><b>{p.name}</b> <span className="muted">· {askRoleLabel(p)}</span></span>
    <Link to={messageHref(p)}>Message {firstName(p.name)}</Link>
  </li>)}</ul>
}

/** Nobody to name: say plainly where to go instead. */
function NoOne() {
  return <div className="who-to-ask__actions"><Link className="button button--secondary" to="/people"><Users size={16} strokeWidth={1.75} aria-hidden="true" />Find a project manager in People</Link></div>
}

function NeedAnswer({ need, unit, viewerId, pms }: { need: Need; unit: BoardUnit | null; viewerId: string; pms: AskPerson[] }) {
  const answer = askFor(unit, viewerId, pms)
  const leads = leadGroup(answer)
  const lead = leads[0] ?? null
  if (!unit) return <div className="who-to-ask__card">
    <div className="who-to-ask__who"><span className="who-to-ask__mark" aria-hidden="true">?</span><div><b>No committee handles this yet</b><span>{sentence(need.label)}</span></div></div>
    <p>{lead ? `Ask ${joinNames(leads, { conj: 'or' })}, ${groupRole(leads)}. They'll point you to the right person.` : "Ask a project manager, and they'll point you to the right person."}</p>
    {lead ? <div className="who-to-ask__actions"><MessageLinks people={leads} /></div> : <NoOne />}
    <OtherContacts people={answer.people} skip={leads.length} />
  </div>
  const service = bestService(unit, need.keywords)
  const firsts = joinNames(leads, { first: true, conj: 'or' })
  return <div className="who-to-ask__card">
    <Who unit={unit} answer={answer} />
    {answer.viewerLeads ? <p>{unit.name} handles {need.label}, and that's your committee. {lead ? `If you need a second opinion, ask ${firsts}.` : 'Ask a project manager if you need help.'}</p>
      : service ? <p>{unit.name} handles {need.label}. Send a request so it's tracked, or message {lead ? firsts : 'a project manager'} if it's quick.</p>
      : <p>{unit.name} isn't taking requests in the workspace yet, so {lead ? `message ${joinNames(leads, { conj: 'or' })} directly` : 'ask a project manager who to talk to'}.</p>}
    <div className="who-to-ask__actions">
      {service && !answer.viewerLeads ? <Link className="button button--primary" to={'/requests/services/' + service.id + '/new'}><Send size={16} strokeWidth={1.75} aria-hidden="true" />Request from {unit.code || unit.name}</Link> : null}
      {lead ? <MessageLinks people={leads} primary={!service || answer.viewerLeads} /> : <Link className="button button--secondary" to={'/team/committees/' + encodeURIComponent(unit.code)}><Users size={16} strokeWidth={1.75} aria-hidden="true" />{unit.name} page</Link>}
    </div>
    <OtherContacts people={answer.people} skip={leads.length} />
  </div>
}

function TopicResult({ name, hits, unit, loaded, viewerId, pms }: { name: string; hits: string[]; unit: BoardUnit | null; loaded: boolean; viewerId: string; pms: AskPerson[] }) {
  if (!unit) {
    const pm = pms[0]
    return <div className="who-to-ask__result">
      <h3>{name}</h3>
      {hits.length ? <p className="muted">Handles: {hits.join(', ')}</p> : null}
      {loaded ? <p className="muted">This committee isn't set up this term, so {pm ? `ask ${pm.name}, a project manager.` : 'ask a project manager.'}</p> : null}
      {loaded && pm ? <div className="who-to-ask__actions"><MessageButton person={pm} /></div> : null}
    </div>
  }
  const answer = askFor(unit, viewerId, pms)
  const leads = leadGroup(answer)
  return <div className="who-to-ask__result">
    <Who unit={unit} answer={answer} />
    {hits.length ? <p className="muted">Handles: {hits.join(', ')}{unit.name !== name ? ` (${name})` : ''}</p> : null}
    <div className="who-to-ask__actions">
      <MessageLinks people={leads} />
      <Link className="button button--quiet" to={'/team/committees/' + encodeURIComponent(unit.code)}>{unit.name} page<ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" /></Link>
    </div>
  </div>
}
