import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Button, type ButtonProps } from './stage/Button'

/**
 * Pending state for a click that does network work. `run(fn)` flips `pending` on in the same
 * event, so the button reacts on press, and ignores repeat presses until the work settles.
 */
export function usePending() {
  const [pending, setPending] = useState(false)
  const busy = useRef(false)
  const live = useRef(true)
  useEffect(() => { live.current = true; return () => { live.current = false } }, [])
  const run = useCallback(async <T,>(work: () => Promise<T>): Promise<T | undefined> => {
    if (busy.current) return undefined
    busy.current = true
    setPending(true)
    try { return await work() }
    finally { busy.current = false; if (live.current) setPending(false) }
  }, [])
  return { pending, run }
}

type Props = Omit<ButtonProps, 'variant'> & {
  /** Classic class API: "button", "button button--secondary", ... (default "button"). */
  className?: string
}

/**
 * The async button (kept for existing call sites). It is the Stage morph button: pending closes
 * into a spinner, and with `successLabel` it lands on a green check and that label, then returns.
 * Same props as before: onClick (may return a promise), pending, pendingLabel, className.
 */
export function PendingButton({ className = 'button', ...props }: Props) {
  return <Button className={className} {...props} />
}

/** Inline spinner + label for buttons that aren't PendingButton (keeps markup consistent). */
export function Pending({ when, label, children }: { when: boolean; label?: ReactNode; children: ReactNode }) {
  return <>{when ? <span className="pending-spinner" aria-hidden="true" /> : null}{when && label ? label : children}</>
}
