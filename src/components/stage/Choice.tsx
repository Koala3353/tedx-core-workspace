import { useId, useRef, type InputHTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { announce } from './announce'
import './stage.css'

/* Checkbox, radio and switch share one family: radius, green fill, spring. Never red. */

const Tick = () => <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 12.5l4 4L18 8" /></svg>
const Box = () => <span className="st-cbox" aria-hidden="true"><span className="st-cbox__fill" /><Tick /></span>

/** A toggle switch. Pair it with visible On/Off text (SwitchRow does this for you). */
export function Switch({ checked, onChange, label, disabled, id, describedBy }: {
  checked: boolean; onChange: (next: boolean) => void; label: string; disabled?: boolean; id?: string; describedBy?: string
}) {
  return <button type="button" id={id} role="switch" aria-checked={checked} aria-label={label} aria-describedby={describedBy} disabled={disabled}
    className="st-switch" onClick={() => onChange(!checked)}><span className="st-switch__knob" /></button>
}

/** A settings row: title, a line that says On or Off (or your own text), and the switch. */
export function SwitchRow({ title, checked, onChange, onText = 'On', offText = 'Off', disabled }: {
  title: string; checked: boolean; onChange: (next: boolean) => void; onText?: string; offText?: string; disabled?: boolean
}) {
  const id = useId()
  return <div className="st-switch-row">
    <div className="st-switch-row__txt"><b>{title}</b><span id={id}>{checked ? onText : offText}</span></div>
    <Switch checked={checked} onChange={onChange} label={title} disabled={disabled} describedBy={id} />
  </div>
}

/** A native checkbox in a 44px row label: works in forms (name, value, required), drawn in the Stage style. */
export function Checkbox({ label, hint, ...input }: Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> & { label: ReactNode; hint?: ReactNode }) {
  return <label className="st-check">
    <input type="checkbox" {...input} />
    <Box />
    <span className="st-check__txt">{label}{hint ? <span>{hint}</span> : null}</span>
  </label>
}

export type ChecklistItem = { id: string; label: ReactNode; sub?: ReactNode; done: boolean; disabled?: boolean }

/** One tickable row: the box fills and pops, the tick draws, the text dims and strikes through. */
export function ChecklistRow({ item, onToggle }: { item: ChecklistItem; onToggle: (id: string, next: boolean) => void }) {
  return <button type="button" role="checkbox" aria-checked={item.done} disabled={item.disabled} className="st-check-row" onClick={() => onToggle(item.id, !item.done)}>
    <Box />
    <span className="st-check-row__t">
      <span className="st-check-row__label">{item.label}<i className="st-check-row__strike" aria-hidden="true" /></span>
      {item.sub ? <span className="st-check-row__sub">{item.sub}</span> : null}
    </span>
  </button>
}

/** "2 of 5 done" with a rolling count and a bar. */
export function ChecklistProgress({ done, total, suffix = 'done' }: { done: number; total: number; suffix?: string }) {
  const digits = Array.from({ length: total + 1 }, (_, i) => i)
  return <div className="st-progress">
    <span className="st-progress__count" aria-label={`${done} of ${total} ${suffix}`}>
      <b><span className="st-roll" aria-hidden="true"><span style={{ transform: `translateY(${-18 * done}px)` }}>{digits.map(n => <span key={n}>{n}</span>)}</span></span></b>
      <span aria-hidden="true">of {total} {suffix}</span>
    </span>
    <ProgressBar value={done} max={total} label={`${done} of ${total} ${suffix}`} decorative />
  </div>
}

/** A checklist with its progress line on top. Announces the new count politely. */
export function Checklist({ items, onToggle, label, showProgress = true }: {
  items: ChecklistItem[]; onToggle: (id: string, next: boolean) => void; label?: string; showProgress?: boolean
}) {
  const done = items.filter(item => item.done).length
  return <div>
    {showProgress ? <div className="st-checklist__head"><ChecklistProgress done={done} total={items.length} /></div> : null}
    <ul className="st-checklist" aria-label={label}>
      {items.map(item => <li key={item.id}><ChecklistRow item={item} onToggle={(id, next) => {
        onToggle(id, next)
        const after = done + (next ? 1 : -1)
        announce(`${after} of ${items.length} done`)
      }} /></li>)}
    </ul>
  </div>
}

/** A bar for any progress. `decorative` hides it from assistive tech when text already says the same. */
export function ProgressBar({ value, max = 100, label, tone = 'ok', decorative }: { value: number; max?: number; label?: string; tone?: 'ok' | 'ink' | 'warn'; decorative?: boolean }) {
  const ratio = max > 0 ? Math.max(0, Math.min(1, value / max)) : 0
  return <span className={`st-bar${tone === 'ok' ? '' : ' st-bar--' + tone}`} role={decorative ? undefined : 'progressbar'} aria-hidden={decorative || undefined}
    aria-label={decorative ? undefined : label} aria-valuemin={decorative ? undefined : 0} aria-valuemax={decorative ? undefined : max} aria-valuenow={decorative ? undefined : value}>
    <i style={{ transform: `scaleX(${ratio})` }} />
  </span>
}

export type ChoiceOption<T extends string> = { value: T; label: ReactNode; hint?: ReactNode; disabled?: boolean }

function useRoving<T extends string>(options: ChoiceOption<T>[], value: T | null, onChange: (v: T) => void) {
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  function keys(event: KeyboardEvent, index: number) {
    if (!['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft'].includes(event.key)) return
    event.preventDefault()
    const dir = event.key === 'ArrowDown' || event.key === 'ArrowRight' ? 1 : -1
    for (let step = 1; step <= options.length; step++) {
      const next = (index + dir * step + options.length) % options.length
      if (!options[next].disabled) { onChange(options[next].value); refs.current[next]?.focus(); break }
    }
  }
  const selected = options.findIndex(o => o.value === value)
  const tabIndex = (i: number) => (selected < 0 ? i === options.findIndex(o => !o.disabled) : i === selected) ? 0 : -1
  return { refs, keys, tabIndex }
}

/** Radios as 44px+ rows. Arrow keys move the choice, like native radios. */
export function RadioGroup<T extends string>({ label, value, onChange, options }: { label: string; value: T | null; onChange: (v: T) => void; options: ChoiceOption<T>[] }) {
  const id = useId()
  const roving = useRoving(options, value, onChange)
  return <div role="radiogroup" aria-labelledby={id} className="st-radio-group">
    <p className="st-radio-group__label" id={id}>{label}</p>
    {options.map((o, i) => <button key={o.value} ref={el => { roving.refs.current[i] = el }} type="button" role="radio" aria-checked={o.value === value} disabled={o.disabled}
      tabIndex={roving.tabIndex(i)} className="st-check-row" onClick={() => onChange(o.value)} onKeyDown={e => roving.keys(e, i)}>
      <span className="st-radio" aria-hidden="true"><i /></span>
      <span className="st-check-row__t">{o.label}{o.hint ? <span className="st-check-row__sub">{o.hint}</span> : null}</span>
    </button>)}
  </div>
}

/** Two to four options as lit cards with a radio: use for a decision that deserves a sentence each. */
export function ChoiceCards<T extends string>({ label, value, onChange, options, hideLabel }: { label: string; value: T | null; onChange: (v: T) => void; options: ChoiceOption<T>[]; hideLabel?: boolean }) {
  const id = useId()
  const roving = useRoving(options, value, onChange)
  return <div role="radiogroup" aria-labelledby={id} className="st-choices">
    <p className={hideLabel ? 'visually-hidden' : 'st-radio-group__label'} id={id}>{label}</p>
    {options.map((o, i) => <button key={o.value} ref={el => { roving.refs.current[i] = el }} type="button" role="radio" aria-checked={o.value === value} disabled={o.disabled}
      tabIndex={roving.tabIndex(i)} className="st-choice" onClick={() => onChange(o.value)} onKeyDown={e => roving.keys(e, i)}>
      <span className="st-radio" aria-hidden="true"><i /></span>
      <span className="st-choice__txt"><b>{o.label}</b>{o.hint ? <span>{o.hint}</span> : null}</span>
    </button>)}
  </div>
}
