import { useEffect, useState } from 'react'
import type { TelegramApi, TelegramStatus } from '../integrations/telegram/api'
import { alertsChangedEvent } from '../notifications/push'

/** Telegram link state for this person. undefined while loading, null when it can't be read. Rereads when alerts change. */
export function useTelegramStatus(api: TelegramApi | undefined, term: string | undefined): TelegramStatus | null | undefined {
  const [status, setStatus] = useState<TelegramStatus | null | undefined>(api && term ? undefined : null)
  const [revision, setRevision] = useState(0)
  useEffect(() => {
    if (!api || !term) { setStatus(null); return }
    let live = true
    void api.status(term).then(value => { if (live) setStatus(value) }, () => { if (live) setStatus(null) })
    return () => { live = false }
  }, [api, term, revision])
  useEffect(() => {
    const again = () => setRevision(n => n + 1)
    window.addEventListener(alertsChangedEvent, again)
    window.addEventListener('focus', again)
    return () => { window.removeEventListener(alertsChangedEvent, again); window.removeEventListener('focus', again) }
  }, [])
  return status
}
