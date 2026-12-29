import { useEffect, useMemo, useState } from 'react'
import { followRead } from '../../lib/readCache'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { Search, Settings2 } from 'lucide-react'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { PageHeading } from '../../components/Page'
import { matchesWords } from '../../components/list'
import { Avatar, Button, Disclosure, InlineError, Row, RowList, SegmentedTabs, Sheet, SectionLoader, StageEmptyState, announce, toast } from '../../components/stage'
import { TextField } from '../../components/TextField'
import type { PeopleGateway, Person } from './gateway'
import { ContactLinks } from './ContactLinks'
import { HiddenField } from '../admin/visibility/HiddenField'
import './people.css'

export function DirectoryPage({ api }: { api: PeopleGateway }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext; const [params] = useSearchParams()
  return <PeoplePage key={context.termId} api={api} termId={context.termId} focusId={params.get('contact') ?? undefined} />
}

const ALL = '__all'

const hiddenNames: Record<string, string> = { messenger: 'Messenger', telegram: 'Telegram', phone: 'Phone', externalContact: 'Other contact' }
/** "Messenger, Telegram and phone" for the fields the server hid. */
function hiddenLabel(fields: string[]) {
  // Brand names keep their capitals; plain words go lower case after the first.
  const names = fields.map(f => hiddenNames[f] ?? 'Contact').map((n, i) => i && !['Messenger', 'Telegram'].includes(n) ? n.toLowerCase() : n)
  return names.length > 1 ? names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1] : names[0]
}

/**
 * People: search first, committee chips, the directory grouped by committee (yours first), and a
 * person sheet with contact buttons. Admins also get a way into People and roles for that person.
 */
/** People in charge of something: each opens their contact sheet; you show as "you". */
function Names({ list, self, onOpen }: { list: { id: string; name: string }[]; self: string[]; onOpen: (id: string) => void }) {
  return <>{list.map((p, i) => <span key={p.id}>{i ? ', ' : ''}{self.includes(p.id) ? 'you'
    : <button type="button" className="people-who__person" onClick={() => onOpen(p.id)} aria-label={`Message ${p.name}`}>{p.name}</button>}</span>)}</>
}

