import { useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react'
import { ChevronDown } from 'lucide-react'
import './multi-choice.css'

export type MultiChoiceOption = { value: string; label: string; checked: boolean }

/**
 * A dropdown that holds a few checkboxes and stays open while you tick them. The button says what is
 * chosen. Arrow keys move, Space ticks, Escape or a tap outside closes and Tab carries on.
 */
export function MultiChoice({ label, summary, options, onChange, onClose, describedBy }: {
  /** What is being chosen, for screen readers: "Deadlines". */
  label: string
  /** What the closed button says: "Email, Telegram". */
  summary: string
  options: MultiChoiceOption[]
  onChange: (value: string, checked: boolean) => void
  onClose?: () => void
  describedBy?: string
}) {
  const [open, setOpen] = useState(false)
  const [up, setUp] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const closed = useRef(onClose)
  useLayoutEffect(() => { closed.current = onClose })

  // Open upwards when the scrolling area (the sheet, or the page) has no room left below.
  useLayoutEffect(() => {
    if (!open || !list.current || !button.current) return
    const area = root.current?.closest('.st-sheet__body')?.getBoundingClientRect() ?? { top: 0, bottom: window.innerHeight }
    const at = button.current.getBoundingClientRect(), need = list.current.offsetHeight + 12
    setUp(area.bottom - at.bottom < need && at.top - area.top > need)
  }, [open])
  useEffect(() => {
    if (!open) return
    list.current?.querySelector('input')?.focus({ preventScroll: true })
    const outside = (event: PointerEvent) => { if (!root.current?.contains(event.target as Node)) setOpen(false) }
    document.addEventListener('pointerdown', outside)
    return () => { document.removeEventListener('pointerdown', outside); closed.current?.() }
  }, [open])

  function keys(event: KeyboardEvent) {
    if (!open) return
    // Stop here, so Escape closes the dropdown and not the sheet around it.
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); setOpen(false); button.current?.focus() }
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const all = Array.from(list.current?.querySelectorAll('input') ?? []), at = all.indexOf(document.activeElement as HTMLInputElement)
      all[event.key === 'Home' ? 0 : event.key === 'End' ? all.length - 1 : event.key === 'ArrowDown' ? (at + 1) % all.length : (Math.max(at, 0) - 1 + all.length) % all.length]?.focus()
    }
  }

  return <div ref={root} className="multi-choice" onKeyDown={keys}
    onBlur={event => { if (event.relatedTarget && !event.currentTarget.contains(event.relatedTarget)) setOpen(false) }}>
    <button ref={button} type="button" className="multi-choice__button" aria-label={`${label}: ${summary}`} aria-describedby={describedBy}
      aria-expanded={open} aria-controls={open ? id : undefined} onClick={() => setOpen(value => !value)}>
      <span>{summary}</span><ChevronDown className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />
    </button>
    {open ? <div ref={list} id={id} className={`multi-choice__list${up ? ' multi-choice__list--up' : ''}`} role="group" aria-label={label}>
      {options.map(option => <label key={option.value} className="multi-choice__option">
        <input type="checkbox" checked={option.checked} onChange={event => onChange(option.value, event.target.checked)} />
        <span>{option.label}</span>
      </label>)}
    </div> : null}
  </div>
}
