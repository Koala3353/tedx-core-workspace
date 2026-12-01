/*
 * One polite live region for the whole app, created on first use. Button morphs, copy buttons
 * and checklists announce through it so screen readers hear "Sent for review" without the
 * visual layout needing a live region next to every control.
 */
let region: HTMLElement | null = null
let timer = 0

function ensure(): HTMLElement | null {
  if (typeof document === 'undefined') return null
  if (region && region.isConnected) return region
  region = document.createElement('div')
  region.className = 'visually-hidden'
  region.setAttribute('aria-live', 'polite')
  region.setAttribute('role', 'status')
  region.dataset.stLive = ''
  document.body.appendChild(region)
  return region
}

/** Announce a short message politely. Repeats of the same text are announced again. */
export function announce(message: string) {
  const el = ensure()
  if (!el || !message) return
  el.textContent = ''
  window.clearTimeout(timer)
  timer = window.setTimeout(() => { el.textContent = message }, 40)
}
