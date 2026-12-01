import { useId, useState } from 'react'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { ArrowRight, Mail, Search, Send, Users } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { useBoard } from '../committee-pages/useBoard'
import { findUnit, leadContacts, roleLabel, type BoardPerson, type BoardUnit } from '../committee-pages/board'
import { bestService, resolveNeed, type WhoToAskApi } from './api'
import { matchTopics, needs, type Need } from './topics'
import './who-to-ask.css'

/*
 * "Who do I ask?": the chips that worked for everyone in testing, then one answer card that always
 * ends at a person (the head, the main contact, or your own head), then a topic search.
 */
const sentence = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const firstName = (name: string) => name.split(/\s+/)[0]
const hue = (code: string) => String((code.charCodeAt(0) * 37 + (code.charCodeAt(1) || 0) * 11) % 360)
const initials = (name: string) => name.split(/\s+/).slice(0, 2).map(w => w[0] ?? '').join('').toUpperCase()

export function WhoToAskPage({ api }: { api?: WhoToAskApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const heading = <PageHeading title="Who do I ask?" description="Pick what you need. You'll see the committee that handles it and the person to message." />
  if (!context || isGuest(context)) return <div className="who-to-ask">{heading}<StageEmptyState framed art="noAccess" title="Not available for guests" description="Ask the person who shared this workspace with you." action={<Link className="button button--secondary" to="/shared">Shared with me</Link>} /></div>
  return <WhoToAskBody key={context.termId} api={api} termId={context.termId} heading={heading} />
}

function WhoToAskBody({ api, termId, heading }: { api?: WhoToAskApi; termId: string; heading: React.JSX.Element }) {
  const state = useBoard(api?.board, termId)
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
        ? <StageEmptyState level={3} compact title="Contacts aren't switched on yet" description="They appear once the latest workspace update is installed. Meanwhile, check People or ask your own head." action={<Link className="button button--secondary" to="/people">People</Link>} />
        : state.error ? <InlineError title="Couldn't load who to ask" description={state.error} onRetry={state.reload} />
        : <Skeleton rows={2} label="Finding who to ask" />)
        : <NeedAnswer key={selected.id} need={selected} unit={resolveNeed(selected, units)} />) : null}
    </div>

    <section className="who-to-ask__search">
      <label htmlFor={searchId} className="who-to-ask__lead">Or search a topic</label>
      <div className="who-to-ask__field">
        <Search className="icon" size={18} aria-hidden="true" />
        <input id={searchId} type="search" value={query} placeholder="Sponsors, LED wall, ushers…" autoComplete="off"
          onChange={e => { setQuery(e.target.value); setParams(p => { const next = new URLSearchParams(p); if (e.target.value.trim()) next.set('q', e.target.value); else next.delete('q'); return next }, { replace: true, preventScrollReset: true }) }} />
      </div>
      {query.trim() ? <div aria-live="polite">
        {!matches.length && !needHits.length ? <StageEmptyState level={3} compact art="noMatches" title={`No committee lists "${query.trim()}" yet`} description="Try another word, or pick a need above. Still stuck? Ask your own head. They know who handles what." action={<Link className="button button--secondary" to="/team/committees">See every committee</Link>} /> : null}
        {needHits.length ? <div className="who-to-ask__chips who-to-ask__chips--small">{needHits.map(n => <button key={n.id} type="button" className="who-to-ask__chip" aria-pressed={selected?.id === n.id} onClick={() => choose(n)}>I need {n.label}</button>)}</div> : null}
        {matches.length ? <ul className="who-to-ask__results">{dedupe(matches.map(m => ({ ...m, unit: findUnit(units, m.group.codes) }))).map(m => <li key={m.key}>
          <TopicResult name={m.group.name} hits={m.hits} unit={m.unit} loaded={!!state.board} />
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

/** A message button for a person: their email if listed, else their committee page. */
function MessageButton({ person, unit, primary }: { person: BoardPerson | null; unit: BoardUnit; primary?: boolean }) {
  const cls = 'button' + (primary ? ' button--primary' : ' button--secondary')
  if (person?.contact) return <a className={cls} href={'mailto:' + person.contact}><Mail size={16} strokeWidth={1.75} aria-hidden="true" />Message {firstName(person.name)}</a>
  return <Link className={cls} to={'/team/committees/' + encodeURIComponent(unit.code)}><Users size={16} strokeWidth={1.75} aria-hidden="true" />{unit.name} page</Link>
}

function Who({ unit, lead }: { unit: BoardUnit; lead: BoardPerson | null }) {
  return <div className="who-to-ask__who">
    <span className="who-to-ask__av" aria-hidden="true" style={{ ['--h' as string]: hue(unit.code || unit.name) }}>{initials(lead?.name ?? unit.name)}</span>
    <div><b>{unit.name}{unit.code && unit.code !== unit.name ? ` (${unit.code})` : ''}</b>
      <span>{lead ? `Ask ${lead.name}, the ${lead.role === 'head' ? 'head' : roleLabel[lead.role].toLowerCase()}` : 'No head is listed yet'}</span></div>
  </div>
}

function OtherContacts({ leads }: { leads: BoardPerson[] }) {
  if (leads.length < 2) return null
  return <ul className="who-to-ask__people">{leads.slice(1).map(p => <li key={p.id}>
    <span><b>{p.name}</b> <span className="muted">· {roleLabel[p.role]}</span></span>
    {p.contact ? <a href={'mailto:' + p.contact}>{p.contact}</a> : null}
  </li>)}</ul>
}

function NeedAnswer({ need, unit }: { need: Need; unit: BoardUnit | null }) {
  if (!unit) return <div className="who-to-ask__card">
    <div className="who-to-ask__who"><span className="who-to-ask__mark" aria-hidden="true">?</span><div><b>No committee handles this yet</b><span>{sentence(need.label)}</span></div></div>
    <p>Ask your own head or the Project Managers. They'll point you to the right person.</p>
    <div className="who-to-ask__actions"><Link className="button button--secondary" to="/people"><Users size={16} strokeWidth={1.75} aria-hidden="true" />Find them in People</Link></div>
  </div>
  const leads = leadContacts(unit), lead = leads[0] ?? null
  const service = bestService(unit, need.keywords)
  return <div className="who-to-ask__card">
    <Who unit={unit} lead={lead} />
    {service ? <>
      <p>{unit.name} handles {need.label}. Send a request so it's tracked, or message {lead ? firstName(lead.name) : 'them'} if it's quick.</p>
      <div className="who-to-ask__actions">
        <Link className="button button--primary" to={'/requests/services/' + service.id + '/new'}><Send size={16} strokeWidth={1.75} aria-hidden="true" />Request from {unit.code || unit.name}</Link>
        <MessageButton person={lead} unit={unit} />
      </div>
    </> : <>
      <p>{unit.name} isn't taking requests in the workspace yet, so {lead ? `message ${lead.name} directly` : 'check their committee page, or ask your own head who to talk to'}.</p>
      <div className="who-to-ask__actions"><MessageButton person={lead} unit={unit} primary /></div>
    </>}
    <OtherContacts leads={leads} />
  </div>
}

function TopicResult({ name, hits, unit, loaded }: { name: string; hits: string[]; unit: BoardUnit | null; loaded: boolean }) {
  if (!unit) return <div className="who-to-ask__result">
    <h3>{name}</h3>
    {hits.length ? <p className="muted">Handles: {hits.join(', ')}</p> : null}
    {loaded ? <p className="muted">This committee isn't set up this term. Ask your own head or the Project Managers.</p> : null}
  </div>
  const lead = leadContacts(unit)[0] ?? null
  return <div className="who-to-ask__result">
    <Who unit={unit} lead={lead} />
    {hits.length ? <p className="muted">Handles: {hits.join(', ')}{unit.name !== name ? ` (${name})` : ''}</p> : null}
    <div className="who-to-ask__actions">
      <MessageButton person={lead} unit={unit} />
      {lead?.contact ? <Link className="button button--quiet" to={'/team/committees/' + encodeURIComponent(unit.code)}>{unit.name} page<ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" /></Link> : null}
    </div>
  </div>
}
