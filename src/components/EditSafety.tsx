import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { Button } from './stage/Button'
import { Sheet, SheetActions } from './stage/Sheet'
import { confirmSheet } from './stage/confirm'
import { focusFirstInvalid } from './TextField'
import { toast } from './Toast'

/*
 * Guards deliberate work editors; no draft values enter browser storage. Same contract as before:
 * - mark an editor with data-edit-form (dirty on the first input/change inside it);
 * - or flag data-unsaved-changes="true" / data-pending-command="true" yourself;
 * - dispatch `workspace-edit-saved` (bubbling) from the form when it saved;
 * - a button with data-discard-edits asks before throwing work away.
 * Leaving with unsaved work raises a bottom sheet where the thumb is, not a panel at the top.
 */
export function EditSafety({ children }: { children: ReactNode }) {
  const root = useRef<HTMLDivElement>(null)
  const dirty = useRef(new WeakSet<Element>())
  const confirmed = useRef(false)
  const [saving, setSaving] = useState(false)
  // A form that just said it saved still shows data-pending-command="true" until React re-renders,
  // and editors usually navigate in that same tick. Without this the guard blocked the move to the
  // new item, the form stayed filled in, and people pressed Create again (duplicate deliverables).
  const justSaved = useRef(new WeakSet<Element>())
  const pending = () => Array.from(root.current?.querySelectorAll('[data-pending-command="true"]') ?? [])
    .some(el => !justSaved.current.has(el.closest('[data-edit-form]') ?? el))
  const dirtyForms = () => Array.from(root.current?.querySelectorAll('[data-edit-form]') ?? []).filter(form => dirty.current.has(form))
  const unsaved = () => dirtyForms().length > 0 || !!root.current?.querySelector('[data-unsaved-changes="true"]')
  const blocker = useBlocker(() => unsaved() || pending())
  const blocked = blocker.state === 'blocked'
  const commandPending = blocked && pending()
  // Safety net: blocked, but by the time the screen redraws nothing is unsaved or saving any more
  // (a save finished in the same tick). Let the move through before the sheet paints.
  useLayoutEffect(() => { if (blocked && !saving && !unsaved() && !pending()) blocker.proceed?.() })

  useEffect(() => {
    const warn = (event: BeforeUnloadEvent) => { if (unsaved() || pending()) { event.preventDefault(); event.returnValue = '' } }
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  })
  useEffect(() => {
    const container = root.current
    const saved = (event: Event) => {
      if (!(event.target instanceof Element)) return
      const form = event.target
      dirty.current.delete(form)
      justSaved.current.add(form)
      window.setTimeout(() => justSaved.current.delete(form), 1000)
    }
    container?.addEventListener('workspace-edit-saved', saved)
    return () => container?.removeEventListener('workspace-edit-saved', saved)
  }, [])

  function changed(target: EventTarget | null) {
    const form = target instanceof Element ? target.closest('[data-edit-form]') : null
    if (form) dirty.current.add(form)
  }

  /** The one form "Save and go" can submit: a dirty edit form, or the form inside a flagged section. */
  function saveTarget(): HTMLFormElement | null {
    const forms = dirtyForms().filter((f): f is HTMLFormElement => f instanceof HTMLFormElement)
    if (forms.length === 1) return forms[0]
    if (forms.length > 1) return null
    const flagged = Array.from(root.current?.querySelectorAll('[data-unsaved-changes="true"]') ?? [])
    const inside = flagged.flatMap(el => el instanceof HTMLFormElement ? [el] : Array.from(el.querySelectorAll('form')))
    return inside.length === 1 ? inside[0] : null
  }
  const target = blocked && !commandPending && (saving || saveTarget() !== null)

  async function saveAndGo() {
    const form = saveTarget()
    if (!form || blocker.state !== 'blocked') return
    setSaving(true)
    const el: HTMLFormElement = form
    const ok = await new Promise<boolean>(resolve => {
      let settled = false
      // Validation failed (or nothing will be saved): stop and show the field.
      const check = window.setTimeout(() => { if (el.querySelector('[aria-invalid="true"]') || !el.isConnected) done(false) }, 200)
      const limit = window.setTimeout(() => done(false), 15000)
      function done(value: boolean) {
        if (settled) return
        settled = true
        window.clearTimeout(check); window.clearTimeout(limit)
        el.removeEventListener('workspace-edit-saved', onSaved)
        resolve(value)
      }
      function onSaved() { done(true) }
      el.addEventListener('workspace-edit-saved', onSaved)
      el.requestSubmit()
    })
    setSaving(false)
    if (ok) { dirty.current = new WeakSet(); blocker.proceed?.(); return }
    blocker.reset?.()
    if (!focusFirstInvalid(form)) toast('This isn\'t saved yet. Check the form, then try again.', { tone: 'error' })
  }

  return <div ref={root} className="edit-safety" onChangeCapture={e => changed(e.target)} onInputCapture={e => changed(e.target)} onClickCapture={e => {
    if (!(e.target instanceof Element)) return
    const trigger = e.target.closest<HTMLElement>('[data-discard-edits]')
    if (!trigger) return
    if (confirmed.current) { confirmed.current = false; dirty.current = new WeakSet(); return }
    if (pending()) { e.preventDefault(); e.stopPropagation(); return }
    if (!unsaved()) { dirty.current = new WeakSet(); return }
    e.preventDefault(); e.stopPropagation()
    void confirmSheet({ title: 'Discard your changes?', body: 'What you typed here will be lost. This cannot be undone.', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', tone: 'danger' })
      .then(ok => { if (ok && trigger.isConnected) { confirmed.current = true; trigger.click() } })
  }}>
    <Sheet open={blocked} onClose={() => { if (!saving) blocker.reset?.() }} dismissible={!saving}
      title={commandPending ? 'Your last save isn\'t confirmed yet' : 'You have unsaved changes'}
      description={commandPending
        ? 'We couldn\'t confirm that it went through. You can stay and try again, or leave now and check it later.'
        : target ? 'Save before you go?' : 'If you leave now, what you typed here will be lost.'}
      footer={<SheetActions>
        {commandPending ? <>
          <Button block variant="primary" onClick={() => blocker.reset?.()}>Stay and try again</Button>
          <Button block variant="quiet" onClick={() => { dirty.current = new WeakSet(); blocker.proceed?.() }}>Leave anyway</Button>
        </> : <>
          {target ? <Button block variant="primary" pending={saving} pendingLabel="Saving…" onClick={() => saveAndGo()}>Save and go</Button> : null}
          <Button block variant={target ? 'secondary' : 'primary'} disabled={saving} onClick={() => { dirty.current = new WeakSet(); blocker.proceed?.() }}>Discard changes</Button>
          <Button block variant="quiet" disabled={saving} onClick={() => blocker.reset?.()}>Keep editing</Button>
        </>}
      </SheetActions>} />
    {children}
  </div>
}
