import { lazyExport } from '../../lib/appUpdate'
import '../shared/shared.css'
import { appPath } from '../../lib/basePath'
import { Button, OfflinePage, toast } from '../../components/stage'
import { createPortal } from 'react-dom'
import {SiteLogo} from '../admin/site/SiteLogo'
import {usePublishedSite} from '../admin/site/usePublishedSite'
import {CurrentRecordScope} from './RecordScope'
import {EditSafety} from '../../components/EditSafety'
import {NotificationCenter} from '../notifications/Notifications'
import type {NotificationsApi} from '../notifications/api'
import {FinDecisionMemory} from '../finance/DecisionMemory'
import {FinanceMemory} from '../finance/Memory'
import {ReviewMemory} from '../approvals/Memory'
import {RequestMemory} from '../requests/Memory'
import {FormDrafts} from '../forms/Drafts'
import {HandoffDrafts} from '../handoffs/Drafts'
import { Suspense, useEffect, useRef, useState } from 'react'
// The site editor loads just after the first paint instead of in everyone's first download.
const SettingsPage = lazyExport(() => import('../account/SettingsPage'), 'SettingsPage', { reload: true })
const SiteEditMode = lazyExport(() => import('../admin/site/SiteEditMode'), 'SiteEditMode', { reload: true })
import { Link, Outlet, useLoaderData, useLocation, useNavigate, useNavigation, useRevalidator, useRouteLoaderData } from 'react-router'
import { onPageReturn } from '../../lib/pageReturn'
import { takeCheckBehind } from '../../lib/lastVisit'
import { pollDelay } from '../shared/useAutoRefresh'
import { useDelayedFlag } from '../../lib/useDelayedFlag'
import { LoadingState } from '../../components/FeedbackState'
import { AppShell } from '../../app/AppShell'
import { canPreviewAsMember, isMemberPreviewPath, memberPreviewPath } from '../../app/memberPreviewAccess'
import type { NavigationCapability } from '../../app/navigation'
import type { AuthGateway, WorkspaceContext } from './gateway'
import { consumeReturnPath, forceNextAccessCheck, isGuest } from './gateway'
import { readCallback } from './redirects'
import {ScheduleDrafts} from '../timeline/ScheduleDrafts'

