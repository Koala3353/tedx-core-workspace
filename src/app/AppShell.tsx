import { lazyExport } from '../lib/appUpdate'
import '../styles/motion.css'
import '../styles/shell.css'
import { Toaster } from '../components/Toast'
import { NotificationBadge } from '../features/notifications/Notifications'
import { Bug, ChevronDown, ChevronLeft, CircleUser, Code2, Eye, LogOut, Moon, PenLine, Search, Settings, Sun } from 'lucide-react'
import { CONTACT_PATH, openDeveloperMessage, registerContactDeveloper } from '../features/developer-message/request'
import { recordRoute, startDiagnostics } from '../lib/diagnostics'
import { TedxLockup, developerContact, licenseLine } from '../components/TedxLockup'
import { CountdownChip } from '../components/Countdown'
import { Menu, type MenuEntry } from '../components/Menu'
import { barIcons, navIcon, tabIcon } from './navIcons'
import { applyNavigationPresentation, validSitePresentation, type SitePresentation } from '../features/admin/site/presentation'
import { Suspense, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigation, useRevalidator, useRouteLoaderData } from 'react-router'
import { useDeveloperBadge } from '../features/developer-portal/status'
import { AddMenu } from './AddMenu'
import { defaultViewOf, getGuestNavigation, getSectionViews, getTabItems, getVisibleNavigation, getVisibleTabs, setupNavigation, tabForPath, tabSetFor, type NavigationContext, type NavigationItem, type SectionView, type TabId } from './navigation'
import { pageTitleFor } from './pageTitle'
import { useShellServices, useTheme } from './shellServices'
import { appPath } from '../lib/basePath'
import { useDelayedFlag } from '../lib/useDelayedFlag'
import { openPalette } from '../features/palette/events'
import { useWelcomeSettled } from '../features/welcome/settled'

// Speed: overlays that are closed (or shown once) load in their own files just after the first
// paint, instead of making every visit download and parse them before anything shows.
const CommandPalette = lazyExport(() => import('../features/palette/Palette'), 'CommandPalette')
const Tutorial = lazyExport(() => import('../features/tutorial/Tutorial'), 'Tutorial')
const FirstRunWelcome = lazyExport(() => import('../features/welcome/FirstRun'), 'FirstRunWelcome')
const SetupWizard = lazyExport(() => import('../features/setup-wizard/SetupWizard'), 'SetupWizard')
const HeadSetupOnboarding = lazyExport(() => import('../features/onboarding/head-setup'), 'HeadSetupOnboarding')
const AskTedxHost = lazyExport(() => import('../features/tedx-assist/AskTedx'), 'AskTedxHost')
const AskTedxLauncher = lazyExport(() => import('../features/tedx-assist/AskTedx'), 'AskTedxLauncher')
import { countVisit, useInstalledReport } from '../features/install/InstallBanner'

type AppShellProps = {
  context?: NavigationContext
  identity?: { displayName: string; unitName?: string }
  content?: ReactNode
  preview?: boolean
  sitePresentation?: SitePresentation
  siteEditor?: ReactNode
  siteLogo?: ReactNode
  siteUnavailable?: boolean
  memberPreviewPath?: string
  headerAction?: ReactNode
}

// Sidebar memory: a section link reopens the tab you last used there (for this browser tab's session),
// e.g. Work goes back to Tasks > Committee tasks instead of the default tab. One-off params are dropped.
const transientParams = ['new', 'compose', 'add', 'title', 'due', 'committee', 'person', 'focus', 'page']
function rememberSection(pathname: string, search: string) {
  try {
    const params = new URLSearchParams(search)
    for (const k of transientParams) params.delete(k)
    const kept = params.toString()
    sessionStorage.setItem('nav-memory:' + pathname, kept ? '?' + kept : '')
  } catch { /* storage off: links keep their defaults */ }
}
function remembered(href: string): string {
  if (href.includes('?')) return href
  try { return href + (sessionStorage.getItem('nav-memory:' + href) ?? '') } catch { return href }
}

