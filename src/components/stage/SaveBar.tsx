import type { ReactNode } from 'react'
import { Button } from './Button'
import './stage.css'
import './viewport'

/**
 * "Unsaved changes · Discard · Save", sticky just above the bottom bar while a form is dirty.
 * It slides up on the soft spring when `dirty` turns on and stays until the person chooses.
 * While it shows, --dock-h lifts toasts above it. `message` replaces the label, for example
 * "2 fields need a look" after a failed submit.
 */
export function SaveBar({ dirty, onSave, onDiscard, saving, message, saveLabel = 'Save', successLabel = 'Saved', discardLabel = 'Discard', form }: {
  dirty: boolean
  /** Async save. Resolve false to stay dirty without the success check. */
  onSave?: () => unknown
  onDiscard: () => void
  saving?: boolean
  message?: ReactNode
  saveLabel?: string
  successLabel?: string
  discardLabel?: string
  /** Submit this form id instead of calling onSave (keeps native validation and onSubmit). */
  form?: string
}) {
  return <div className="st-savebar" role="region" aria-label="Unsaved changes" data-open={dirty || saving || undefined} inert={!dirty && !saving ? true : undefined}>
    <span className="st-savebar__lbl" aria-live="polite"><i aria-hidden="true" />{message ?? 'Unsaved changes'}</span>
    <Button variant="quiet" size="sm" onClick={onDiscard} disabled={saving}>{discardLabel}</Button>
    <Button variant="inverse" size="sm" type={form ? 'submit' : 'button'} form={form} pending={saving} pendingLabel="Saving…" successLabel={successLabel}
      onClick={onSave ? () => onSave() : undefined}>{saveLabel}</Button>
  </div>
}
