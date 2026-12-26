import { createContext, useContext, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { createSearchParams, useSearchParams, type SetURLSearchParams } from 'react-router'
import { SegmentedTabs, Skeleton } from '../../components/stage'
import './views.css'

/**
 * One page, several views (round 10 declutter). The page's view lives in `?view=`. A page shown
 * inside a view keeps its own tabs, but they move to `?tab=` so the two levels never clash.
 */
const ViewScope = createContext(false)
const ActionSlot = createContext<HTMLElement | null>(null)

/** A page's main buttons. Inside a view they sit on the same line as the tabs; elsewhere they render in place. */
export function ViewActions({ children }: { children: ReactNode }) {
  const scoped = useContext(ViewScope)
  const slot = useContext(ActionSlot)
  return scoped ? slot ? createPortal(children, slot) : null : <>{children}</>
}

/** True inside a ViewPage panel. */
export function useInView(): boolean { return useContext(ViewScope) }

/**
 * Drop-in for react-router's useSearchParams in pages that can be shown inside a ViewPage.
 * Outside a view it is the same hook. Inside, the page reads and writes its own `view` as `tab`,
 * and the host's `view` is kept on every write.
 */
export function useScopedSearchParams(): [URLSearchParams, SetURLSearchParams] {
  const [params, setParams] = useSearchParams()
  const scoped = useContext(ViewScope)
  const inner = useMemo(() => {
    if (!scoped) return params
    const next = new URLSearchParams(params)
    next.delete('view'); next.delete('tab')
    const tab = params.get('tab')
    if (tab !== null) next.set('view', tab)
    return next
  }, [params, scoped])
  const set = useMemo<SetURLSearchParams>(() => {
    if (!scoped) return setParams
    return (value, options) => {
      const resolved = typeof value === 'function' ? value(new URLSearchParams(inner)) : value
      const next = createSearchParams(resolved)
      const out = new URLSearchParams()
      const host = params.get('view')
      if (host !== null) out.set('view', host)
      const tab = next.get('view')
      if (tab !== null) out.set('tab', tab)
      for (const [k, v] of next) if (k !== 'view' && k !== 'tab') out.append(k, v)
      setParams(out, options)
    }
  }, [scoped, setParams, params, inner])
  return [inner, set]
}

export type ViewDef = {
  value: string
  label: string
  render: () => ReactNode
  /** data-tour anchor for the first-run tour. */
  tour?: string
  /** Reachable by link (?view=) but kept out of the tab strip unless it is the open view. */
  tucked?: boolean
}

/** The page's view switcher: kit segmented tabs, synced to ?view=, selected tab kept in sight. */
export function ViewSwitcher({ views, value, onChange, label, idPrefix }: { views: ViewDef[]; value: string; onChange: (v: string) => void; label: string; idPrefix: string }) {
  const wrap = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const tab = wrap.current?.querySelector<HTMLElement>('[aria-selected="true"]')
    const track = tab?.parentElement
    if (!tab || !track || track.scrollWidth <= track.clientWidth) return
    const left = tab.offsetLeft - (track.clientWidth - tab.offsetWidth) / 2
    track.scrollTo({ left: Math.max(0, left), behavior: 'auto' })
  }, [value])
  return <div className="view-switcher" ref={wrap}>
    <SegmentedTabs label={label} idPrefix={idPrefix} value={value} onChange={onChange}
      options={views.map(v => ({ value: v.value, label: v.tour ? <span data-tour={v.tour}>{v.label}</span> : v.label }))} />
  </div>
}

/**
 * A page with views. `views` is already filtered for the viewer. Unknown or missing ?view= falls
 * back to `defaultView` (or the first view). `keep` lists params that survive a view change
 * (filters shared by every view); everything else, including the inner `tab`, is cleared.
 */
export function ViewPage({ title, description, actions, views, defaultView, label, idPrefix, keep = [], className, loading = false }: {
  title: string; description?: ReactNode; actions?: ReactNode; views: ViewDef[]; defaultView?: string; label: string; idPrefix: string; keep?: readonly string[]; className?: string
  /** Which views apply is still loading (they depend on the viewer's committee): don't fall back yet. */
  loading?: boolean
}) {
  const [params, setParams] = useSearchParams()
  const [slot, setSlot] = useState<HTMLDivElement | null>(null)
  const fallback = views.some(v => v.value === defaultView) ? defaultView! : views[0]?.value
  const raw = params.get('view')
  const asked = views.find(v => v.value === raw)
  const current = asked ?? (loading && raw ? undefined : views.find(v => v.value === fallback))
  const strip = views.filter(v => !v.tucked || v === current)
  function change(value: string) {
    const next = new URLSearchParams()
    if (value !== fallback) next.set('view', value)
    for (const key of keep) for (const v of params.getAll(key)) next.append(key, v)
    setParams(next, { replace: false, preventScrollReset: true })
  }
  return <div className={'view-page' + (className ? ' ' + className : '')}>
    <header className="view-page__head">
      <div className="view-page__title"><h1>{title}</h1>{description ? <p>{description}</p> : null}</div>
      {actions ? <div className="view-page__actions">{actions}</div> : null}
    </header>
    <div className="view-bar">
      {strip.length > 1 && current ? <ViewSwitcher views={strip} value={current.value} onChange={change} label={label} idPrefix={idPrefix} /> : null}
      <div className="view-bar__actions" ref={setSlot} />
    </div>
    {current ? <div className="view-panel" role={strip.length > 1 ? 'tabpanel' : undefined} id={strip.length > 1 ? `${idPrefix}-panel-${current.value}` : undefined}
      aria-labelledby={strip.length > 1 ? `${idPrefix}-tab-${current.value}` : undefined} key={current.value}>
      <ViewScope.Provider value={true}><ActionSlot.Provider value={slot}>{current.render()}</ActionSlot.Provider></ViewScope.Provider>
    </div> : loading ? <Skeleton rows={3} label="Loading" /> : null}
  </div>
}
