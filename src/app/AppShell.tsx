import { lazyExport } from '../lib/appUpdate'
import '../styles/motion.css'
import '../styles/shell.css'
import { Toaster } from '../components/Toast'
import { NotificationBadge } from '../features/notifications/Notifications'
import { Bug, ChevronLeft, CircleUser, Code2, Eye, LogOut, Moon, PenLine, Search, Settings, Sun } from 'lucide-react'
import { CONTACT_PATH, openDeveloperMessage, registerContactDeveloper } from '../features/developer-message/request'
import { recordRoute, startDiagnostics } from '../lib/diagnostics'
import { TedxLockup, developerContact, licenseLine } from '../components/TedxLockup'
import { CountdownChip } from '../components/Countdown'
import { Menu, type MenuEntry } from '../components/Menu'
import { barIcons, navIcon } from './navIcons'
import { applyNavigationPresentation, validSitePresentation, type SitePresentation } from '../features/admin/site/presentation'
import { Fragment, Suspense, isValidElement, useEffect, useLayoutEffect, useRef, useState, type ReactNode, type RefObject } from 'react'
import { PageLoader } from './PageLoader'
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigation, useRevalidator, useRouteLoaderData } from 'react-router'
import { useDeveloperBadge } from '../features/developer-portal/status'
import { AddMenu } from './AddMenu'
import { activeEntry, getGuestNavigation, getMenu, getPhoneBar, getVisibleNavigation, setupNavigation, type MenuEntry as Place, type MenuGroup, type NavigationContext, type NavigationItem } from './navigation'
import { Avatar, Sheet } from '../components/stage'
import { useApproveCount, useShellUnits } from './menuData'
import { pageTitleFor } from './pageTitle'
import { useShellServices, useTheme } from './shellServices'
import { appPath } from '../lib/basePath'
import { useDelayedFlag } from '../lib/useDelayedFlag'
import { usePageScroll } from './usePageScroll'
import { openPalette } from '../features/palette/events'
import { useWelcomeSettled } from '../features/welcome/settled'

// Speed: overlays that are closed (or shown once) load in their own files just after the first
// paint, instead of making every visit download and parse them before anything shows.
const CommandPalette = lazyExport(() => import('../features/palette/Palette'), 'CommandPalette')
const Tutorial = lazyExport(() => import('../features/tutorial/Tutorial'), 'Tutorial')
const FirstRunWelcome = lazyExport(() => import('../features/welcome/FirstRun'), 'FirstRunWelcome')
const SetupWizard = lazyExport(() => import('../features/setup-wizard/SetupWizard'), 'SetupWizard')
const AskTedxHost = lazyExport(() => import('../features/tedx-assist/AskTedx'), 'AskTedxHost')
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
// e.g. Calendar goes back to the Gantt chart instead of the month. One-off params are dropped.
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

/** One menu row: icon, name and, when something is waiting, how many. */
function PlaceLink({ place, current, count, onClick, tour }: { place: Place; current: boolean; count?: number; onClick?: () => void; tour?: string }) {
  const Icon = navIcon(place.icon)
  return <Link className={`nav-link${current ? ' active' : ''}`} to={remembered(place.href)} aria-current={current ? 'page' : undefined} onClick={onClick} data-tour={tour}
    aria-label={count ? `${place.label}, ${count} waiting for you` : undefined}>
    <Icon className="icon" size={17} strokeWidth={1.75} aria-hidden="true" />
    <span className="nav-link__label">{place.label}</span>
    {count ? <span className="nav-link__count tnum" aria-hidden="true">{count > 99 ? '99+' : count}</span> : null}
  </Link>
}

/** The menu's groups, in the sidebar and in the phone's "All pages" sheet. */
function MenuGroups({ groups, active, counts, onPick, tour = false }: { groups: MenuGroup[]; active: string | null; counts: Record<string, number>; onPick?: () => void; tour?: boolean }) {
  return <>{groups.map(group => <section key={group.id} className="nav-group" aria-label={group.label}>
    <h2 className="nav-group__title" aria-hidden="true">{group.label}</h2>
    <ul className="navigation-group">{group.entries.map(place => <li key={place.id}>
      <PlaceLink place={place} current={place.id === active} count={counts[place.id]} onClick={onPick} tour={tour ? 'nav-' + place.id : undefined} />
    </li>)}</ul>
  </section>)}</>
}