const shortcut = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent) ? '⌘K' : 'Ctrl K'

function SubLink({ item, count }: { item: NavigationItem; count?: number }) {
  const Icon = navIcon(item.id)
  return <NavLink className="nav-link nav-link--sub" to={remembered(item.href)} end={item.href === '/' || item.href === '/publicity'}
    aria-label={count ? `${item.label}, ${count} need you` : undefined}>
    <Icon className="icon" size={16} strokeWidth={1.5} aria-hidden="true" />
    <span className="nav-link__label">{item.label}</span>
    {count ? <span className="nav-link__count tnum" aria-hidden="true">{count > 99 ? '99+' : count}</span> : null}
  </NavLink>
}

/** A view of a page (`?view=`). It is current when the address shows that view, or opens on it by default. */
function ViewLink({ view, current }: { view: SectionView; current: boolean }) {
  const Icon = navIcon(view.icon)
  return <Link className={`nav-link nav-link--sub${current ? ' active' : ''}`} to={view.href} aria-current={current ? 'page' : undefined}>
    <Icon className="icon" size={16} strokeWidth={1.5} aria-hidden="true" />
    <span className="nav-link__label">{view.label}</span>
  </Link>
}

const sectionsKey = 'nav-sections'
/** Which sidebar sections the person opened or closed by hand; the section you are in is open unless you closed it. */
function useSections() {
  const [state, setState] = useState<Record<string, boolean>>(() => {
    try { const v = JSON.parse(sessionStorage.getItem(sectionsKey) ?? '{}') as unknown; return v && typeof v === 'object' ? v as Record<string, boolean> : {} } catch { return {} }
  })
  const set = (id: string, open: boolean) => setState(previous => {
    const next = { ...previous, [id]: open }
    try { sessionStorage.setItem(sectionsKey, JSON.stringify(next)) } catch { /* storage off: kept until reload */ }
    return next
  })
  return [state, set] as const
}

function TabLink({ id, label, href, active, compact = false }: { id: TabId; label: string; href: string; active: boolean; compact?: boolean }) {
  const Icon = tabIcon(id)
  return <Link className={`nav-link nav-link--tab${active ? ' active' : ''}`} to={remembered(href)} aria-current={active ? 'page' : undefined} data-tour={'tab-' + id}>
    <Icon className="icon" size={compact ? 22 : 18} strokeWidth={active ? 2 : 1.5} aria-hidden="true" />
    <span className="nav-link__label">{label}</span>
  </Link>
}

function PlainLink({ item, compact = false }: { item: NavigationItem; compact?: boolean }) {
  const Icon = navIcon(item.id)
  return <NavLink className="nav-link" to={remembered(item.href)} end={item.href === '/' || item.href === '/my-part'}>
    <Icon className="icon" size={compact ? 22 : 18} strokeWidth={1.5} aria-hidden="true" />
    <span className="nav-link__label">{item.label}</span>
  </NavLink>
}

type Spring = { x: number; v: number; t: number; k: number; c: number }
const spring = (): Spring => ({ x: 0, v: 0, t: 0, k: 520, c: 34 })
const POP = 'linear(0, 0.174, 0.541, 0.919, 1.187, 1.301, 1.282, 1.182, 1.062, 0.966, 0.914, 0.908, 0.932, 0.969, 1.002, 1.023, 1.029, 1.024, 1.014, 1.003, 0.995, 0.991, 0.992, 0.995, 0.998, 1.001, 1.002, 1.003, 1)'
const LINE_W = 30

/**
 * Option A, Spotlight: a 2px red line slides along the top edge to the active tab. Two springs,
 * one per edge: the edge facing the move is stiff and the trailing edge soft, so the line
 * stretches on the way and lands without a bounce. The new tab's icon pops in once.
 * Reduced motion: the line jumps, nothing pops.
 */
