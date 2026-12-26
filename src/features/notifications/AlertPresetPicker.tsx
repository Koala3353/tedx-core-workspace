import { useCallback, useEffect, useState } from 'react'
import { ChoiceCards, Button, toast } from '../../components/stage'
import type { AlertPreset, NotificationsApi } from './api'
import { alertsChangedEvent, announceAlertsChanged } from './push'
import { presetOptions, readPreset, savePreset } from './alertPlan'
import './device-push.css'

/**
 * The one plain choice about alerts: "Only what needs me", "Everything about my work" or "One daily
 * summary". Used at the top of Settings > Alerts and in the first-login wizard.
 *
 * Props
 *   api      the workspace's notifications API (gateway.notifications)
 *   termId   the current term
 *   onSaved  optional, called after each choice is saved (for example to enable the wizard's Next button)
 *
 * It loads the current choice, saves as soon as a card is picked, and says so. It sets what is sent and
 * when, never where: turning on email, Telegram or this phone stays a separate step, so in a wizard put
 * the channels on the same page. When someone has changed single switches, no card is selected and a line
 * says they have their own mix. It works before and after migration 20261227100000 is live.
 */
export function AlertPresetPicker({ api, termId, onSaved }: { api: NotificationsApi; termId: string; onSaved?: () => void }) {
  // undefined while loading, null for the person's own mix.
  const [value, setValue] = useState<AlertPreset | null | undefined>(undefined)
  const [saving, setSaving] = useState<AlertPreset | null>(null)
  const [failed, setFailed] = useState<'' | 'load' | 'save'>('')

  const [revision, setRevision] = useState(0)
  const reload = useCallback(() => setRevision(n => n + 1), [])
  useEffect(() => {
    let live = true
    readPreset(api, termId).then(next => { if (live) { setValue(next); setFailed(f => f === 'load' ? '' : f) } }, () => { if (live) setFailed('load') })
    return () => { live = false }
  }, [api, termId, revision])
  // A switch or the timing changed elsewhere on the page: the preset may no longer match.
  useEffect(() => { window.addEventListener(alertsChangedEvent, reload); return () => window.removeEventListener(alertsChangedEvent, reload) }, [reload])

  async function pick(next: AlertPreset) {
    if (saving || next === value) return
    setSaving(next); setFailed('')
    try {
      await savePreset(api, termId, next)
      setValue(next)
      toast(`Saved: ${presetOptions.find(o => o.value === next)!.label}.`)
      announceAlertsChanged()
      onSaved?.()
    } catch { setFailed('save') } finally { setSaving(null) }
  }

  if (failed === 'load' && value === undefined) return <div className="alert-preset">
    <p className="alert-note" role="status">Your alert choice couldn't be loaded.</p>
    <Button size="sm" variant="secondary" onClick={reload}>Try again</Button>
  </div>
  return <div className="alert-preset" aria-busy={value === undefined || undefined}>
    <ChoiceCards label="What should reach you?" value={saving ?? value ?? null} onChange={next => void pick(next)}
      options={presetOptions.map(o => ({ ...o, disabled: value === undefined || (!!saving && saving !== o.value) }))} />
    {value === null && !saving ? <p className="alert-note">Your switches don't match one of these right now, because you have your own mix. Picking one replaces it.</p> : null}
    {failed === 'save' ? <p className="settings-error" role="alert">That choice couldn't be saved. Check your connection and try again.</p> : null}
  </div>
}
