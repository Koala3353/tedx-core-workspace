import { useCallback, useEffect, useMemo, useState } from 'react'
import { matchesWords } from '../../components/list'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { BellRing, ClipboardPaste, Search, SlidersHorizontal, UserPlus, X } from 'lucide-react'
import { PageHeading } from '../../components/Page'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { Avatar, Button, Disclosure, Row, RowList, SegmentedTabs, SelectField, Sheet, SheetActions, StageEmptyState, StatusPill, announce, toast } from '../../components/stage'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { useShellServices } from '../../app/shellServices'
import type { Committee, Failure, NudgeKind, Position, RemovalPreview, RemovedMember, RemovedMembers as Removed, RemoveResult, TeamPerson, TeamSetup, TeamSetupApi, Wave } from './api'
import { AddPersonDialog, PasteListDialog } from './AddPeople'
import { Dialog } from './Dialog'
import { PersonSheet, positionLine, setupPills } from './PersonSheet'
import { RemovedMembers } from './RemovedMembers'
import { firstName, removalFailureText } from './removal'
import { nudgeKinds, nudgeLabels, nudgeOpen, statusFilters, waveLabels, type StatusFilter } from './model'
import './team-setup.css'
import { NoAccess, NotSwitchedOn as SwitchArt } from '../../components/illustrations'

export const teamSetupCapabilities = ['roles.manage', 'admin.configure'] as const

/** The workspace context when the viewer may manage the roster; null otherwise. */
export function useRosterManager(): WorkspaceContext | null {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  return teamSetupCapabilities.some(c => context.capabilities.includes(c)) ? context : null
}

/** The page takes the api as a prop; it falls back to `gateway.teamSetup` from the shell services. */
export function useTeamSetupApi(api?: TeamSetupApi): TeamSetupApi | undefined {
  const { gateway } = useShellServices()
  return api ?? gateway?.teamSetup
}

type Load = { state: 'loading' } | { state: 'ready'; data: TeamSetup } | { state: 'failed'; reason: Failure }

export function useTeamSetup(api: TeamSetupApi | undefined, termId: string | undefined) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!api || !termId) return
    let live = true
    api.read(termId).then(outcome => { if (live) setLoad(outcome.ok ? { state: 'ready', data: outcome.value } : { state: 'failed', reason: outcome.reason }) })
    return () => { live = false }
  }, [api, termId, version])
  const refresh = useCallback(() => setVersion(v => v + 1), [])
  return { load: !api ? { state: 'failed', reason: 'not_deployed' } as Load : load, refresh }
}

/** Removed members for this term; `null` while loading or when the feature isn't deployed. */
function useRemoved(api: TeamSetupApi | undefined, termId: string | undefined) {
  const [data, setData] = useState<Removed | null>(null)
  const [version, setVersion] = useState(0)
  useEffect(() => {
    if (!api || !termId) return
    let live = true
    api.removedMembers(termId).then(outcome => { if (live) setData(outcome.ok ? outcome.value : null) })
    return () => { live = false }
  }, [api, termId, version])
  return { removed: data, refreshRemoved: useCallback(() => setVersion(v => v + 1), []) }
}

function NotSwitchedOn() {
  return <EmptyState illustration={<SwitchArt />} title="People and roles isn't switched on yet" description="This page needs a workspace update that hasn't been applied yet, so message the developer to apply it. After that, you'll see who has signed in, installed the app and finished the tour here." />
}

function Stat({ label, value, total }: { label: string; value: number; total: number }) {
  return <div className="ts-stat">
    <dt>{label}</dt>
    <dd><span className="tnum">{value}</span><span className="ts-stat__total tnum">/{total}</span></dd>
  </div>
}

type Pending = { kind: NudgeKind; people: TeamPerson[] }
type View = 'team' | 'removed'

const nudgeTitles: Record<NudgeKind, string> = { sign_in: 'Not signed in', install: 'App not installed', tutorial: 'Tour not finished', reminders: 'Reminders off', telegram: 'No Telegram' }

