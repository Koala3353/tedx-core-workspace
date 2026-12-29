import { useCallback, useEffect, useState } from 'react'
import { Fingerprint } from 'lucide-react'
import { Button, Sheet, confirmSheet, toast } from '../../components/stage'
import { SectionLoader } from '../../components/stage/states'
import { formatDay } from '../shared/dates'
import { rememberPasskeyHere, type Passkey, type PasskeysApi } from '../auth/passkeys'

/** Set up, see and remove the devices that can sign in with a face, a fingerprint or a PIN. */
export function PasskeySheet({ api, open, onClose }: { api: PasskeysApi; open: boolean; onClose: () => void }) {
  const [items, setItems] = useState<Passkey[] | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(() => api.list().then(next => { setItems(next); setError('') }, (cause: Error) => setError(cause.message)), [api])
  useEffect(() => { if (open) void load() }, [open, load])

  async function add() {
    if (busy) return
    setBusy(true); setError('')
    try { if (await api.add()) { toast('This device is set up. You can use it the next time you sign in.'); await load() } }
    catch (cause) { setError((cause as Error).message) }
    setBusy(false)
  }
  async function remove(item: Passkey) {
    if (!await confirmSheet({ title: `Remove "${item.name}"?`, body: 'It can no longer sign you in here. You can still use an email code, and you can set it up again later.', confirmLabel: 'Remove', cancelLabel: 'Keep it', tone: 'danger' })) return
    try {
      await api.remove(item.id)
      if (items?.length === 1) rememberPasskeyHere(false)
      toast('Removed.'); await load()
    } catch (cause) { setError((cause as Error).message) }
  }

  return <Sheet open={open} onClose={onClose} title="Face ID or fingerprint" description="Sign in with your face, your fingerprint or your device's PIN, so you don't have to wait for an email code."
    footer={<Button block pending={busy} pendingLabel="Follow the prompt…" onClick={() => void add()} icon={<Fingerprint />}>Set up this device</Button>}>
    {error ? <p className="settings-error" role="alert">{error}</p> : null}
    {!items ? error ? null : <SectionLoader rows={2} label="Loading your devices" />
      : items.length ? <ul className="settings-keys" aria-label="Devices that can sign you in">{items.map(item => <li key={item.id}>
          <span><strong>{item.name}</strong><small>Added {formatDay(item.createdAt.slice(0, 10))}{item.lastUsedAt ? `, last used ${formatDay(item.lastUsedAt.slice(0, 10))}` : ''}</small></span>
          <Button variant="quiet" size="sm" onClick={() => void remove(item)} aria-label={`Remove ${item.name}`}>Remove</Button>
        </li>)}</ul>
      : <p className="settings-keys__none">You haven't set up a device yet. Your face and fingerprint never leave your device, so the workspace never sees them.</p>}
  </Sheet>
}