export function AuthRevalidator({ gateway }: { gateway: AuthGateway }) {
  const { revalidate, state } = useRevalidator()
  const navigation = useNavigation()
  const location = useLocation()
  const workspace=useRouteLoaderData('workspace') as WorkspaceContext|undefined
  const [offline, setOffline] = useState(() => !navigator.onLine)
  const [signingOut, setSigningOut] = useState(false)
  const [offlineError, setOfflineError] = useState('')
  const offlineHeading = useRef<HTMLHeadingElement>(null)
  const navigate = useNavigate()
  const draftIdentity=workspace?JSON.stringify([workspace.termId,isGuest(workspace)?'guest:'+workspace.guestAccessId:'core:'+workspace.memberId,[...(workspace.capabilities??[])].sort()]):'signed-out'
  useEffect(() => { if (offline) offlineHeading.current?.focus() }, [offline])
  // Access checks run in the background and never remount the page. A return to the tab
  // (focus and visibility fire together) is one check; the timer only runs while visible.
  const navigationRef = useRef(navigation.state)
  const lastCheck = useRef(0)
  useEffect(() => { navigationRef.current = navigation.state }, [navigation.state])
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState !== 'visible' || window.location.pathname === appPath('/auth/callback')) return
      // A navigation already re-checks access in its loader; a second check would interrupt it.
      if (navigationRef.current !== 'idle') return
      // Returning to the tab can fire focus, visibility and a recovered-session event together.
      const now = Date.now()
      if (now - lastCheck.current < 3_000) return
      lastCheck.current = now
      void revalidate()
    }
    const full = () => { forceNextAccessCheck(); refresh() }
    const stop = gateway.onChange(full)
    const stopReturn = onPageReturn(refresh, { minGapMs: 10_000 })
    // A full check about every 5 minutes while in use; jittered so 70 open tabs don't check in
    // lockstep, and slower while the person is idle (see pollDelay). Every page call is checked
    // by the server anyway; this only keeps the menus and badges current.
    let timer = 0
    const tick = () => { full(); timer = window.setTimeout(tick, pollDelay(300_000)) }
    timer = window.setTimeout(tick, pollDelay(300_000))
    return () => { stop(); stopReturn(); clearTimeout(timer) }
  }, [gateway, revalidate])
  // The app opened on what this person last saw: use the access check's answer as soon as it is in.
  useEffect(() => { void takeCheckBehind()?.then(() => revalidate()) }, [revalidate])
  // Only a check that takes a noticeable time pauses the page; quick ones stay invisible, so
  // typing is never interrupted (inert would also drop focus and close the phone keyboard).
  const slowCheck = useDelayedFlag(state === 'loading', 800)
  useEffect(() => {
    const disconnected = () => setOffline(true)
    const reconnected = () => { forceNextAccessCheck(); void revalidate().then(() => setOffline(!navigator.onLine)) }
    const hide = () => { document.documentElement.classList.add('leaving-workspace') }
    // Back/forward cache restore (common on phones): keep the page hidden until access is
    // re-checked in place, instead of reloading the whole app.
    const restore = (event: PageTransitionEvent) => {
      if (!event.persisted) return
      void revalidate().finally(() => document.documentElement.classList.remove('leaving-workspace'))
    }
    window.addEventListener('offline', disconnected)
    window.addEventListener('online', reconnected)
    window.addEventListener('pagehide', hide)
    window.addEventListener('pageshow', restore)
    return () => {
      window.removeEventListener('offline', disconnected)
      window.removeEventListener('online', reconnected)
      window.removeEventListener('pagehide', hide)
      window.removeEventListener('pageshow', restore)
    }
  }, [revalidate])

  // "Go to Today" while offline: show the saved page under a slim notice instead of the full screen.
  const [browsingSaved, setBrowsingSaved] = useState(false)
  // Inside the app shell the offline notice replaces only the page area: the header and tab bar stay.
  const [shellSlot, setShellSlot] = useState<HTMLElement | null>(null)
  useEffect(() => {
    if (!offline) { setShellSlot(null); return }
    setShellSlot(document.getElementById('main-content'))
  }, [offline])
  useEffect(() => {
    document.documentElement.classList.toggle('workspace-offline', offline && !!shellSlot && !browsingSaved)
    return () => document.documentElement.classList.remove('workspace-offline')
  }, [offline, shellSlot, browsingSaved])
  useEffect(() => { if (!offline) setBrowsingSaved(false) }, [offline])
  // The last time an access check finished while online, for "Last synced at".
  const [lastSyncedAt, setLastSyncedAt] = useState<number | null>(null)
  useEffect(() => { if (state === 'idle' && workspace && navigator.onLine) setLastSyncedAt(Date.now()) }, [state, workspace])
  async function tryAgain(): Promise<boolean> {
    if (!navigator.onLine) { await new Promise(resolve => window.setTimeout(resolve, 600)); if (!navigator.onLine) return false }
    try { await revalidate() } catch { /* the online check below decides */ }
    if (navigator.onLine) { setOffline(false); return true }
    return false
  }

  async function leaveOffline() {
    setSigningOut(true)
    setOfflineError('')
    try {
      await gateway.signOut()
      window.location.replace(appPath('/login'))
    } catch {
      setSigningOut(false)
      setOfflineError('Couldn\'t sign you out. Check your connection and try again.')
    }
  }

  return <FinDecisionMemory identity={draftIdentity}><FinanceMemory identity={draftIdentity}><ReviewMemory identity={draftIdentity}><RequestMemory identity={draftIdentity}><FormDrafts identity={draftIdentity}><ScheduleDrafts identity={draftIdentity}><HandoffDrafts identity={draftIdentity}><EditSafety key={draftIdentity}>
    {offline?(() => {
      if (shellSlot && browsingSaved) return createPortal(<div className="st-offline-bar offline-notice" role="status">
        <span className="st-offline-bar__dot" aria-hidden="true" />
        <span className="st-offline-bar__text">You're offline. This is the last saved copy, and changes can't be sent until you're back online.</span>
        <Button variant="inverse" size="sm" pendingLabel="Reconnecting…" successLabel="Back online"
          onClick={async () => { const ok = await tryAgain(); if (ok) toast('Back online.'); return ok }}>Try again</Button>
      </div>, shellSlot, 'offline')
      const notice = <OfflinePage className="offline-notice" headingRef={offlineHeading} onRetry={tryAgain} lastSyncedAt={lastSyncedAt}
        onToday={shellSlot ? () => { setBrowsingSaved(true); void navigate('/') } : undefined}
        onSignOut={workspace ? () => void leaveOffline() : undefined} signingOut={signingOut} note={offlineError || undefined} />
      return shellSlot ? createPortal(notice, shellSlot, 'offline') : <main className="standalone-page">{notice}</main>
    })():null}
    <div hidden={offline&&!shellSlot} inert={offline&&!shellSlot||slowCheck&&!!workspace}>{state === 'loading' && !workspace && location.pathname !== '/auth/callback' ? <main className="standalone-page"><LoadingState /></main> : <Outlet />}</div>
  </EditSafety></HandoffDrafts></ScheduleDrafts></FormDrafts></RequestMemory></ReviewMemory></FinanceMemory></FinDecisionMemory>
}