export function TeamSetupPage({ api: apiProp }: { api?: TeamSetupApi }) {
  const manager = useRosterManager()
  const api = useTeamSetupApi(apiProp)
  const termId = manager?.termId
  const { load, refresh } = useTeamSetup(manager ? api : undefined, termId)
  const { removed, refreshRemoved } = useRemoved(manager ? api : undefined, termId)
  const [params, setParams] = useSearchParams()
  const [committees, setCommittees] = useState<Committee[]>([])
  const [dialog, setDialog] = useState<'add' | 'paste' | null>(null)
  const [nudge, setNudge] = useState<Pending | null>(null)
  const [selected, setSelected] = useState<string | null>(() => params.get('person'))
  const [sheetOpen, setSheetOpen] = useState(() => !!params.get('person'))
  const [filtersOpen, setFiltersOpen] = useState(false)
  const [committee, setCommittee] = useState('')
  const [wave, setWave] = useState<Wave | '' | 'none'>('')
  const [status, setStatus] = useState<StatusFilter>('all')
  const [query, setQuery] = useState('')
  const [view, setView] = useState<View>(() => params.get('view') === 'removed' ? 'removed' : 'team')

  useEffect(() => {
    if (!api || !termId || !manager) return
    let live = true
    api.committees(termId).then(outcome => { if (live && outcome.ok) setCommittees(outcome.value) })
    return () => { live = false }
  }, [api, termId, manager])

  const data = load.state === 'ready' ? load.data : null
  const people = useMemo(() => data?.people ?? [], [data])
  const filtered = useMemo(() => {
    const test = statusFilters.find(f => f.value === status)?.test ?? (() => true)
    // Same matching as every other list: accents and case ignored, every word must appear somewhere.
    return people.filter(p => (!committee || (committee === 'none' ? !p.committeeCode : p.committeeCode === committee))
      && (!wave || (wave === 'none' ? !p.wave : p.wave === wave)) && test(p)
      && matchesWords([p.name, p.email, p.committee, p.committeeCode, p.position].filter(Boolean).join(' '), query))
  }, [people, committee, wave, status, query])
  const grouped = useMemo(() => {
    const map = new Map<string, TeamPerson[]>()
    for (const p of [...filtered].sort((a, b) => a.name.localeCompare(b.name))) {
      const key = p.committee ?? ''
      map.set(key, [...(map.get(key) ?? []), p])
    }
    return [...map].sort(([a], [b]) => !a ? 1 : !b ? -1 : a.localeCompare(b)).map(([name, list]) => ({ name: name || 'No committee yet', list }))
  }, [filtered])
  const committeeChoices = useMemo(() => {
    const seen = new Map<string, string>()
    for (const c of committees) seen.set(c.code, c.name)
    for (const p of people) if (p.committeeCode && !seen.has(p.committeeCode)) seen.set(p.committeeCode, p.committee ?? p.committeeCode)
    return [...seen].map(([code, name]) => ({ code, name })).sort((a, b) => a.name.localeCompare(b.name))
  }, [committees, people])

  // A deep link (?person=) can name a membership or a member id.
  const person = selected ? people.find(p => p.membershipId === selected || p.memberId === selected) ?? null : null
  const extraFilters = (committee ? 1 : 0) + (wave ? 1 : 0)
  useEffect(() => { if (data) announce(`${filtered.length} ${filtered.length === 1 ? 'person' : 'people'} shown`) }, [filtered.length, data])

  if (!manager) {
    return <><PageHeading title="People and roles" /><EmptyState illustration={<NoAccess />} title="Only project managers can open this" description="Ask a project manager if someone needs to be added to the team." action={<Link className="button button--secondary" to="/team">Back to Team</Link>} /></>
  }
  const heading = <PageHeading title="People and roles" description="Add people, see who's set up, nudge anyone who's stuck, and remove people who've left." />
  if (load.state === 'loading') return <>{heading}<LoadingState title="Loading the roster" rows={6} /></>
  if (load.state === 'failed') {
    if (load.reason === 'not_deployed') return <>{heading}<NotSwitchedOn /></>
    if (load.reason === 'denied') return <>{heading}<EmptyState illustration={<NoAccess />} title="Only project managers can open this" description="Your current role can't manage the roster, so ask a project manager." /></>
    return <>{heading}<ErrorState title="Couldn't load the roster" description="Check your connection and try again." action={<Button variant="secondary" onClick={refresh}>Try again</Button>} /></>
  }
  const { totals, openPositions } = load.data
  const unfilled = openPositions.filter(p => !p.holders && !(p.committeeCode === 'FIN' && p.tier === 'core'))
  const groups = nudgeKinds.map(kind => ({ kind, people: people.filter(nudgeOpen[kind]) })).filter(g => g.people.length)
  const caps = { placements: manager.capabilities.includes('admin.configure'), access: ['admin.configure', 'roles.manage'].some(c => manager.capabilities.includes(c)) }

  function openPerson(id: string) {
    setSelected(id); setSheetOpen(true)
    setParams(prev => { const n = new URLSearchParams(prev); n.set('person', id); return n }, { replace: true })
  }
  function closePerson() {
    setSheetOpen(false)
    setParams(prev => { const n = new URLSearchParams(prev); n.delete('person'); return n }, { replace: true })
  }
  function chooseView(next: View) {
    setView(next)
    setParams(prev => { const n = new URLSearchParams(prev); if (next === 'removed') n.set('view', 'removed'); else n.delete('view'); return n }, { replace: true })
  }
  function clearFilters() { setQuery(''); setCommittee(''); setWave(''); setStatus('all') }

  async function sendNudge(kind: NudgeKind, targets: TeamPerson[]): Promise<string | null> {
    if (!api || !termId) return 'People and roles is unavailable.'
    let queued = 0
    for (let i = 0; i < targets.length; i += 200) {
      const outcome = await api.nudge(termId, targets.slice(i, i + 200).map(p => p.membershipId), kind)
      if (!outcome.ok) {
        return outcome.reason === 'not_deployed' ? "Nudges aren't switched on yet because the database update is pending."
          : outcome.reason === 'denied' ? 'Only project managers can send nudges.' : "Couldn't send the nudge. Check your connection and try again."
      }
      queued += outcome.value.queued
    }
    const already = targets.length - queued
    toast(queued
      ? targets.length === 1 ? `Nudge sent. ${firstName(targets[0].name)} gets a note in the app.` : `Nudge sent to ${queued} ${queued === 1 ? 'person' : 'people'}.${already ? ` ${already} already got one today or finished that step.` : ''}`
      : targets.length === 1 ? `${firstName(targets[0].name)} already got this nudge today.` : 'Everyone selected already got this nudge today or has finished that step.', { tone: queued ? 'success' : 'info' })
    return null
  }

  async function restore(membershipId: string, version: number, name: string, reason: string): Promise<string | null> {
    if (!api || !termId) return 'People and roles is unavailable.'
    let outcome = await api.restoreMember(termId, membershipId, version, reason, crypto.randomUUID())
    if (!outcome.ok && outcome.reason === 'stale') {
      // The removal moved on since we read it: read the current version once and try again.
      const list = await api.removedMembers(termId)
      const current = list.ok ? list.value.members.find(m => m.membershipId === membershipId) : undefined
      if (current) outcome = await api.restoreMember(termId, membershipId, current.version, reason, crypto.randomUUID())
    }
    if (!outcome.ok) return removalFailureText[outcome.reason]
    const skipped = outcome.value.skippedPositions
    toast(`${firstName(name)} is back on the team.${skipped ? ` ${skipped === 1 ? 'Their old position was' : `${skipped} old positions were`} taken, so give them one in their sheet.` : ''}`)
    refresh(); refreshRemoved()
    return null
  }

  function onRemoved(preview: RemovalPreview, result: RemoveResult) {
    closePerson()
    const flagged = result.flaggedWork
    toast(`${preview.name} removed. History kept.${flagged ? ` ${flagged} open item${flagged === 1 ? '' : 's'} flagged for ${result.headsNotified ? 'their head' : 'reassignment'}.` : ''}`, {
      action: { label: 'Undo', run: async () => { const error = await restore(preview.membershipId, result.version, preview.name, 'Undone right after removing'); if (error) toast(error, { tone: 'error' }) } },
    })
    refresh(); refreshRemoved()
  }

  const removedCount = removed?.members.length ?? 0

  return <div className="team-setup">
    {heading}

    <dl className="ts-stats" aria-label="Setup progress">
      <Stat label="Signed in" value={totals.signedIn} total={totals.people} />
      <Stat label="Installed" value={totals.installed} total={totals.people} />
      <Stat label="Finished tour" value={totals.tutorialDone} total={totals.people} />
      <Stat label="Reminders on" value={totals.remindersOn} total={totals.people} />
      {totals.telegramLinked !== undefined ? <Stat label="Telegram" value={totals.telegramLinked} total={totals.people} /> : null}
      {totals.calendarAdded !== undefined ? <Stat label="Team calendar" value={totals.calendarAdded} total={totals.people} /> : null}
    </dl>
    {totals.reachSeen ? <p className="ts-muted ts-reach">The "Get your deadlines in Telegram" card has been shown to <b className="tnum">{totals.reachSeen}</b> {totals.reachSeen === 1 ? 'person' : 'people'}. <b className="tnum">{totals.reachDismissed ?? 0}</b> pressed Not now.</p> : null}
    {totals.neverOpened ? <p className="ts-never">
      <span><b className="tnum">{totals.neverOpened}</b> never opened the app.</span>
      <Button variant="secondary" size="sm" onClick={() => { chooseView('team'); setStatus('never_opened') }}>Show {totals.neverOpened === 1 ? 'them' : 'who'}</Button>
    </p> : null}

    <div className="ts-actions">
      <Button icon={<UserPlus />} onClick={() => setDialog('add')}>Add people</Button>
      <Button variant="secondary" icon={<ClipboardPaste />} onClick={() => setDialog('paste')}>Paste a list</Button>
    </div>

    {groups.length ? <RowList title="Nudge" headingLevel={2}>
      {groups.map(g => <Row key={g.kind} icon={<BellRing />} title={nudgeTitles[g.kind]}
        meta={g.people.slice(0, 3).map(p => firstName(p.name)).join(', ') + (g.people.length > 3 ? ` and ${g.people.length - 3} more` : '')}
        value={<Button size="sm" variant="secondary" onClick={() => setNudge({ kind: g.kind, people: g.people })} aria-label={nudgeLabels[g.kind].button(g.people.length)}>Nudge {g.people.length}</Button>} />)}
    </RowList> : null}

    <section aria-labelledby="ts-people-title" className="ts-people">
      <div className="ts-people__head">
        <h2 id="ts-people-title">People</h2>
        {removed ? <SegmentedTabs size="sm" label="Show" value={view} onChange={chooseView} idPrefix="ts-view"
          options={[{ value: 'team', label: `On the team ${people.length}` }, { value: 'removed', label: `Removed ${removedCount}` }]} /> : <span className="ts-muted tnum">{people.length}</span>}
      </div>

      {view === 'removed' && removed ? <div role="tabpanel" id="ts-view-panel-removed" aria-labelledby="ts-view-tab-removed">
        <RemovedMembers data={removed} restore={(m: RemovedMember) => restore(m.membershipId, m.version, m.name, 'Restored from People and roles')} />
      </div> : <div role={removed ? 'tabpanel' : undefined} id={removed ? 'ts-view-panel-team' : undefined} aria-labelledby={removed ? 'ts-view-tab-team' : undefined}>
        <div className="ts-find">
          <div className="ts-search">
            <Search aria-hidden="true" />
            <label htmlFor="ts-search" className="visually-hidden">Search people</label>
            <input id="ts-search" type="search" placeholder="Search people" autoComplete="off" value={query} onChange={e => setQuery(e.target.value)} />
          </div>
          <Button variant="secondary" icon={<SlidersHorizontal />} onClick={() => setFiltersOpen(true)} aria-label={`Filters${extraFilters ? `, ${extraFilters} on` : ''}`}>
            Filters{extraFilters ? <span className="ts-count tnum">{extraFilters}</span> : null}
          </Button>
        </div>
        <div className="ts-chips">
          <SegmentedTabs as="radio" size="sm" label="Setup status" value={status} onChange={setStatus} options={statusFilters.map(f => ({ value: f.value, label: f.label }))} />
        </div>
        {extraFilters ? <div className="ts-active">
          {committee ? <button type="button" className="ts-active__chip" onClick={() => setCommittee('')} aria-label={`Remove committee filter ${committeeChoices.find(c => c.code === committee)?.name ?? 'No committee'}`}>
            {committee === 'none' ? 'No committee' : committeeChoices.find(c => c.code === committee)?.name ?? committee}<X aria-hidden="true" /></button> : null}
          {wave ? <button type="button" className="ts-active__chip" onClick={() => setWave('')} aria-label="Remove wave filter">
            {wave === 'none' ? 'Wave not set' : waveLabels[wave]}<X aria-hidden="true" /></button> : null}
        </div> : null}

        {!people.length ? <StageEmptyState title="No one on the roster yet" description="Add people one at a time, or paste a list from Google Sheets." art="nothingAssigned" />
          : !filtered.length ? <StageEmptyState compact title="No one matches that" description="Try a first name or a committee, or clear the filters." art="noOneMatches"
            action={<Button variant="secondary" onClick={clearFilters}>Clear filters</Button>} />
            : <div className="ts-groups">
              {filtered.length !== people.length ? <p className="ts-muted ts-shown" aria-hidden="true">{filtered.length} of {people.length} people</p> : null}
              {grouped.map(group => <RowList key={group.name} title={group.name} count={group.list.length} headingLevel={3}>
                {group.list.map(p => {
                  const pills = setupPills(p)
                  return <Row key={p.membershipId} icon={<Avatar name={p.name} size="sm" />} title={p.name}
                    meta={positionLine(p, false)}
                    value={pills.length ? <span className="ts-pills">{pills.slice(0, 2).map(pill => <StatusPill key={pill.key} state={pill.state} tone={pill.tone} label={pill.label} />)}</span> : <StatusPill state="done" label="All set" />}
                    onClick={() => openPerson(p.membershipId)} label={`${p.name}, ${pills.length ? pills.map(x => x.label).join(', ') : 'all set'}. Open`} />
                })}
              </RowList>)}
            </div>}
      </div>}
    </section>

    <Disclosure title="Positions with no one yet" meta={unfilled.length}>
      {unfilled.length ? openGroups(unfilled).map(group => <div key={group.title} className="ts-gap-group">
        {group.title ? <h3 className="ts-gap-group__title">{group.title}</h3> : null}
        <ul className="ts-gaps">{group.rows.map(row => <li key={row.name}>
          <span className="ts-gaps__role">{row.name}</span>
          <span className="ts-gaps__tiers">{row.positions.map(p => <span key={p.roleCode} className="ts-gaps__tier">{tierWord(p)}</span>)}</span>
        </li>)}</ul>
      </div>) : <p className="ts-muted">Every position has someone in it.</p>}
      <p className="ts-hint">People don't need a position to sign in. A position only sets their role on the roster. Open someone's name to give them one, or pick one when you add them. Leadership and head positions can have more than one person.</p>
    </Disclosure>

    <Sheet open={filtersOpen} onClose={() => setFiltersOpen(false)} title="Filter people" description="Narrow the list by committee or wave."
      footer={<SheetActions><Button block variant="secondary" onClick={() => setFiltersOpen(false)}>Show {filtered.length} {filtered.length === 1 ? 'person' : 'people'}</Button>
        {extraFilters ? <Button block variant="quiet" onClick={() => { setCommittee(''); setWave('') }}>Clear filters</Button> : null}</SheetActions>}>
      <div className="ts-form">
        <SelectField id="ts-filter-committee" label="Committee" value={committee} onChange={e => setCommittee(e.target.value)}>
          <option value="">All committees</option>
          {committeeChoices.map(c => <option key={c.code} value={c.code}>{c.name}</option>)}
          <option value="none">No committee</option>
        </SelectField>
        <SelectField id="ts-filter-wave" label="Wave" value={wave} onChange={e => setWave(e.target.value as Wave | '' | 'none')}>
          <option value="">All waves</option>
          {(Object.keys(waveLabels) as Wave[]).map(w => <option key={w} value={w}>{waveLabels[w]}</option>)}
          <option value="none">Not set</option>
        </SelectField>
      </div>
    </Sheet>

    {dialog === 'add' && api ? <AddPersonDialog api={api} termId={manager.termId} committees={committees} openPositions={openPositions} roster={people} onClose={() => setDialog(null)} onAdded={refresh} /> : null}
    {dialog === 'paste' && api ? <PasteListDialog api={api} termId={manager.termId} committees={committees} openPositions={openPositions} roster={people} onClose={() => setDialog(null)} onAdded={refresh} /> : null}
    {nudge ? <NudgeDialog pending={nudge} onClose={() => setNudge(null)} send={async () => { const err = await sendNudge(nudge.kind, nudge.people); if (!err) { setNudge(null); refresh() } return err }} /> : null}
    {person ? <PersonSheet person={person} open={sheetOpen} api={api} termId={manager.termId} positions={openPositions} caps={caps}
      onClose={closePerson} onPositionChanged={message => { toast(message); refresh() }}
      sendNudge={async kind => { const err = await sendNudge(kind, [person]); if (!err) refresh(); return err }} onRemoved={onRemoved} /> : null}
  </div>
}