function useSpotlight(row: RefObject<HTMLDivElement | null>, line: RefObject<HTMLSpanElement | null>, active: number) {
  const state = useRef({ a: spring(), b: spring(), cur: -1, frame: 0, last: 0 })
  useLayoutEffect(() => {
    const host = row.current, pill = line.current
    if (!host || !pill) return
    const s = state.current
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const tabs = () => Array.from(host.querySelectorAll<HTMLElement>('[data-bar-tab]'))
    const render = () => {
      pill.style.transform = `translateX(${s.a.x.toFixed(2)}px)`
      pill.style.width = `${Math.max(0, s.b.x - s.a.x).toFixed(2)}px`
    }
    const step = (now: number) => {
      const dt = Math.min((now - s.last) / 1000, 1 / 30); s.last = now
      for (let i = 0; i < 4; i++) for (const e of [s.a, s.b]) { const acc = -e.k * (e.x - e.t) - e.c * e.v; e.v += acc * dt / 4; e.x += e.v * dt / 4 }
      render()
      const settled = [s.a, s.b].every(e => Math.abs(e.x - e.t) < .05 && Math.abs(e.v) < .05)
      if (settled) { s.a.x = s.a.t; s.b.x = s.b.t; s.a.v = s.b.v = 0; render(); s.frame = 0; return }
      s.frame = requestAnimationFrame(step)
    }
    const place = (snap: boolean) => {
      const target = tabs()[active]
      pill.dataset.on = target ? 'true' : 'false'
      if (!target) { s.cur = -1; return }
      const left = target.offsetLeft + (target.offsetWidth - LINE_W) / 2
      const dir = s.cur < 0 || active >= s.cur ? 1 : -1
      s.a.t = left; s.b.t = left + LINE_W
      if (dir > 0) { s.b.k = 620; s.b.c = 40; s.a.k = 190; s.a.c = 20 } else { s.a.k = 620; s.a.c = 40; s.b.k = 190; s.b.c = 20 }
      if (snap || reduce || s.cur < 0) {
        cancelAnimationFrame(s.frame); s.frame = 0
        s.a.x = s.a.t; s.b.x = s.b.t; s.a.v = s.b.v = 0; render()
      } else {
        if (s.cur !== active) {
          const icon = target.querySelector<HTMLElement>('.spot-bar__ico')
          try { icon?.animate([{ transform: 'scale(.72)' }, { transform: 'scale(1)' }], { duration: 770, easing: POP }) } catch { /* linear() unsupported: no pop. */ }
        }
        if (!s.frame) { s.last = performance.now(); s.frame = requestAnimationFrame(step) }
      }
      s.cur = active
    }
    place(false)
    // ResizeObserver also fires once on observe: only a real width change snaps the line.
    let width = host.offsetWidth
    const resize = new ResizeObserver(() => { if (host.offsetWidth !== width) { width = host.offsetWidth; place(true) } })
    resize.observe(host)
    return () => { resize.disconnect() }
  }, [row, line, active])
  useEffect(() => () => cancelAnimationFrame(state.current.frame), [])
}

function BarIcon({ id }: { id: TabId }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false">
    {barIcons[id].map(({ tag: Tag, part, attrs }, index) => <Tag key={index} className={part} {...attrs} />)}
  </svg>
}

/** The phone bottom bar. Names always show (13px, up to 14px at large text). */
/** The guest entry for this path: an exact match wins, else the longest prefix (/my-part/info is Event info, not My part). */
function guestActive(items: { href: string }[], path: string): number {
  const exact = items.findIndex(item => item.href === path)
  if (exact >= 0) return exact
  let best = -1
  items.forEach((item, index) => { if (item.href !== '/' && path.startsWith(item.href + '/') && (best < 0 || item.href.length > items[best].href.length)) best = index })
  return best
}

