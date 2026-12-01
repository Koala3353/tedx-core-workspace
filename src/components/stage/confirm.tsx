import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { Button } from './Button'
import { Sheet, SheetActions } from './Sheet'

export type ConfirmOptions = {
  title: ReactNode
  /** A plain summary of what happens. One or two sentences, or a short list. */
  body?: ReactNode
  /** Names the action: "Remove Dana", "Discard changes". Default "Continue". */
  confirmLabel?: string
  cancelLabel?: string
  /** danger: the confirm is this sheet's one red fill and says what is lost. */
  tone?: 'default' | 'danger'
}

type Request = ConfirmOptions & { id: number; open: boolean; resolve: (ok: boolean) => void }

let requests: Request[] = []
let nextId = 1
let hosts: string[] = []
let hostSeq = 0
let selfMounted = false
const listeners = new Set<() => void>()
const emit = () => { for (const l of listeners) l() }
const subscribe = (l: () => void) => { listeners.add(l); return () => { listeners.delete(l) } }
const snapshot = () => requests

function settle(id: number, ok: boolean) {
  const req = requests.find(r => r.id === id)
  if (!req || !req.open) return
  req.resolve(ok)
  requests = requests.map(r => r.id === id ? { ...r, open: false } : r)
  emit()
  window.setTimeout(() => { requests = requests.filter(r => r.id !== id); emit() }, 320)
}

/**
 * Ask before doing something, in a sheet where the thumb is. Replaces window.confirm:
 *   if (!await confirmSheet({ title: 'Remove Dana?', body: '…', confirmLabel: 'Remove Dana', tone: 'danger' })) return
 * Resolves true on confirm, false on cancel, Esc, scrim or swipe. Mounts its own host if none is mounted.
 */
export function confirmSheet(options: ConfirmOptions): Promise<boolean> {
  if (!hosts.length && !selfMounted && typeof document !== 'undefined') {
    selfMounted = true
    const el = document.createElement('div')
    el.dataset.stConfirmHost = ''
    document.body.appendChild(el)
    createRoot(el).render(<ConfirmHost />)
  }
  return new Promise<boolean>(resolve => {
    requests = [...requests, { ...options, id: nextId++, open: true, resolve }]
    emit()
  })
}

function ConfirmSheet({ req }: { req: Request }) {
  const confirmRef = useRef<HTMLButtonElement>(null)
  const danger = req.tone === 'danger'
  return <Sheet open={req.open} onClose={() => settle(req.id, false)} title={req.title} role="alertdialog" initialFocus={danger ? undefined : confirmRef}
    footer={<SheetActions>
      <Button block variant="primary" ref={confirmRef} onClick={() => settle(req.id, true)}>{req.confirmLabel ?? 'Continue'}</Button>
      <Button block variant="quiet" onClick={() => settle(req.id, false)}>{req.cancelLabel ?? 'Cancel'}</Button>
    </SheetActions>}>
    {typeof req.body === 'string' ? <p className="st-sheet__lead">{req.body}</p> : req.body}
  </Sheet>
}

/** Mount once near the root (AppShell). confirmSheet() also self-mounts one when missing. */
export function ConfirmHost() {
  const list = useSyncExternalStore(subscribe, snapshot, snapshot)
  const [id] = useState(() => 'host' + ++hostSeq)
  useEffect(() => { hosts = [...hosts, id]; emit(); return () => { hosts = hosts.filter(h => h !== id); emit() } }, [id])
  // Only the first mounted host renders, so a self-mounted host and AppShell's never double up.
  const primary = useSyncExternalStore(subscribe, () => hosts[0] === id, () => false)
  return primary ? <>{list.map(req => <ConfirmSheet key={req.id} req={req} />)}</> : null
}
