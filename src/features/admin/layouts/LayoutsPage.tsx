import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { PageHeading } from '../../../components/Page'
import { Card, InlineError, SelectField, Skeleton, StageEmptyState, confirmSheet } from '../../../components/stage'
import { isGuest, type WorkspaceContext } from '../../auth/gateway'
import { forgetRecordDrafts } from '../../auth/draftScope'
import { LayoutEditor } from './LayoutEditor'
import type { LayoutAdminApi, LayoutConfiguration, LayoutTarget } from './api'
import { HowThisWorks } from '../../shared/HowThisWorks'
import { useAutoRefresh } from '../../shared/useAutoRefresh'
import { TodayPhonePreview } from '../../overview/TodayPhonePreview'
import { defaultLayout } from '../../overview/layout'
import '../../overview/layouts-ui.css'
import './layouts.css'

export function LayoutsPage({ api }: { api: LayoutAdminApi }) {
  const c = useRouteLoaderData('workspace') as WorkspaceContext
  if (isGuest(c)) return <StageEmptyState compact title="Guests can't set layouts" action={<Link className="button button--secondary" to="/shared">Open shared work</Link>} />
  return <LayoutsHub key={c.termId + c.termMembershipId} api={api} term={c.termId} />
}

const keyOf = (t: LayoutTarget) => t.kind + ':' + t.id

/** Targets grouped the way people think of them: the whole workspace, then each committee with its roles, then other roles. */
function groupTargets(targets: LayoutTarget[]) {
  const units = targets.filter(t => t.kind === 'unit').sort((a, b) => a.label.localeCompare(b.label))
  const roles = targets.filter(t => t.kind === 'role')
  const owner = (role: LayoutTarget) => units.filter(u => role.label.toLowerCase().startsWith(u.label.toLowerCase())).sort((a, b) => b.label.length - a.label.length)[0]
  const groups: { label: string; items: { target: LayoutTarget; text: string }[] }[] = []
  const whole = targets.filter(t => t.kind === 'term')
  if (whole.length) groups.push({ label: 'Whole workspace', items: whole.map(t => ({ target: t, text: 'Everyone (whole workspace)' })) })
  for (const u of units) groups.push({ label: u.label, items: [{ target: u, text: 'Everyone in ' + u.label }, ...roles.filter(r => owner(r)?.id === u.id).sort((a, b) => a.label.localeCompare(b.label)).map(r => ({ target: r, text: r.label }))] })
  const loose = roles.filter(r => !owner(r)).sort((a, b) => a.label.localeCompare(b.label))
  if (loose.length) groups.push({ label: 'Roles', items: loose.map(t => ({ target: t, text: t.label })) })
  return groups
}

function LayoutsHub({ api, term }: { api: LayoutAdminApi; term: string }) {
  const [targets, setTargets] = useState<LayoutTarget[] | null>(null)
  const [selected, setSelected] = useState('')
  const [data, setData] = useState<{ key: string; value: LayoutConfiguration } | null>(null)
  const [error, setError] = useState(false)
  const [epoch, setEpoch] = useState(0)
  const [locked, setLocked] = useState(false)
  const generation = useRef(0)
  const target = targets?.find(t => keyOf(t) === selected)

  // A background refresh keeps the current layout on screen; only a new choice shows the loading state.
  useEffect(() => {
    let live = true
    generation.current++
    setError(false)
    void api.targets(term).then(async list => {
      if (!live) return
      setTargets(list)
      const current = list.find(t => keyOf(t) === selected)
      if (current) { const value = await api.read(term, current); if (live) setData({ key: selected, value }) }
      else if (selected) { forgetRecordDrafts('layout-' + term); setLocked(false); setSelected('') }
    }).catch(e => { if (live) { if ((e as { denied?: boolean })?.denied) { forgetRecordDrafts('layout-' + term); setLocked(false) } setError(true) } })
    return () => { live = false; generation.current++ }
  }, [api, term, selected, epoch])
  useAutoRefresh(() => setEpoch(n => n + 1), { paused: locked })
  const value = data?.key === selected ? data.value : null
  const onLock = useCallback((next: boolean) => setLocked(next), [])

  async function more(): Promise<boolean> {
    if (!target || !value?.nextBefore) return false
    const requested = generation.current
    try {
      const next = await api.read(term, target, value.nextBefore)
      if (requested === generation.current) setData({ key: selected, value: { ...value, history: [...value.history, ...next.history], nextBefore: next.nextBefore } })
      return true
    } catch { return false }
  }

  async function choose(next: string) {
    if (next === selected) return
    if (locked && !await confirmSheet({ title: 'Discard your changes?', body: `Your unsaved changes for ${target?.label ?? 'this group'} are lost if you switch.`, confirmLabel: 'Discard and switch', cancelLabel: 'Keep editing', tone: 'danger' })) return
    setLocked(false)
    setSelected(next)
  }

  const groups = useMemo(() => groupTargets(targets ?? []), [targets])
  const picker = targets ? <Card className="lx-card lx-pick">
    <SelectField id="layout-target" label="Who is this for?" hint="Pick a committee, a role or everyone." value={selected} onChange={e => void choose(e.target.value)}>
      <option value="" disabled>Choose a group</option>
      {groups.map(g => <optgroup key={g.label} label={g.label}>{g.items.map(i => <option key={keyOf(i.target)} value={keyOf(i.target)}>{i.text}</option>)}</optgroup>)}
    </SelectField>
  </Card> : null

  return <div className="lx">
    <PageHeading title="Today layouts" description="Set what people see under their tasks on Today. This sets the default for a committee, a role or everyone. Members can still change their own Today." />
    <HowThisWorks><p>People get their committee’s layout first, then their role’s, then the whole workspace’s. If two layouts at the same level apply to someone, they get the next broader one. Tasks and anything waiting for someone’s OK always stay at the top. Members can still rearrange their own Today, and layouts never change what anyone can access.</p></HowThisWorks>
    {error && !targets ? <InlineError title="Layout settings did not load" description="Check your connection and try again." onRetry={() => setEpoch(n => n + 1)} />
      : targets === null ? <Skeleton rows={4} label="Loading layouts" />
        : !targets.length ? <StageEmptyState compact title="No groups to set up yet" description="Layouts are set per committee or role. Once committees and roles exist for this term, they show up here." action={<Link className="button button--secondary" to="/admin?view=committees">Open committees</Link>} />
          : <>
            {error ? <InlineError title="This layout did not refresh" description="What you see may be out of date. Your changes are kept." onRetry={() => setEpoch(n => n + 1)} /> : null}
            {target && value ? <LayoutEditor key={selected + ':' + (value.drafts[0]?.version ?? 0) + ':' + value.version} api={api} term={term} target={target} data={value} picker={picker}
              refreshed={() => setEpoch(n => n + 1)} onLock={onLock} onMore={value.nextBefore ? more : undefined} />
              : <div className="lx-panes">
                <div className="lx-main">{picker}{target ? <Skeleton rows={3} label="Loading this layout" /> : <p className="lx-muted lx-hint">Pick a group to see and change its default. The preview shows the built-in default until then.</p>}</div>
                <aside className="lx-side" aria-label="Live preview"><p className="lx-side__label">Built-in default</p><TodayPhonePreview layout={defaultLayout('member')} /></aside>
              </div>}
          </>}
  </div>
}