function PlainLink({ item, compact = false }: { item: NavigationItem; compact?: boolean }) {
  const Icon = navIcon(item.id)
  return <NavLink className="nav-link" to={remembered(item.href)} end={item.href === '/' || item.href === '/my-part'}>
    <Icon className="icon" size={compact ? 22 : 18} strokeWidth={1.5} aria-hidden="true" />
    <span className="nav-link__label">{item.label}</span>
  </NavLink>
}

/** "Workspace" is the title of an address with no name of its own. */
const openingWords = (title: string) => title === 'Workspace' ? 'Opening the page' : `Opening ${title}`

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

function BarIcon({ id }: { id: string }) {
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

type BarEntry = { key: string; href?: string; label: string; icon?: string; tour?: string; count?: number; onPress?: () => void; expanded?: boolean }
function SpotlightBar({ entries, active, guest, add }: { entries: BarEntry[]; active: number; guest: boolean; add?: ReactNode }) {
  const row = useRef<HTMLDivElement>(null)
  const line = useRef<HTMLSpanElement>(null)
  useSpotlight(row, line, active)
  return <nav className={`spot-bar${guest ? ' spot-bar--guest' : ''}`} aria-label="Main pages">
    <div className="spot-bar__row" ref={row}>
      <span className="spot-bar__line" ref={line} aria-hidden="true" />
      {entries.map((entry, index) => {
        const Icon = barIcons[entry.key] ? null : navIcon(entry.icon ?? entry.key)
        const inside = <>
          <span className="spot-bar__ico">{Icon ? <Icon size={23} strokeWidth={1.75} aria-hidden="true" /> : <BarIcon id={entry.key} />}
            {entry.count ? <span className="spot-bar__n tnum" aria-hidden="true">{entry.count > 9 ? '9+' : entry.count}</span> : null}</span>
          <span className="spot-bar__lbl">{entry.label}</span>
        </>
        const name = entry.count ? `${entry.label}, ${entry.count} waiting for you` : undefined
        const tab = entry.href !== undefined
          ? <Link className="spot-bar__tab" to={entry.href} data-bar-tab aria-current={index === active ? 'page' : undefined} aria-label={name} data-tour={entry.tour}>{inside}</Link>
          : <button type="button" className="spot-bar__tab" data-bar-tab data-current={index === active || undefined} aria-haspopup="dialog" aria-expanded={entry.expanded} aria-label={name} onClick={entry.onPress} data-tour={entry.tour}>{inside}</button>
        // "Add" sits in the middle of the row, where either thumb reaches it.
        return <Fragment key={entry.key}>{add && index === Math.floor(entries.length / 2) ? <div className="spot-bar__add">{add}</div> : null}{tab}</Fragment>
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
  // The developer gets a Developer entry (sidebar, account menu, search) with a count of tickets
  // that need them. Everyone else: the server says developer:false and nothing changes.
  const workspace = useRouteLoaderData('workspace') as { termId?: string; memberId?: string } | undefined
  const developerBadge = useDeveloperBadge(live && !guest ? gateway?.developerPortal : undefined, workspace?.termId)
  const context = developerBadge.developer ? { ...baseContext, developer: true } : baseContext
  const welcomeSettled = useWelcomeSettled()

  const destination = (href: string) => memberPreviewPath ? memberPreviewPath + (href === '/' ? '' : href) : href
  const withoutPreview = (pathname: string) => memberPreviewPath && pathname.toLowerCase().startsWith(memberPreviewPath)
    ? pathname.slice(memberPreviewPath.length) || '/' : pathname
  const path = withoutPreview(location.pathname)
  // The page someone just asked for. The menu and the bottom bar move to it at once, before it has opened.
  const goingTo = navigation.state !== 'idle' && navigation.location.pathname !== location.pathname ? navigation.location : null
  const headed = goingTo ?? location
  const visible = getVisibleNavigation(context)
  const presentation = validSitePresentation(sitePresentation) ? sitePresentation : undefined
  const worded = presentation ? applyNavigationPresentation(visible, presentation) : visible
  const items = worded.map(item => memberPreviewPath ? { ...item, href: destination(item.href) } : item)
  const blocks = presentation?.blocks.filter(b => b.kind === 'text' || visible.some(item => item.href === b.href)) ?? []
  const showGuidance = ['/', '/shared', '/resources'].includes(path)
  const units = useShellUnits(live && !guest ? gateway?.tasks?.myUnits : undefined, workspace?.termId, workspace?.memberId)
  const menu = getMenu(context, units).map(group => ({ ...group, entries: group.entries.map(entry => ({ ...entry, href: destination(entry.href), label: presentation?.labels[entry.id] ?? entry.label })) }))
  const bar = getPhoneBar(context, menu)
  const active = activeEntry(withoutPreview(headed.pathname), headed.search, menu)
  const approving = useApproveCount(live && menu.some(group => group.entries.some(entry => entry.id === 'approve')) ? gateway : undefined, workspace?.termId, path)
  const counts: Record<string, number> = { approve: approving, developer: developerBadge.attention }
  const [allPages, setAllPages] = useState(false)
  const guestItems = guest ? getGuestNavigation(context).map(item => items.find(x => x.id === item.id) ?? item) : []
  const pageTitle = pageTitleFor(path, worded)
  // A committee opened from the Committees tab goes back to that tab, not to People.
  const title = /^\/team\/committees\/[^/]+$/.test(path) && menu.some(group => group.entries.some(entry => entry.id === 'committees'))
    ? { ...pageTitle, parent: { label: 'All committees', href: '/committees' } } : pageTitle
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
      setAllPages(false)
      mainRef.current?.focus({ preventScroll: true })
    }
  }, [location.pathname])

  useEffect(() => { document.title = `${title.title} · TEDx workspace` }, [title.title])
  useEffect(() => { if (live) countVisit() }, [live])
  useInstalledReport()
  usePageScroll()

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
    // One way to reach the developer: bugs, ideas and questions all go to Report a problem or idea (an email for guests).
    ...(canContact ? [{ kind: 'link' as const, label: 'Report a problem or idea', to: `${CONTACT_PATH}?from=${encodeURIComponent(location.pathname)}`, icon: <Bug size={16} strokeWidth={1.75} /> }]
      : !memberPreviewPath ? [{ kind: 'action' as const, label: 'Email the developer', icon: <Bug size={16} strokeWidth={1.75} />, onSelect: () => openDeveloperMessage() }] : []),
    ...(admin && siteEditor && live ? [{ kind: 'action' as const, label: 'Edit site wording', icon: <PenLine size={16} strokeWidth={1.75} />, onSelect: () => setSiteEditing(true) }] : []),
    ...(live && gateway ? [{ kind: 'separator' as const }, { kind: 'action' as const, label: 'Sign out', quiet: true, icon: <LogOut size={16} strokeWidth={1.75} />, onSelect: () => void signOut() }] : []),
  ]

  const roleLine = [units?.length === 1 ? units[0].name : null, admin ? 'Admin' : context.capabilities.includes('committee.manage') ? 'Head' : guest ? 'Guest' : 'Core team'].filter(Boolean).join(', ')

  const breadcrumb = title.parent === undefined ? null : <span className="current-location">
    <Link className="current-location__parent" to={destination(title.parent.href)}>{title.parent.label}</Link><span className="current-location__sep" aria-hidden="true">/</span>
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
          </div>
          <nav aria-label="Workspace" className="desktop-navigation">
            {guest ? <ul className="navigation-group">{guestItems.map(item => <li key={item.id}><PlainLink item={item} /></li>)}</ul>
              : <MenuGroups groups={menu} active={active} counts={counts} tour />}
          </nav>
          <div className="sidebar-footer">
            {canContact ? null : <div className="dev-contact">
              <p>If something isn't working or you have a question, email {developerContact.name}, our {developerContact.role}.</p>
              <a className="dev-contact__mail" href={`mailto:${developerContact.email}`}>{developerContact.email.split('@')[0]}<wbr />@{developerContact.email.split('@').slice(1).join('@')}</a>
            </div>}
            {identity ? <Link className="sidebar-user" to={destination('/account')} aria-label={`${identity.displayName}, open Settings`}>
              <Avatar name={identity.displayName} size="sm" />
              <span className="sidebar-user__txt"><b>{identity.displayName}</b><span>{roleLine}</span></span>
            </Link> : null}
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
            {!memberPreviewPath ? <button className="header-search" type="button" onClick={() => openPalette()} aria-label={guest ? `Find a page (${shortcut})` : `Find anything, or ask TEDx a question (${shortcut})`} aria-keyshortcuts="Meta+K Control+K" data-tour="search">
              <Search className="icon" size={18} strokeWidth={1.75} aria-hidden="true" /><span className="header-search__label">{guest ? 'Find a page' : 'Find anything, or ask TEDx a question'}</span><kbd className="header-search__kbd">{shortcut}</kbd>
            </button> : null}
            <div className="account-summary">
              {checking && live ? <span className="access-check" aria-hidden="true"><span className="dot-ring" />Checking access</span> : null}
              {/* The one spoken announcement for the session check; the visual chip above is hidden from screen readers. */}
              {live ? <span className="visually-hidden" role="status">{checking ? 'We\'re checking your access. You can\'t save for a moment, but your edits stay here.' : ''}</span> : null}
              {signOutError ? <span className="access-check access-check--error" role="alert">Sign-out failed. Please try again from Settings.</span> : null}
              <CountdownChip className="header-countdown" />
              {headerAction && !headerLink ? <span className="header-action">{headerAction}</span> : null}
              {!guest && !preview && !memberPreviewPath ? <AddMenu capabilities={context.capabilities} /> : null}
              {!memberPreviewPath ? <span className="bell" data-tour="bell"><NotificationBadge /></span> : null}
              <Menu label="Account menu" tour="account-menu" className="account-menu" entries={accountMenu}
                trigger={<CircleUser className="icon" size={22} strokeWidth={1.5} aria-hidden="true" />} />
            </div>
          </header>
          <main className="workspace-main" id="main-content" tabIndex={-1} ref={mainRef} aria-busy={navigation.state !== 'idle'}>
            {/* The current page stays mounted while the next one loads, so filters, scroll and drafts survive. */}
            {navigation.state !== 'idle' && !goingTo ? <div className="route-progress" aria-hidden="true" /> : null}
            {/* Only for another page: a filter or a tab on this one keeps just the thin line. */}
            <PageLoader active={goingTo !== null} name={goingTo === null ? '' : openingWords(pageTitleFor(withoutPreview(goingTo.pathname), worded).title)} icon={goingTo === null || !active ? undefined : navIcon(active)} />
            {siteEditor ? <div className="site-editor-slot" ref={siteSlot} hidden={!siteEditing}
              onClickCapture={event => { if (event.target instanceof Element && event.target.closest('[data-discard-edits]')) window.setTimeout(() => setSiteEditing(false)) }}>{siteEditor}</div> : null}
            <div key={location.pathname} className="view-enter">{content ?? <Outlet />}</div>
            {showGuidance && (blocks.length > 0 || siteUnavailable) ? <details className="site-guidance"><summary>Workspace guidance</summary>
              {siteUnavailable ? <p className="muted">We couldn't apply the site settings. You're seeing the standard menus for now, but your work is all still here.</p> : null}
              {blocks.map(block => <section key={block.id} className={block.kind === 'card' ? 'panel site-guidance-card' : 'site-guidance-block'}>
                <h2>{block.kind === 'text' ? block.title : <Link to={block.href!}>{block.title}</Link>}</h2><p>{block.body}</p>
              </section>)}
            </details> : null}
          </main>
        </div>
      </div>
      <SpotlightBar guest={guest} add={!guest && !preview && !memberPreviewPath ? <AddMenu capabilities={context.capabilities} /> : null}
        entries={guest ? guestItems.map(item => ({ key: item.id, href: item.href, label: item.label, icon: item.id }))
          : [...bar.map(place => ({ key: place.id, href: place.href, label: place.bar ?? place.label, count: counts[place.id], tour: 'nav-' + place.id })),
            { key: 'more', label: 'More', tour: 'nav-more', count: bar.some(place => place.id === 'approve') ? undefined : counts.approve, expanded: allPages, onPress: () => setAllPages(true) }]}
        active={guest ? guestActive(guestItems, headed.pathname) : active === null ? -1 : bar.some(place => place.id === active) ? bar.findIndex(place => place.id === active) : bar.length} />
      {!guest ? <Sheet open={allPages} onClose={() => setAllPages(false)} title="All pages" className="all-pages">
        <nav aria-label="All pages"><MenuGroups groups={menu} active={active} counts={counts} onPick={() => setAllPages(false)} /></nav>
      </Sheet> : null}
      {/* In its own boundary: without one, the whole first page waited for the search box's code. */}
      {!memberPreviewPath ? <Suspense fallback={null}><CommandPalette items={items.filter(item => item.href !== '/account' || !guest)} /></Suspense> : null}
      {live && !guest ? <Suspense fallback={null}><FirstRunWelcome /></Suspense> : null}
      {live && !guest && welcomeSettled ? <Suspense fallback={null}><Tutorial /></Suspense> : null}
      {live ? <Suspense fallback={null}><SetupWizard /></Suspense> : preview && import.meta.env.DEV ? <Suspense fallback={null}><SetupWizard preview /></Suspense> : null}
      {!guest ? <Suspense fallback={null}><AskTedxHost api={gateway?.tedxAssist} /></Suspense> : null}
      <Toaster />
    </div>
  )
}

