import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Sheet } from '../../components/stage'

const EXIT_MS = 260

/**
 * People and roles's dialogs on the Stage sheet: a bottom sheet on phones, a centred dialog from 40rem.
 * Mounting opens it; Esc, the scrim, the close button or a swipe down play the exit and then call
 * onClose. Focus is trapped and returns to whatever opened it (the kit handles both).
 */
export function Dialog({ title, description, onClose, children, footer, wide = false }: {
  title: string
  description?: ReactNode
  onClose: () => void
  children: ReactNode
  footer?: ReactNode
  /** Kept for older callers; every dialog is a sheet now. */
  variant?: 'dialog' | 'sheet'
  wide?: boolean
}) {
  const [open, setOpen] = useState(true)
  const close = useRef(onClose)
  const timer = useRef(0)
  useEffect(() => { close.current = onClose }, [onClose])
  useEffect(() => () => window.clearTimeout(timer.current), [])
  const requestClose = useCallback(() => {
    setOpen(false)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => close.current(), EXIT_MS)
  }, [])
  return <Sheet open={open} onClose={requestClose} title={title} description={description} footer={footer} wide={wide} className="ts-sheet">
    {children}
  </Sheet>
}