export function PeoplePage({ api, termId, focusId }: { api: PeopleGateway; termId: string; focusId?: string }) {
  const [data, setData] = useState<Awaited<ReturnType<PeopleGateway['read']>> | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [query, setQuery] = useState('')
  const [committee, setCommittee] = useState(ALL)
  const [open, setOpen] = useState<string | null>(focusId ?? null)
  useEffect(() => {
    return followRead('people.read', [termId], () => api.read(termId), result => { setData(result); setError(false) }, () => setError(true), attempt)
  }, [api, termId, attempt])
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const selfIds = [context && 'memberId' in context ? context.memberId : null, context && 'termMembershipId' in context ? (context as { termMembershipId?: string }).termMembershipId : null].filter((id): id is string => !!id)
  const manager = !!context && !isGuest(context) && ['roles.manage', 'admin.configure'].some(c => context.capabilities.includes(c))
  // PMs (both capabilities, like the server's full_admin) can rename anyone, e.g. to the nickname people use.
  const pm = !!context && !isGuest(context) && ['roles.manage', 'admin.configure'].every(c => context.capabilities.includes(c))
  function renamed(id: string, name: string) {
    setData(d => d ? { ...d, people: d.people.map(p => p.id === id ? { ...p, name } : p) } : d)
  }

  const people = useMemo(() => [...(data?.people ?? [])].sort((a, b) => a.name.localeCompare(b.name)), [data])
  const mine = people.find(p => selfIds.includes(p.id))?.units[0]
  const committees = useMemo(() => {
    const set = new Set(people.flatMap(p => p.units))
    return [...set].sort((a, b) => a === mine ? -1 : b === mine ? 1 : a.localeCompare(b))
  }, [people, mine])
  const shown = people.filter(p => (committee === ALL || p.units.includes(committee))
    && matchesWords([p.name, ...p.units, ...p.roles, p.course, p.skills].filter(Boolean).join(' '), query))
  const groups = useMemo(() => {
    const map = new Map<string, Person[]>()
    for (const p of shown) {
      const key = committee !== ALL ? committee : p.units[0] ?? (p.roles.length ? 'Leadership and other roles' : 'No committee yet')
      map.set(key, [...(map.get(key) ?? []), p])
    }
    const rank = (k: string) => k === mine ? -2 : k === 'Leadership and other roles' ? -1 : k === 'No committee yet' ? 1 : 0
    return [...map].sort(([a], [b]) => rank(a) - rank(b) || a.localeCompare(b))
  }, [shown, committee, mine])
  useEffect(() => { if (data) announce(`${shown.length} ${shown.length === 1 ? 'person' : 'people'} shown`) }, [shown.length, data])
  const person = open ? people.find(p => p.id === open) ?? null : null

  return <div className="people-page">
    <PageHeading title="People" description={data ? `${people.length} people in ${committees.length} committees` : 'Everyone on the core team this term.'} />
    {error && !data ? <InlineError title="Couldn't load People" description="Check your connection and try again." onRetry={() => setAttempt(n => n + 1)} />
      : !data ? <SectionLoader rows={6} label="Loading people" />
        : !people.length ? <StageEmptyState title="No one in the directory yet" description="The project managers haven't added this term's roster yet." art="nothingAssigned" />
          : <>
            <div className="people-search">
              <Search aria-hidden="true" />
              <label htmlFor="people-search" className="visually-hidden">Search people</label>
              <input id="people-search" type="search" placeholder="Search by name, committee or role" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
            </div>
            <div className="people-chips">
              <SegmentedTabs as="radio" size="sm" label="Committee" value={committee} onChange={setCommittee}
                options={[{ value: ALL, label: 'Everyone' }, ...committees.map(c => ({ value: c, label: c === mine ? `${c} (yours)` : c }))]} />
            </div>
            {!shown.length ? <StageEmptyState compact title="No one matches that" description="Try a first name or a committee." art="noOneMatches" />
              : groups.map(([name, list]) => <RowList key={name} title={name === mine ? `${name} (your committee)` : name} count={list.length} headingLevel={2}>
                {list.map(p => <Row key={p.id} icon={<Avatar name={p.name} size="sm" />} title={p.name}
                  meta={(p.roles.join(' · ') || 'Member') + (p.signedIn === false ? ' · Not signed in yet' : '')} onClick={() => setOpen(p.id)} label={`${p.name}, ${p.roles.join(', ') || 'member'}. Open contact details`} />)}
              </RowList>)}
            {data.processes.length ? <Disclosure title="Who handles what" meta={data.processes.length}>
              <ul className="people-who">{data.processes.map(process => <li key={process.id} id={`process-${process.id}`}>
                <span className="people-who__job">{process.name}</span>
                <span className="people-who__name">{process.primary.length ? <Names list={process.primary} self={selfIds} onOpen={setOpen} /> : 'Not set yet, ask a project manager'}{process.backup.length ? <>, backup <Names list={process.backup} self={selfIds} onOpen={setOpen} /></> : null}</span>
              </li>)}</ul>
              <p className="people-hint">Not sure who to ask? <Link to="/team/ask">Who do I ask?</Link></p>
            </Disclosure> : null}
          </>}
    {person ? <Sheet open={!!open} onClose={() => setOpen(null)} title={person.name} description={[person.roles.join(' · ') || 'Member', person.units.join(', '), person.signedIn === false ? 'Not signed in yet' : ''].filter(Boolean).join(' · ')}>
      <div className="people-sheet__head"><Avatar name={person.name} size="lg" /></div>
      <ContactLinks name={person.name} messenger={person.messenger} telegram={person.telegram} />
      <dl className="people-facts">
        {person.contact ? <div><dt>Email</dt><dd><a href={`mailto:${person.contact}`}>{person.contact}</a></dd></div> : null}
        {person.course || person.year ? <div><dt>Course</dt><dd>{[person.course, person.year].filter(Boolean).join(', year ')}</dd></div> : null}
        {person.skills ? <div><dt>What they're good at</dt><dd>{person.skills}</dd></div> : null}
        {person.pronunciation ? <div><dt>Say their name</dt><dd>{person.pronunciation}</dd></div> : null}
        {person.hidden?.length ? <div><dt>{hiddenLabel(person.hidden)}</dt><dd><HiddenField by={person.hiddenBy ?? 'org'} label={hiddenLabel(person.hidden)} /></dd></div>
          : !person.contact && !person.messenger && !person.telegram ? <div><dt>Contact</dt><dd>Nothing is shared yet. Ask their committee head.</dd></div> : null}
      </dl>
      {pm && api.setName ? <NameEditor key={person.id} person={person} save={(name, requestId) => api.setName!(termId, person.id, name, requestId)} onSaved={name => renamed(person.id, name)} /> : null}
      {manager ? <RowList label="Admin" plain>
        <Row icon={<Settings2 />} title="Manage in People and roles" meta="Position, nudges, remove from the team" to={`/team/setup?person=${encodeURIComponent(person.id)}`} />
      </RowList> : null}
    </Sheet> : null}
  </div>
}

/** PM-only: change how a member's name shows across the workspace. Old records keep the name used then. */
function NameEditor({ person, save, onSaved }: { person: Person; save: (name: string, requestId: string) => Promise<string>; onSaved: (name: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(person.name)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [requestId, setRequestId] = useState(() => crypto.randomUUID())
  if (!editing) return <div className="people-rename"><Button variant="secondary" size="sm" onClick={() => { setValue(person.name); setError(''); setEditing(true) }}>Edit name</Button></div>
  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const clean = value.trim()
    if (!clean || clean.length > 120) { setError('Use 1 to 120 characters.'); return }
    setBusy(true)
    try {
      const saved = await save(clean, requestId)
      onSaved(saved); setEditing(false); setRequestId(crypto.randomUUID())
      toast(`Name changed to ${saved}.`)
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't save.") } finally { setBusy(false) }
  }
  return <form className="people-rename people-rename--open" onSubmit={e => void submit(e)}>
    <TextField placeholder="Example: Juan dela Cruz" id="people-rename" label="Name shown in the workspace" hint="Use the name or nickname people know them by. Past records still keep the old name." value={value} maxLength={120} autoFocus
      error={error || undefined} onChange={e => { setValue(e.target.value); setError(''); setRequestId(crypto.randomUUID()) }} />
    <div className="people-rename__actions">
      <Button variant="primary" size="sm" type="submit" pending={busy} pendingLabel="Saving">Save name</Button>
      <Button variant="quiet" size="sm" onClick={() => setEditing(false)} disabled={busy}>Cancel</Button>
    </div>
  </form>
}
