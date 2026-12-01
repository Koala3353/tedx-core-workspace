import type { InputHTMLAttributes, ReactNode, Ref, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react'
import { CircleAlert } from 'lucide-react'
import './stage/stage.css'

type Common = { id: string; label: ReactNode; hint?: ReactNode; error?: ReactNode }

function describedBy(id: string, hint: unknown, error: unknown, extra?: string) {
  return [extra, hint ? `${id}-hint` : '', error ? `${id}-error` : ''].filter(Boolean).join(' ') || undefined
}

function Shell({ id, label, hint, error, required, children }: Common & { required?: boolean; children: ReactNode }) {
  return <div className="form-field">
    <label htmlFor={id}>{label}{required ? ' (required)' : ''}</label>
    {hint ? <p id={`${id}-hint`} className="field-hint">{hint}</p> : null}
    {children}
    {error ? <p className="field-error" id={`${id}-error`}><CircleAlert aria-hidden="true" />{error}</p> : null}
  </div>
}

/** Label above, hint under the label, the error under the field (amber, with an icon, linked by aria-describedby). */
export function TextField({ id, label, hint, error, 'aria-describedby': extra, ref, ...inputProps }: InputHTMLAttributes<HTMLInputElement> & Common & { ref?: Ref<HTMLInputElement> }) {
  return <Shell id={id} label={label} hint={hint} error={error} required={inputProps.required}>
    <input {...inputProps} ref={ref} id={id} aria-describedby={describedBy(id, hint, error, extra)} aria-invalid={error ? true : undefined} />
  </Shell>
}

export function TextAreaField({ id, label, hint, error, 'aria-describedby': extra, ref, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement> & Common & { ref?: Ref<HTMLTextAreaElement> }) {
  return <Shell id={id} label={label} hint={hint} error={error} required={props.required}>
    <textarea {...props} ref={ref} id={id} aria-describedby={describedBy(id, hint, error, extra)} aria-invalid={error ? true : undefined} />
  </Shell>
}

export function SelectField({ id, label, hint, error, 'aria-describedby': extra, ref, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & Common & { ref?: Ref<HTMLSelectElement> }) {
  return <Shell id={id} label={label} hint={hint} error={error} required={props.required}>
    <select {...props} ref={ref} id={id} aria-describedby={describedBy(id, hint, error, extra)} aria-invalid={error ? true : undefined}>{children}</select>
  </Shell>
}

/**
 * After a failed submit: scroll the first invalid field into view (centred, above the bottom bar),
 * put the cursor in it and give it a small nudge. Returns false when nothing is invalid.
 */
export function focusFirstInvalid(root: ParentNode = document): boolean {
  const field = root.querySelector<HTMLElement>('[aria-invalid="true"], :invalid:not(form):not(fieldset)')
  if (!field) return false
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
  field.scrollIntoView({ block: 'center', behavior: reduce ? 'auto' : 'smooth' })
  field.focus({ preventScroll: true })
  if (!reduce) { field.classList.remove('field-nudge'); void field.offsetWidth; field.classList.add('field-nudge') }
  return true
}
