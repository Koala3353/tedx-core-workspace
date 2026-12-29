// Base styles come before every component import, so a component's own styles win ties in the live build too.
import './lib/fonts.css'
import './styles/tokens.css'
import './styles/global.css'
import './styles/controls.css'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from 'react-router'
import { createAppRouter } from './app/router'
import { UpdateToast } from './components/UpdateToast'
import { BootHandoff } from './components/BrandLoader'
import { isStaleBuild, watchForNewBuilds, watchForStaleBuild } from './lib/appUpdate'
import { installErrorReporting } from './lib/errorReport'
import { startDiagnostics } from './lib/diagnostics'
import { appPath, stripBase } from './lib/basePath'
import { installViewportVars } from './components/stage/viewport'

if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  // Registration is optional. Online access works even if the browser blocks installation.
  void navigator.serviceWorker.register(`${import.meta.env.BASE_URL}workspace-sw.js`, { updateViaCache: 'none' }).catch(() => {})
}

// The app's code is here: the opening screen moves on, and its one automatic reload is available again.
window.__tedxBoot?.reach?.(1)
try { sessionStorage.removeItem('tedx-boot-retry') } catch { /* Storage optional. */ }

startDiagnostics()
watchForStaleBuild()
watchForNewBuilds()
installViewportVars()
installErrorReporting()

// Static hosts such as GitHub Pages cannot send frame-ancestors or X-Frame-Options.
// Refuse to render inside another site's frame to prevent clickjacking.
if (window.top !== window.self) {
  throw new Error('The workspace cannot be displayed inside a frame.')
}

const root = document.getElementById('root')
if (!root) throw new Error('The application root is missing from index.html.')

const router = createAppRouter()

// When a newer build is live, the next page change loads the destination fresh instead of
// running this tab's outdated code (whose page files no longer exist on the host).
let shownPath = router.state.location.pathname
router.subscribe(state => {
  // A page with data to load reports where it is going first; one without data changes location directly.
  const next = state.navigation.state !== 'idle' ? state.navigation.location : state.location.pathname !== shownPath ? state.location : null
  shownPath = state.location.pathname
  if (!isStaleBuild() || !next) return
  window.location.assign(appPath(next.pathname) + next.search + next.hash)
})

// A tapped device notification focuses an open window and asks it to show the linked page.
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('message', event => {
    const data = event.data as { type?: unknown; url?: unknown } | null
    if (data?.type !== 'workspace-navigate' || typeof data.url !== 'string') return
    try {
      const url = new URL(data.url)
      if (url.origin === window.location.origin) void router.navigate(stripBase(url.pathname))
    } catch { /* Ignore malformed messages. */ }
  })
}

createRoot(root).render(
  <StrictMode>
    <RouterProvider router={router} />
    <BootHandoff />
    <UpdateToast />
  </StrictMode>,
)