function SpotlightBar({ entries, active, guest }: { entries: { key: string; href: string; label: string; tab?: TabId; icon?: string; tour?: string }[]; active: number; guest: boolean }) {
  const row = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  useSpotlight(row, line, active)
  return <nav className={`spot-bar${guest ? ' spot-bar--guest' : ''}`} aria-label="Workspace tabs">
    <div className="spot-bar__row" ref={row}>
      <span className="spot-bar__line" ref={line} aria-hidden="true" />
      {entries.map((entry, index) => {
        const Icon = entry.tab ? null : navIcon(entry.icon ?? entry.key)
        return <Link key={entry.key} className="spot-bar__tab" to={entry.href} data-bar-tab aria-current={index === active ? 'page' : undefined} data-tour={entry.tour}>
          <span className="spot-bar__ico">{entry.tab ? <BarIcon id={entry.tab} /> : Icon ? <Icon size={23} strokeWidth={1.75} aria-hidden="true" /> : null}</span>
          <span className="spot-bar__lbl">{entry.label}</span>
        </Link>
      })}
    </div>
  </nav>
}

export function AppShell({ context: baseContext = setupNavigation, identity, content, preview = true, sitePresentation, siteUnavailable = false, siteEditor, siteLogo, memberPreviewPath, headerAction }: AppShellProps) {
  const location = useLocation()
  rememberSection(location.pathname, location.search)
  const navigation = useNavigation()
  const { state: revalidation } = useRevalidator()
  // Quick background checks stay invisible; the chip only shows for one that takes a while.
  const checking = useDelayedFlag(revalidation === 'loading', 800)
  const { gateway } = useShellServices()
  // Shared with the setup wizard's Look step; public/theme.js reads the same storage key.
  const { theme, setChoice: setThemeChoice } = useTheme()
  const [siteEditing, setSiteEditing] = useState(false)
  const [signOutError, setSignOutError] = useState(false)
  const mainRef = useRef<HTMLElement>(null)
  const siteSlot = useRef<HTMLDivElement>(null)
  const previousPath = useRef(location.pathname)
  const live = !preview && !memberPreviewPath
  const guest = baseContext.audience === 'guest'
  // The developer gets a Developer entry (sidebar under Desk, account menu, search) with a count of tickets
  // that need them. Everyone else: the server says developer:false and nothing changes.
  const workspace = useRouteLoaderData('workspace') as { termId?: string } | undefined
  const developerBadge = useDeveloperBadge(live && !guest ? gateway?.developerPortal : undefined, workspace?.termId)
  const context = developerBadge.developer ? { ...baseContext, developer: true } : baseContext
  const welcomeSettled = useWelcomeSettled()

  const destination = (href: string) => memberPreviewPath ? memberPreviewPath + (href === '/' ? '' : href) : href
  const path = memberPreviewPath && location.pathname.toLowerCase().startsWith(memberPreviewPath)
    ? location.pathname.slice(memberPreviewPath.length) || '/' : location.pathname
  const visible = getVisibleNavigation(context)
  const presentation = validSitePresentation(sitePresentation) ? sitePresentation : undefined
  const worded = presentation ? applyNavigationPresentation(visible, presentation) : visible
  const items = worded.map(item => memberPreviewPath ? { ...item, href: destination(item.href) } : item)
  const blocks = presentation?.blocks.filter(b => b.kind === 'text' || visible.some(item => item.href === b.href)) ?? []
  const showGuidance = ['/', '/shared', '/resources'].includes(path)
  const tabs = getVisibleTabs(context)
  const tabSet = tabSetFor(context)
  const activeTab = tabForPath(path, tabSet)
  const [sections, setSection] = useSections()
  const shownView = new URLSearchParams(location.search).get('view') ?? defaultViewOf(path, context)
  // Talent Management heads see that tab where others see Committee.
  const isShown = (view: SectionView) => { const [page, query] = view.href.split('?'); return page === path && new URLSearchParams(query).get('view') === (path === '/work' && shownView === 'talent' ? 'committee' : shownView) }
  const guestItems = guest ? getGuestNavigation(context).map(item => items.find(x => x.id === item.id) ?? item) : []
  const title = pageTitleFor(path, worded, tabSetFor(context))
  const admin = context.capabilities.includes('admin.configure')
  // Contacting the developer happens on Request a feature (/feature-requests) for every core member. Guests, the
  // development shell preview and "View as member" cannot open it, so "Contact the developer" opens an email there.
  const canContact = !guest && !preview && !memberPreviewPath
  const navigate = useNavigate()
  const here = location.pathname
  // Page trail for ticket diagnostics (path only, ids hidden). startDiagnostics is a no-op after main.tsx ran it.
  useEffect(() => { startDiagnostics(); recordRoute(location.pathname) }, [location.pathname])
  useEffect(() => canContact ? registerContactDeveloper({ path: () => here, go: (to, state) => void navigate(to, { state }) }) : undefined, [canContact, navigate, here])
  // The header keeps what everyone uses every day; a header action (View as member) lives in the account menu.
  const headerLink = isValidElement<{ to?: unknown; children?: unknown }>(headerAction) && typeof headerAction.props.to === 'string' && typeof headerAction.props.children === 'string'
    ? { to: headerAction.props.to, label: headerAction.props.children } : null

  useEffect(() => {
    if (previousPath.current !== location.pathname) {
      previousPath.current = location.pathname
      setSiteEditing(false)
      mainRef.current?.focus({ preventScroll: true })
    }
  }, [location.pathname])

  useEffect(() => { document.title = `${title.title} · TEDx workspace` }, [title.title])
  useEffect(() => { if (live) countVisit() }, [live])
  useInstalledReport()

  // "Edit site wording" lives in the avatar menu; its editor opens above the page content.
  useEffect(() => {
    if (!siteEditing) return
    siteSlot.current?.querySelector<HTMLButtonElement>('.site-wording-mode > button')?.click()
    siteSlot.current?.scrollIntoView({ block: 'start' })
  }, [siteEditing])

  async function signOut() {
    setSignOutError(false)
    try { await gateway?.signOut(); window.location.replace(appPath('/login')) }
    catch { setSignOutError(true) }
  }

  const accountMenu: MenuEntry[] = [
    { kind: 'label', label: <><strong>{identity?.displayName ?? 'Not signed in'}</strong>{identity?.unitName ? <span>{identity.unitName}</span> : null}</> },
    // Settings holds profile, theme, alerts, install, the tour and setup again; the menu keeps quick actions only.
    { kind: 'link', label: 'Settings', to: destination('/account'), icon: <Settings size={16} strokeWidth={1.75} /> },
    // An explicit toggle is remembered; until then the device preference applies.
    { kind: 'action', label: theme === 'dark' ? 'Light theme' : 'Dark theme', icon: theme === 'dark' ? <Sun size={16} strokeWidth={1.75} /> : <Moon size={16} strokeWidth={1.75} />, onSelect: () => setThemeChoice(theme === 'dark' ? 'light' : 'dark') },
    ...(headerLink ? [{ kind: 'link' as const, label: headerLink.label, to: headerLink.to, icon: <Eye size={16} strokeWidth={1.75} /> }] : []),
    ...(developerBadge.developer ? [{ kind: 'link' as const, label: developerBadge.attention ? `Developer portal (${developerBadge.attention} need you)` : 'Developer portal', to: '/developer', icon: <Code2 size={16} strokeWidth={1.75} /> }] : []),
    // One way to reach the developer: bugs, ideas and questions all go to Request a feature (an email for guests).
    ...(canContact ? [{ kind: 'link' as const, label: 'Report a bug or request a feature', to: `${CONTACT_PATH}?from=${encodeURIComponent(location.pathname)}`, icon: <Bug size={16} strokeWidth={1.75} /> }]
      : !memberPreviewPath ? [{ kind: 'action' as const, label: 'Email the developer', icon: <Bug size={16} strokeWidth={1.75} />, onSelect: () => openDeveloperMessage() }] : []),
    ...(admin && siteEditor && live ? [{ kind: 'action' as const, label: 'Edit site wording', icon: <PenLine size={16} strokeWidth={1.75} />, onSelect: () => setSiteEditing(true) }] : []),
    ...(live && gateway ? [{ kind: 'separator' as const }, { kind: 'action' as const, label: 'Sign out', quiet: true, icon: <LogOut size={16} strokeWidth={1.75} />, onSelect: () => void signOut() }] : []),
  ]

  const breadcrumb = <span className="current-location">
    {title.parent ? <><Link className="current-location__parent" to={destination(title.parent.href)}>{title.parent.label}</Link><span className="current-location__sep" aria-hidden="true">/</span></> : null}
    <span aria-current="page">{title.title}</span>
  </span>

  return (
    <div className={presentation?.accent === '#252624' ? 'site-theme--ink' : 'site-theme--default'}>
      <a className="skip-link" href="#main-content">Skip to main content</a>
      {preview ? <div className="preview-notice">Development shell preview <span>Destinations require sign-in</span></div> : null}
      {memberPreviewPath && <div className="preview-notice" role="status">Member view <span>Read-only preview</span></div>}
      <div className="workspace-shell">
        <aside className="sidebar" aria-label="Workspace sidebar">
          <div className="workspace-identity">
            {siteLogo}
            <TedxLockup to={destination('/')} />
            <p>Core workspace</p>
          </div>
          <nav aria-label="Workspace" className="desktop-navigation">
            {guest ? <ul className="navigation-group">{guestItems.map(item => <li key={item.id}><PlainLink item={item} /></li>)}</ul>
              : <ul className="navigation-group navigation-tabs">{tabs.map(tab => {
                const views = getSectionViews(context, tab.id), pages = getTabItems(context, tab.id, items)
                const more = views.length + pages.length > 0
                const open = more && (sections[tab.id] ?? activeTab === tab.id)
                return <li key={tab.id} className={more ? 'nav-section' : undefined}>
                  <TabLink id={tab.id} label={tab.label} href={destination(tab.href)} active={activeTab === tab.id} />
                  {more ? <button type="button" className="nav-section__toggle" aria-expanded={open} aria-controls={'nav-' + tab.id} aria-label={(open ? 'Hide ' : 'Show ') + tab.label + ' pages'}
                    onClick={() => setSection(tab.id, !open)}><ChevronDown size={16} strokeWidth={1.75} aria-hidden="true" /></button> : null}
                  {more ? <ul className="navigation-sub" id={'nav-' + tab.id} hidden={!open} aria-label={tab.label + ' pages'}>
                    {views.map(view => <li key={view.id}><ViewLink view={{ ...view, href: destination(view.href), label: presentation?.labels[view.id] ?? view.label }} current={isShown(view)} /></li>)}
                    {pages.map(item => <li key={item.id}><SubLink item={item} count={item.id === 'developer' ? developerBadge.attention : undefined} /></li>)}
                  </ul> : null}
                </li>
              })}</ul>}
          </nav>
          <div className="sidebar-footer">
            <div className="dev-contact">
              <p>If something isn't working or you have a question, tell {developerContact.name}, our {developerContact.role}.{canContact ? null : <> Email the address below.</>}</p>
              {canContact ? <button type="button" className="dev-contact__btn" onClick={() => openDeveloperMessage()}>Contact the developer</button> : null}
              {canContact ? null : <a className="dev-contact__mail" href={`mailto:${developerContact.email}`}>{developerContact.email.split('@')[0]}<wbr />@{developerContact.email.split('@').slice(1).join('@')}</a>}
            </div>
            <p className="license-line">{licenseLine}</p>
          </div>
        </aside>
        <div className="workspace-body">
          <header className="workspace-header">
            <div className="location-heading">
              {title.parent ? <Link className="mobile-back" to={destination(title.parent.href)}><ChevronLeft className="icon" size={20} strokeWidth={1.75} aria-hidden="true" /><span>{title.parent.label}</span></Link> : null}
              <span className={`mobile-identity${title.parent ? ' has-back' : ''}`}><TedxLockup to={destination('/')} /></span>
              {breadcrumb}
            </div>
            <div className="account-summary">
              {checking && live ? <span className="access-check" aria-hidden="true"><span className="access-check__line" />Checking access</span> : null}
              {/* The one spoken announcement for the session check; the visual chip above is hidden from screen readers. */}
              {live ? <span className="visually-hidden" role="status">{checking ? 'Checking current access. Your edits stay here while actions are paused.' : ''}</span> : null}
              {signOutError ? <span className="access-check access-check--error" role="alert">Sign-out failed. Please try again from Settings.</span> : null}
              <CountdownChip className="header-countdown" />
              {headerAction && !headerLink ? <span className="header-action">{headerAction}</span> : null}
              {!guest && !preview && !memberPreviewPath ? <AddMenu capabilities={context.capabilities} /> : null}
              {!memberPreviewPath ? <button className="header-search" type="button" onClick={() => openPalette()} aria-label={`Find anything (${shortcut})`} aria-keyshortcuts="Meta+K Control+K" data-tour="search">
                <Search className="icon" size={18} strokeWidth={1.75} aria-hidden="true" /><span className="header-search__label">Find</span><kbd className="header-search__kbd">{shortcut}</kbd>
              </button> : null}
              {!memberPreviewPath ? <span className="bell" data-tour="bell"><NotificationBadge /></span> : null}
              <Menu label="Account menu" tour="account-menu" className="account-menu" entries={accountMenu}
                trigger={<CircleUser className="icon" size={22} strokeWidth={1.5} aria-hidden="true" />} />
            </div>
          </header>
          <main className="workspace-main" id="main-content" tabIndex={-1} ref={mainRef} aria-busy={navigation.state !== 'idle'}>
            {/* The current page stays mounted while the next one loads, so filters, scroll and drafts survive. */}
            {navigation.state !== 'idle' ? <div className="route-progress" role="progressbar" aria-label="Opening page" /> : null}
            {siteEditor ? <div className="site-editor-slot" ref={siteSlot} hidden={!siteEditing}
              onClickCapture={event => { if (event.target instanceof Element && event.target.closest('[data-discard-edits]')) window.setTimeout(() => setSiteEditing(false)) }}>{siteEditor}</div> : null}
            <div key={location.pathname} className="view-enter">{content ?? <Outlet />}</div>
            {showGuidance && (blocks.length > 0 || siteUnavailable) ? <details className="site-guidance"><summary>Workspace guidance</summary>
              {siteUnavailable ? <p className="muted">Couldn't apply the site settings, so you're seeing the standard menus. Your work is all still here.</p> : null}
              {blocks.map(block => <section key={block.id} className={block.kind === 'card' ? 'panel site-guidance-card' : 'site-guidance-block'}>
                <h2>{block.kind === 'text' ? block.title : <Link to={block.href!}>{block.title}</Link>}</h2><p>{block.body}</p>
              </section>)}
            </details> : null}
          </main>
        </div>
      </div>
      <SpotlightBar guest={guest}
        entries={guest ? guestItems.map(item => ({ key: item.id, href: item.href, label: item.label, icon: item.id }))
          : tabs.map(tab => ({ key: tab.id, href: destination(tab.href), label: tab.label, tab: tab.id, tour: 'tab-' + tab.id }))}
        active={guest ? guestActive(guestItems, location.pathname) : tabs.findIndex(tab => tab.id === activeTab)} />
      {!memberPreviewPath ? <CommandPalette items={items.filter(item => item.href !== '/account' || !guest)} /> : null}
      {live && !guest ? <Suspense fallback={null}><FirstRunWelcome /></Suspense> : null}
      {live && !guest && welcomeSettled ? <Suspense fallback={null}><Tutorial /></Suspense> : null}
      {live ? <Suspense fallback={null}><SetupWizard /></Suspense> : preview && import.meta.env.DEV ? <Suspense fallback={null}><SetupWizard preview /></Suspense> : null}
      {live && !guest ? <Suspense fallback={null}><HeadSetupOnboarding /></Suspense> : null}
      {!guest ? <Suspense fallback={null}><AskTedxHost api={gateway?.tedxAssist} /></Suspense> : null}
      {!guest ? <Suspense fallback={null}><AskTedxLauncher /></Suspense> : null}
      <Toaster />
    </div>
  )
}

