import { useRef, type ReactNode } from 'react'
import { Button } from './Button'
import { Sheet, SheetActions } from './Sheet'
import { SlideConfirm } from './SlideConfirm'

/** Long enough to see the particles run back before the pop-up gives way to the message behind it. */
const BACK_MS = 460

/**
 * The pop-up that asks for the slide. A page shows an ordinary button, and pressing it opens this, so the
 * slider is only there once someone has chosen to finish something. The finish then fills the pop-up.
 */
export function SlideSheet({ open, onClose, title, description, action, doneLabel, onConfirm, onDone }: {
  open: boolean
  onClose: () => void
  title: string
  description: ReactNode
  /** What sliding does, as the end of "Slide to ...". */
  action: string
  doneLabel?: string
  /** Saves. Resolve `false` when it didn't work, after showing why on the page: the pop-up closes on it. */
  onConfirm: () => Promise<boolean>
  onDone: () => void
}) {
  const saving = useRef(false)
  const close = () => { if (!saving.current) onClose() }
  async function confirm() {
    saving.current = true
    let saved = false
    try { saved = await onConfirm() } finally {
      if (!saved) { saving.current = false; window.setTimeout(onClose, BACK_MS) }
    }
    return saved
  }
  return <Sheet open={open} onClose={close} title={title} description={description}
    footer={<SheetActions>
      <SlideConfirm action={action} doneLabel={doneLabel} onConfirm={confirm} onDone={() => { saving.current = false; onClose(); onDone() }} />
      <Button block variant="quiet" onClick={close}>Cancel</Button>
    </SheetActions>} />
}
