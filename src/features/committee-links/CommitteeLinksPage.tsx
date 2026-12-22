import { useEffect, useMemo, useRef, useState } from 'react'
import { useSearchParams } from 'react-router'
import { Link2 } from 'lucide-react'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import type { TasksApi } from '../tasks/api'
import type { CommitteeLinksApi } from './api'
import { QuickLinks } from './QuickLinks'

type Choice = { id: string; name: string; mine: boolean; canManage: boolean }

/**
 * Team > Links: one committee's links at a time, the viewer's own first. PMs and heads of several
 * committees switch with the picker. `?unit=` keeps the choice and `?add=1` opens the add form.
 */
export function CommitteeLinksPage({ api, tasks, termId }: { api?: CommitteeLinksApi; tasks?: TasksApi; termId: string }) {
  const [params, setParams] = useSearchParams()
  const [state, setState] = useState<{ choices: Choice[] | null } | null>(null)
  const [attempt, setAttempt] = useState(0)
  // Read once: the parameter is dropped below so that a refresh does not open the form again.
  const [adding, setAdding] = useState(() => params.get('add') === '1' ? 1 : 0)
  const add = params.get('add')
  useEffect(() => {
    if (add !== '1') return
    setAdding(n => n + 1)
    setParams(p => { const next = new URLSearchParams(p); next.delete('add'); return next }, { replace: true, preventScrollReset: true })
  }, [add, setParams])

  const options = tasks?.options
  useEffect(() => {
    if (!api) return
    let live = true
    // The committees a PM or head can manage come from the task form's options; without them the
    // page still shows the viewer's own committees.
    void Promise.all([api.readMyLinks(termId, 1), options ? options(termId).catch(() => null) : null]).then(([mine, form]) => {
      if (!live) return
      const own = (mine?.units ?? []).map(u => ({ id: u.unitId, name: u.name, mine: true, canManage: u.canManage }))
      const managed = (form?.units ?? []).filter(u => u.canManage && !own.some(o => o.id === u.id)).map(u => ({ id: u.id, name: u.name, mine: false, canManage: true }))
      setState({ choices: [...own, ...managed.sort((a, b) => a.name.localeCompare(b.name))] })
    }, () => { if (live) setState({ choices: null }) })
    return () => { live = false }
  }, [api, options, termId, attempt])

  const choices = state?.choices
  const asked = params.get('unit')
  const current = useMemo(() => choices?.find(c => c.id === asked) ?? choices?.find(c => c.mine && c.canManage) ?? choices?.[0] ?? null, [choices, asked])
  const select = useRef<HTMLSelectElement>(null)

  if (!api) return <StageEmptyState framed compact art="offline" title="Links aren't available" description="The connection isn't available right now, so please try again later." />
  if (!state) return <Skeleton rows={3} label="Loading committee links" />
  if (!choices) return <InlineError title="Couldn't load the committee links" description="Check your connection, then try again." onRetry={() => { setState(null); setAttempt(n => n + 1) }} />
  if (!current) return <StageEmptyState framed compact icon={<Link2 strokeWidth={1.75} />} title="You aren't in a committee yet"
    description="Once a PM adds you to a committee, its Drive folders, trackers and group chats show up here." />
  const mine = choices.filter(c => c.mine), others = choices.filter(c => !c.mine)
  return <div className="links-page">
    <p className="links-page__lead">{current.canManage
      ? 'Keep the Drive folders, trackers and group chats your committee uses here, so everyone can find them in one place.'
      : 'These are the Drive folders, trackers and group chats your committee uses. If something is missing, ask your head to add it.'}</p>
    {choices.length > 1 ? <div className="form-field links-page__pick">
      <label htmlFor="links-unit">Committee</label>
      <select id="links-unit" ref={select} value={current.id} onChange={e => { const value = e.target.value; setAdding(0); setParams(p => { const next = new URLSearchParams(p); next.set('unit', value); return next }, { replace: true, preventScrollReset: true }) }}>
        {mine.length ? <optgroup label="Yours">{mine.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup> : null}
        {others.length ? <optgroup label="Other committees">{others.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup> : null}
      </select>
    </div> : null}
    <QuickLinks key={current.id} api={api} termId={termId} unitId={current.id} unitName={current.name} openForm={adding} primaryAdd />
  </div>
}
