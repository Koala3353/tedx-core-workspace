import { useEffect } from 'react'
import { useFinDecision } from '../finance/DecisionMemory'
import { Button, InlineError, SelectField, TextField, confirmSheet, toast } from '../../components/stage'
import type { AccountLayoutApi, AccountLayoutsData, ViewCommand } from './account-api'
import type { Layout } from './layout'

/**
 * Layouts saved to the person's account, so they follow them to other devices this term.
 * The list comes from useMyLayout (one read for Today and this panel).
 */
export function AccountLayouts({ api, term, identity, layout, data, failed, onRetry, onUse, onLock, onSaved }: {
  api: AccountLayoutApi; term: string; identity: string; layout: Layout; data: AccountLayoutsData | null; failed: boolean
  onRetry: () => void; onUse: (layout: Layout) => void; onLock?: (locked: boolean) => void; onSaved: () => void
}) {
  const mem = useFinDecision<ViewCommand, { viewId: string; version: number }>(api, 'operational-view:' + term + ':' + identity, { name: '', selected: '' })
  useEffect(() => { onLock?.(mem.locked) }, [mem.locked, onLock])
  const selected = data?.views.find(v => v.viewId === mem.fields.selected)
  const full = !!data && data.views.length >= 20

  async function save(archive = false): Promise<boolean> {
    const command: ViewCommand = archive && selected
      ? { term, viewId: selected.viewId, name: selected.name, layout: selected.layout, version: selected.version, archived: true }
      : { term, viewId: crypto.randomUUID(), name: mem.fields.name.trim(), layout, version: 0, archived: false }
    const result = await mem.run(command)
    // The reason shows under the form (mem.error), with Try again when it can be retried.
    if (!result) return false
    onSaved()
    toast(archive ? 'Layout archived' : 'Layout saved to your account')
    return true
  }

  if (failed) return <InlineError title="Saved layouts did not load" description="Your tasks and this device's layout still work." onRetry={onRetry} noDeveloper />
  if (!data) return <p className="lw-muted" role="status">Loading saved layouts…</p>

  return <div className="lw-account" data-edit-form data-pending-command={mem.locked || undefined} data-unsaved-changes={mem.fields.name ? true : undefined}>
    {data.repaired ? <p className="lw-note" role="alert">You're seeing a basic layout because a saved or default one no longer works. Archive the old saved layout, or ask an admin to fix the default.</p> : null}
    {data.ambiguous ? <p className="lw-note" role="status">More than one default applies to you. You'll see a general one until an admin fixes that.</p> : null}
    {data.views.length ? <>
      <SelectField id={'saved-layout-' + identity} label="Saved layout" value={mem.fields.selected} disabled={mem.locked}
        onChange={e => mem.change({ ...mem.fields, selected: e.target.value })}>
        <option value="">Choose a saved layout</option>
        {data.views.map(v => <option key={v.viewId} value={v.viewId}>{v.name}</option>)}
      </SelectField>
      {selected?.supported === false ? <p className="lw-note" role="alert">This saved layout uses sections that no longer exist. Archive it and save a new one.</p> : null}
      <div className="lw-actions">
        <Button variant="secondary" size="sm" disabled={!selected || selected.supported === false || mem.locked}
          onClick={() => { if (selected && selected.supported !== false) { onUse(selected.layout); toast(`Using "${selected.name}"`) } }}>Use this layout</Button>
        <Button variant="quiet" size="sm" disabled={!selected || mem.locked} onClick={() => {
          const target = selected
          if (!target) return
          void (async () => {
            if (await confirmSheet({ title: `Archive "${target.name}"?`, body: 'You can’t use this saved layout again, and it still counts toward your 20 layouts.', confirmLabel: 'Archive layout', cancelLabel: 'Keep it', tone: 'danger' })) await save(true)
          })()
        }}>Archive</Button>
      </div>
    </> : <p className="lw-muted">No saved layouts yet.</p>}
    <div className="lw-save">
      <TextField id={'layout-name-' + identity} label="Save the current layout as" placeholder="For example: Event week" maxLength={80} value={mem.fields.name} disabled={mem.locked}
        hint={full ? 'You have 20 layouts this term, the most you can keep. Archived ones count too.' : 'You can keep up to 20 per term, and archived ones count too.'}
        onChange={e => mem.change({ ...mem.fields, name: e.target.value })} />
      <Button variant="secondary" size="sm" disabled={!mem.fields.name.trim() || full || (mem.locked && !mem.busy)} pendingLabel="Saving…" successLabel="Saved" onClick={() => save()}>Save to my account</Button>
    </div>
    {mem.pending && !mem.busy ? <div className="lw-retry" role="alert"><span>{mem.error || 'That did not go through.'}</span>
      <Button variant="secondary" size="sm" pendingLabel="Trying again…" onClick={async () => { const r = await mem.run(); if (r) { onSaved(); toast('Saved') } return !!r }}>Try again</Button></div>
      : mem.error ? <p className="lw-error" role="alert">{mem.error}</p> : null}
  </div>
}
