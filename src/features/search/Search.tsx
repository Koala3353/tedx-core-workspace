import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate, useRouteLoaderData, useSearchParams } from 'react-router'
import { Search as SearchIcon, X } from 'lucide-react'
import { onPageReturn } from '../../lib/pageReturn'
import { PageHeading } from '../../components/Page'
import { StageEmptyState, InlineError } from '../../components/stage/states'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { HowThisWorks } from '../shared/HowThisWorks'
import type { SearchApi } from './api'
import {
  Highlight, fallbackIcon, findFilters, isLate, kindGroup, kindIcon, kindLabel, metaLine, personalize, readRecents,
  reasonLabel, rememberItem, rememberQuery, useFind,
} from './engine'
import './search.css'

export function Search({ api }: { api: SearchApi }) {
  const c = useRouteLoaderData('workspace') as WorkspaceContext
  return isGuest(c)
    ? <><PageHeading title="Find" /><p>Search isn't available for guests, so use the links that were shared with you.</p></>
    : <SearchBody key={c.termId + c.termMembershipId} api={api} term={c.termId} member={c.memberId} />
}

function SearchBody({ api, term, member }: { api: SearchApi; term: string; member: string }) {
  const [params, setParams] = useSearchParams()
  const navigate = useNavigate()
  const inputId = useId(), listId = useId()
  const box = useRef<HTMLInputElement>(null)
  const [q, setQ] = useState(() => (params.get('q') ?? '').slice(0, 120))
  const [filter, setFilter] = useState(() => { const k = params.get('kind'); return findFilters.some(f => f.value === k) ? k! : 'all' })
  const [attempt, setAttempt] = useState(0)
  const [active, setActive] = useState(-1)
  const [terms, setTerms] = useState<{ id: string; label: string }[] | null>(null)
  const [recents] = useState(() => readRecents(member))
  const kinds = findFilters.find(f => f.value === filter)?.kinds ?? null
  const trimmed = q.trim()
  const found = useFind(api, term, trimmed, { kinds, limit: 50, zeroState: true, delay: 200, attempt })
  const rows = useMemo(() => personalize(found.rows, recents.items), [found.rows, recents.items])
  const fresh = found.query === trimmed.slice(0, 120)
  const searching = found.status === 'loading'

  useEffect(() => { box.current?.focus() }, [])

  // Other terms (when the person has more than one): read on open and when they return to the tab.
  useEffect(() => {
    const readTerms = api.terms; if (!readTerms) return
    let live = true
    const refresh = () => { if (document.visibilityState !== 'hidden') void readTerms(term).then(v => { if (live) setTerms(v) }, () => undefined) }
    refresh(); const stop = onPageReturn(refresh)
    return () => { live = false; stop() }
  }, [api, term])

  // The query and filter live in the URL (replace, not push) so Back and reload restore them.
  useEffect(() => {
    const next = new URLSearchParams(params)
    if (trimmed) next.set('q', trimmed); else next.delete('q')
    if (filter !== 'all') next.set('kind', filter); else next.delete('kind')
    if (next.toString() === params.toString()) return
    const t = window.setTimeout(() => setParams(next, { replace: true }), 300)
    return () => window.clearTimeout(t)
  }, [trimmed, filter, params, setParams])

  const groups = useMemo(() => {
    const out: { name: string; rows: typeof rows }[] = []
    for (const row of fresh || searching ? rows : []) {
      const name = trimmed ? kindGroup[row.kind] : 'Your open work'
      const g = out.find(x => x.name === name)
      if (g) g.rows.push(row); else out.push({ name, rows: [row] })
    }
    return out
  }, [rows, fresh, searching, trimmed])
  const flat = groups.flatMap(g => g.rows)

  const open = (row: (typeof rows)[number]) => {
    rememberItem(member, { kind: row.kind, id: row.id, title: row.title, href: row.href, meta: metaLine(row) || kindLabel[row.kind] })
    rememberQuery(member, trimmed)
  }
  // Enter before this query's results arrive opens the top result once they do (or says there are none).
  const enterFor = useRef<string | null>(null)
  const ready = fresh && found.status === 'ready'
  useEffect(() => {
    if (enterFor.current === null || enterFor.current !== trimmed || !ready) return
    enterFor.current = null
    const row = flat[0]
    if (row) { open(row); void navigate(row.href) }
  })
  function keys(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' && (!ready || !flat.length)) {
      event.preventDefault()
      if (trimmed.length >= 2 && !ready) enterFor.current = trimmed
      else if (trimmed.length === 1) box.current?.focus()
      return
    }
    if (!flat.length) return
    if (event.key === 'ArrowDown') { event.preventDefault(); setActive(i => Math.min(i + 1, flat.length - 1)) }
    else if (event.key === 'ArrowUp') { event.preventDefault(); setActive(i => Math.max(i - 1, -1)) }
    else if (event.key === 'Enter') {
      const row = flat[active >= 0 ? active : 0]
      if (row) { event.preventDefault(); open(row); void navigate(row.href) }
    }
  }
  useEffect(() => { if (active >= 0) document.getElementById(`${listId}-${active}`)?.scrollIntoView({ block: 'nearest' }) }, [active, listId])

  const filterLabel = findFilters.find(f => f.value === filter)?.label.toLowerCase() ?? ''
  const noMatches = !!trimmed && trimmed.length >= 2 && fresh && found.status === 'ready' && !rows.length
  const status = searching ? 'Searching…' : found.status === 'error' ? 'Search failed.' : noMatches ? 'No matches.'
    : trimmed.length >= 2 && fresh ? `${rows.length} ${rows.length === 1 ? 'result' : 'results'}${rows.length >= 50 ? ', showing the best 50' : ''}.` : ''
  let index = -1

  return <div className="find-page">
    <PageHeading title="Find" description="Find tasks, people, committees, events, announcements, guides, files and links you can see, with your own work first." />
    <form className="find-page__form" role="search" onSubmit={event => { event.preventDefault(); setAttempt(n => n + 1) }}>
      <label className="visually-hidden" htmlFor={inputId}>Search the workspace</label>
      <div className="find-page__box">
        <SearchIcon className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        <input ref={box} id={inputId} className="find-page__input" type="search" value={q} maxLength={120} enterKeyHint="search" autoComplete="off" spellCheck={false}
          placeholder="Try a task, a name, TASK-012 or a room" role="combobox" aria-expanded={flat.length > 0} aria-controls={listId} aria-autocomplete="list"
          aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
          onChange={event => { setQ(event.target.value); setActive(-1) }} onKeyDown={keys} />
        {searching ? <span className="find-spinner" aria-hidden="true" /> : null}
        {q ? <button type="button" className="icon-button find-page__clear" aria-label="Clear the search" onClick={() => { setQ(''); setActive(-1); box.current?.focus() }}><X className="icon" size={18} strokeWidth={1.75} aria-hidden="true" /></button> : null}
      </div>
      <div className="find-page__filters" role="radiogroup" aria-label="Show">
        {findFilters.map(f => <button key={f.value} type="button" role="radio" aria-checked={filter === f.value}
          className={`find-chip${filter === f.value ? ' is-on' : ''}`} onClick={() => { setFilter(f.value); setActive(-1) }}>{f.label}</button>)}
      </div>
      {terms && terms.length > 1 ? <label className="find-page__term">Term
        <select value={term} onChange={e => { const next = new URLSearchParams(params); next.set('term', e.target.value); setParams(next) }}>
          {terms.map(t => <option value={t.id} key={t.id}>{t.label}</option>)}
        </select></label> : null}
    </form>
    <p className="visually-hidden" role="status" aria-live="polite">{status}</p>

    {found.status === 'error' ? <InlineError title={found.denied ? "You can't search right now" : "Couldn't search"}
      description={found.denied ? 'Sign in again, then try once more.' : 'Your search is kept while you check your connection.'}
      onRetry={found.denied ? undefined : () => setAttempt(n => n + 1)} noDeveloper={found.denied} /> : null}

    {trimmed.length === 1 ? <p className="find-page__note">Keep typing, because search starts at two letters.</p> : null}

    {noMatches ? <StageEmptyState level={2} art="noMatches" title={`No matches for "${trimmed.length > 40 ? trimmed.slice(0, 40) + '…' : trimmed}"`}
      description={filter !== 'all' ? `Nothing in ${filterLabel}. Try All, check the spelling, or use fewer words.` : 'Check the spelling, try fewer words, or search by reference, like TASK-012. Private request details and file contents are never searched.'}
      action={filter !== 'all'
        ? <button type="button" className="button button--secondary" onClick={() => setFilter('all')}>Search everything</button>
        : <Link className="button button--secondary" to={'/team/ask?q=' + encodeURIComponent(trimmed)}>Who do I ask?</Link>} /> : null}

    {!trimmed && fresh && found.status === 'ready' && !rows.length ? <StageEmptyState level={2} art="allDone" title="Nothing open is assigned to you"
      description="Type above to search everything you can see. Try a committee name, a person, or a reference like TASK-012." /> : null}

    {groups.length ? <div id={listId} role="listbox" aria-label="Search results" className={`find-results${searching && !fresh ? ' is-stale' : ''}`} aria-busy={searching || undefined}>
      {groups.map(g => <section key={g.name} role="group" aria-label={g.name} className="find-results__group">
        <h2 className="find-results__heading" aria-hidden="true">{g.name}<span className="find-results__count">{g.rows.length}</span></h2>
        {g.rows.map(row => {
          index++
          const i = index, Icon = kindIcon[row.kind] ?? fallbackIcon
          const hint = reasonLabel[row.reason] ?? (row.familiar ? 'You opened this' : undefined)
          return <Link key={row.kind + row.id} id={`${listId}-${i}`} role="option" aria-selected={i === active} to={row.href}
            className={`find-row${i === active ? ' is-active' : ''}`} onClick={() => open(row)} onMouseMove={() => { if (i !== active) setActive(i) }}>
            <span className="find-row__icon"><Icon size={18} strokeWidth={1.75} aria-hidden="true" /></span>
            <span className="find-row__body">
              <span className="find-row__title"><Highlight text={row.title} query={trimmed} /></span>
              <span className={`find-row__meta${isLate(row) ? ' is-late' : ''}`}>
                {hint ? <span className="find-hint">{hint}</span> : null}
                <span>{[kindLabel[row.kind], metaLine(row)].filter(Boolean).join(' · ')}</span>
              </span>
            </span>
          </Link>
        })}
      </section>)}
    </div> : null}

    <HowThisWorks><p>Results follow the same rules as the rest of the app, so you only see what you could already open. Your own tasks and your committee come first, then things due soon and things you open often. Private request details, profiles, email addresses and file contents are never searched. Press Ctrl K or Cmd K anywhere to search without leaving the page.</p></HowThisWorks>
  </div>
}
