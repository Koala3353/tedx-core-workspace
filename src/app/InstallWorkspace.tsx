import { useEffect, useState, type ReactNode } from 'react'

type InstallPrompt = Event & {
  prompt(): Promise<{ outcome: 'accepted' | 'dismissed' }>
}

// The install event can arrive before any screen that offers installation is open.
let availablePrompt: InstallPrompt | null = null
if (import.meta.env.PROD) {
  window.addEventListener('beforeinstallprompt', event => {
    event.preventDefault()
    availablePrompt = event as InstallPrompt
    window.dispatchEvent(new Event('workspace-install-changed'))
  })
  window.addEventListener('appinstalled', () => {
    availablePrompt = null
    window.dispatchEvent(new Event('workspace-install-changed'))
  })
}

/** True when the workspace runs as an installed app (home-screen icon). */
export function isStandalone(): boolean {
  try {
    return window.matchMedia('(display-mode: standalone)').matches
      || (navigator as Navigator & { standalone?: boolean }).standalone === true
  } catch { return false }
}

export type InstallPlatform = 'prompt' | 'ios' | 'in-app' | 'manual'

/** How this browser installs apps: native prompt, iOS Share sheet, or an in-app browser that cannot. */
export function installPlatform(hasPrompt: boolean): InstallPlatform {
  const agent = navigator.userAgent
  if (/FBAN|FBAV|FB_IAB|FBIOS|Instagram|Messenger|Line\/|MicroMessenger/i.test(agent)) return 'in-app'
  if (hasPrompt) return 'prompt'
  const ios = /iPad|iPhone|iPod/.test(agent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
  return ios ? 'ios' : 'manual'
}

/** The captured native install prompt, if the browser offered one. */
export function useInstallPrompt() {
  const [prompt, setPrompt] = useState(availablePrompt)
  useEffect(() => {
    const update = () => setPrompt(availablePrompt)
    window.addEventListener('workspace-install-changed', update)
    return () => window.removeEventListener('workspace-install-changed', update)
  }, [])
  async function install(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
    if (!prompt || availablePrompt !== prompt) return 'unavailable'
    availablePrompt = null
    setPrompt(null)
    try { return (await prompt.prompt()).outcome } catch { return 'unavailable' }
  }
  return { available: !!prompt, install }
}

/**
 * Settings > Install the app (sheet body). The Today banner (src/features/install) uses the same
 * capture. `Steps` draws the platform's numbered steps (InstallSteps from features/install), passed
 * in so this module stays free of feature imports.
 */
export function InstallWorkspace({ Steps }: { Steps?: (props: { platform: InstallPlatform }) => ReactNode }) {
  const { available, install } = useInstallPrompt()
  const [status, setStatus] = useState('')

  async function start() {
    const outcome = await install()
    setStatus(outcome === 'accepted' ? 'Installing now, so look for the TEDx icon on your home screen.'
      : outcome === 'dismissed' ? 'No problem. You can install later from here or your browser menu.'
        : 'Installation couldn\'t start. Look for Install or Add to Home Screen in your browser menu.')
  }

  if (isStandalone()) return <p className="install-ws__lead">You're using the installed app, so there's nothing to do here.</p>
  const platform = installPlatform(available)
  return <div className="install-ws">
    <p className="install-ws__lead">{platform === 'ios' ? 'On iPhone, reminders only work from the installed app. Install it first, then turn reminders on from there.'
      : platform === 'in-app' ? 'Apps like Messenger and Instagram open links in their own browser, which can\'t install apps, so open this page in Safari or Chrome first.'
        : 'It opens like any other app, loads faster and can send you reminders. You still need a connection to load work, though.'}</p>
    {!import.meta.env.PROD ? <p className="install-ws__lead">Installing works on the published workspace, not in local development.</p> : null}
    {platform === 'prompt' ? <button type="button" className="button button--block" onClick={() => void start()}>Install the app</button>
      : Steps ? <Steps platform={platform} /> : null}
    <p className="install-ws__status" role="status">{status}</p>
  </div>
}