export function ProtectedShell({notifications,gateway}:{notifications?:NotificationsApi;gateway?:AuthGateway}) {
  const member = useLoaderData() as WorkspaceContext
  const[siteEpoch,setSiteEpoch]=useState(0)
  const { pathname } = useLocation()
  const memberPreview = isMemberPreviewPath(pathname)
  const { revalidate,state } = useRevalidator()
  const siteScope=JSON.stringify([member.organizationId,member.termId,isGuest(member)?'guest:'+member.guestAccessId:'core:'+member.memberId,[...member.capabilities].sort()])
  const site=usePublishedSite(memberPreview ? undefined : gateway?.site,member.termId,siteScope,state,member,siteEpoch)
  useEffect(() => {
    const timer = window.setTimeout(() => void revalidate(), Math.min(2_147_483_647, Math.max(0, Date.parse(member.expiresAt) - Date.now())))
    return () => clearTimeout(timer)
  }, [member.expiresAt, revalidate])
  if (memberPreview) return <Outlet />
  return <NotificationCenter api={notifications} term={member.termId} identity={'memberId'in member?member.memberId:member.guestAccessId}><AppShell context={{ audience: isGuest(member) ? 'guest' : 'core', capabilities: member.capabilities as NavigationCapability[], connected: [...(gateway?.growth ? ['mentoring'] : []), ...(gateway?.inventory ? ['inventory'] : [])] }} identity={{ displayName: member.displayName }} preview={false} headerAction={canPreviewAsMember(member)?<Link className="button button--secondary" to={memberPreviewPath}>View as member</Link>:undefined} sitePresentation={site.presentation} siteUnavailable={site.unavailable} siteLogo={gateway?.site&&site.presentation?.logo?<SiteLogo api={gateway.site} term={member.termId} scope={siteScope} asset={site.presentation.logo.assetId} approval={site.presentation.logo.approvalId}/>:undefined} siteEditor={gateway?.siteWording?<Suspense fallback={null}><SiteEditMode api={gateway.siteWording} context={member} onPublished={()=>setSiteEpoch(n=>n+1)}/></Suspense>:undefined} content={gateway?<CurrentRecordScope gateway={gateway}><Outlet /></CurrentRecordScope>:undefined} /></NotificationCenter>
}

export function CallbackPage({ gateway }: { gateway: AuthGateway }) {
  const location = useLocation()
  const navigate = useNavigate()
  const [failed, setFailed] = useState(false)
  const [retryPath,setRetryPath]=useState('/')
  const recovered=useRef<string|null>(null)
  useEffect(() => {
    let active = true
    const code = readCallback(location.search)
    window.history.replaceState(window.history.state, '', appPath('/auth/callback'))
    const fail=()=>{
      if(!active)return
      recovered.current??=consumeReturnPath()
      setRetryPath(recovered.current)
      setFailed(true)
    }
    if (!code) { fail(); return }
    void gateway.exchange(code).then(() => { if (active) void navigate(consumeReturnPath(), { replace: true }) }).catch(fail)
    return () => { active = false }
  }, [gateway, location.search, navigate])
  return <main className="standalone-page">{failed ? <><h1>Sign-in didn't finish</h1><p>Google sign-in was cancelled or took too long. Please try again, or ask the organizer who invited you if you're a guest.</p>
    <Link className="button" to={retryPath==='/'?'/login':'/login?returnTo='+encodeURIComponent(retryPath)}>Start sign-in again</Link></> : <LoadingState />}</main>
}

/** Settings (/account). The page itself lives in features/account. */
export function AccountPage({ gateway }: { gateway: AuthGateway }) {
  return <Suspense fallback={<LoadingState />}><SettingsPage gateway={gateway} /></Suspense>
}
