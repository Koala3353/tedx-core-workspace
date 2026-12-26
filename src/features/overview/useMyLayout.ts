import { useCallback, useEffect, useState } from 'react'
import type { AccountLayoutApi, AccountLayoutsData } from './account-api'
import { defaultLayout, resolveLayout, validateLayout, viewStorageKey, type Layout, type LayoutAudience } from './layout'

export type MyLayoutState = {
  layout: Layout
  /** True while a layout chosen on this device overrides the team default. */
  personal: boolean
  /** The saved layout on this device could not be used. */
  repaired: boolean
  message: string
}

/** A read that does not have the documented shape is treated as a failed load, never rendered. */
function usable(v: unknown): v is AccountLayoutsData {
  const d = v as AccountLayoutsData | null
  return !!d && typeof d === 'object' && Array.isArray(d.views) && d.views.every(x => !!x && typeof x.viewId === 'string' && typeof x.name === 'string' && !!x.layout && Array.isArray(x.layout.widgets))
    && (d.layout === null || validateLayout(d.layout, 'member')) && ['default', 'term', 'role', 'unit'].includes(d.source)
}

const sourceWords: Record<string, string> = { term: 'the whole-workspace', role: 'your role’s', unit: 'your committee’s', default: 'the built-in' }
export const defaultSourceLabel = (source: string | undefined) => sourceWords[source ?? 'default'] ?? 'the built-in'

/**
 * The layout this person sees under their tasks: one chosen on this device (kept in
 * localStorage, as before), otherwise the default an admin or head published for their
 * committee, role or the whole workspace, otherwise the built-in default.
 */
export function useMyLayout({ org, term, subject, audience, api }: { org: string; term: string; subject: string; audience: LayoutAudience; api?: AccountLayoutApi }) {
  const storageKey = viewStorageKey(org, term, subject)
  const [account, setAccount] = useState<{ data: AccountLayoutsData | null; failed: boolean }>({ data: null, failed: false })
  const [epoch, setEpoch] = useState(0)
  const [view, setView] = useState<MyLayoutState>(() => {
    try {
      const raw = localStorage.getItem(storageKey)
      if (raw && raw.length > 10000) throw Error('Saved layout too large')
      const resolved = resolveLayout(raw === null ? null : JSON.parse(raw), audience)
      return { ...resolved, personal: raw !== null && !resolved.repaired, message: resolved.repaired ? 'You\'re seeing the default because your saved layout no longer works.' : raw ? 'Your own layout, saved on this device.' : 'Using the default layout.' }
    } catch {
      return { ...resolveLayout(null, audience), personal: false, repaired: true, message: 'You\'re seeing the default because your saved layout could not be read.' }
    }
  })

  useEffect(() => {
    if (!api) return
    let live = true
    void api.read(term).then(v => {
      if (!live) return
      if (!usable(v)) { setAccount({ data: null, failed: true }); return }
      setAccount({ data: v, failed: false })
      // The team default applies only while the person has no layout of their own on this device.
      setView(previous => previous.personal ? previous : { layout: v.layout ?? defaultLayout(audience), personal: false, repaired: previous.repaired, message: v.layout ? `Using ${defaultSourceLabel(v.source)} default.` : 'Using the default layout.' })
    }).catch(() => { if (live) setAccount({ data: null, failed: true }) })
    return () => { live = false }
  }, [api, term, audience, epoch])

  /** Use this layout on this device. Returns a message when it could not be stored. */
  const change = useCallback((layout: Layout) => {
    if (!validateLayout(layout, audience)) return
    let message = 'Your own layout, saved on this device.'
    try { localStorage.setItem(storageKey, JSON.stringify(layout)) } catch { message = 'This layout could not be saved on your device. It only lasts until you leave this page.' }
    setView({ layout, personal: true, repaired: false, message })
  }, [audience, storageKey])

  /** Go back to the team default (forgets the layout on this device). */
  const resetToDefault = useCallback(() => {
    let message = account.data?.layout ? `Using ${defaultSourceLabel(account.data.source)} default.` : 'Using the default layout.'
    try { localStorage.removeItem(storageKey) } catch { message += ' The layout on this device could not be cleared. It may come back after you reload.' }
    setView({ layout: account.data?.layout ?? defaultLayout(audience), personal: false, repaired: false, message })
  }, [account.data, audience, storageKey])

  return { ...view, account: account.data, accountFailed: account.failed, reloadAccount: () => setEpoch(n => n + 1), change, resetToDefault, teamDefault: account.data?.layout ?? defaultLayout(audience), teamSource: account.data?.source }
}
export type MyLayout = ReturnType<typeof useMyLayout>