function NudgeDialog({ pending, onClose, send }: { pending: Pending; onClose: () => void; send: () => Promise<string | null> }) {
  const [error, setError] = useState('')
  const n = pending.people.length
  const names = pending.people.slice(0, 5).map(p => p.name).join(', ') + (n > 5 ? ` and ${n - 5} more` : '')
  return <Dialog title={`Nudge ${n} ${n === 1 ? 'person' : 'people'}?`} onClose={onClose}
    description={`${nudgeTitles[pending.kind]}: ${names}.`}
    footer={<SheetActions>
      <Button block pendingLabel="Sending…" successLabel="Sent" onClick={async () => { setError(''); const err = await send(); if (err) { setError(err); return false } return true }}>Send nudge</Button>
      <Button block variant="quiet" onClick={onClose}>Cancel</Button>
    </SheetActions>}>
    <p>They'll see a note in the app and get an email at their school address. Each person gets at most one nudge of this kind a day.</p>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
  </Dialog>
}

// MCD and PRISM review other committees' work, so they sit apart at the bottom.
const reviewTeams = new Set(['MCD', 'PRISM'])
const tierWord = (p: Position) => p.tier === 'leadership' ? p.roleName : p.tier === 'head' ? 'Head' : 'Core'
function openGroups(open: Position[]) {
  const rows = (list: Position[]) => {
    const byName = new Map<string, Position[]>()
    for (const p of list) {
      const key = p.committee ?? 'Leadership'
      byName.set(key, [...(byName.get(key) ?? []), p])
    }
    const order = { leadership: 0, head: 1, core: 2 }
    return [...byName].map(([name, positions]) => ({ name, positions: positions.sort((a, b) => order[a.tier] - order[b.tier]) }))
      .sort((a, b) => a.name === 'Leadership' ? -1 : b.name === 'Leadership' ? 1 : a.name.localeCompare(b.name))
  }
  return [
    { title: '', rows: rows(open.filter(p => !reviewTeams.has(p.committeeCode ?? ''))) },
    { title: 'MCD and PRISM', rows: rows(open.filter(p => reviewTeams.has(p.committeeCode ?? ''))) },
  ].filter(g => g.rows.length)
}
