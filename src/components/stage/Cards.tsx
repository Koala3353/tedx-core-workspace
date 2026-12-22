import { useEffect, useId, useLayoutEffect, useRef, useState, type ElementType, type HTMLAttributes, type KeyboardEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import { Check, ChevronDown, ChevronRight, Copy } from 'lucide-react'
import { announce } from './announce'
import './stage.css'

/* ── Card ─────────────────────────────────────────────── */

/** A lit surface (e1). `raised` = e2 for a card that matters more; `flush` drops the padding (for row lists). */
export function Card({ as: Tag = 'section', raised, flush, className, children, ...rest }: HTMLAttributes<HTMLElement> & { as?: ElementType; raised?: boolean; flush?: boolean }) {
  return <Tag {...rest} className={['card', raised ? 'card--raised' : '', flush ? 'card--flush' : '', className ?? ''].filter(Boolean).join(' ')}>{children}</Tag>
}

/** The one "what matters now" card per page: a title card with a spotlight glow from the rig. */
export function HeroCard({ label, title, subtitle, children, actions, headingLevel = 2, className }: {
  label?: ReactNode; title: ReactNode; subtitle?: ReactNode; children?: ReactNode; actions?: ReactNode; headingLevel?: 2 | 3; className?: string
}) {
  const H = headingLevel === 3 ? 'h3' : 'h2'
  return <section className={`st-hero${className ? ' ' + className : ''}`}>
    {label ? <p className="st-hero__label">{label}</p> : null}
    <H className="st-hero__title">{title}</H>
    {subtitle ? <p className="st-hero__sub">{subtitle}</p> : null}
    {children ? <div className="st-hero__body">{children}</div> : null}
    {actions ? <div className="st-hero__actions">{actions}</div> : null}
  </section>
}

/* ── Grouped rows ─────────────────────────────────────── */

/** A group heading (with an optional count and action) over a lit list of rows. */
export function RowList({ title, count, action, plain, children, headingLevel = 2, label }: {
  title?: ReactNode; count?: number; action?: ReactNode; plain?: boolean; children: ReactNode; headingLevel?: 2 | 3; label?: string
}) {
  const id = useId()
  const H = headingLevel === 3 ? 'h3' : 'h2'
  return <section className="st-group" aria-labelledby={title ? id : undefined} aria-label={title ? undefined : label}>
    {title ? <div className="st-group__head"><H id={id}>{title}</H>{count !== undefined ? <span className="st-group__n">{count}</span> : null}{action ? <span className="st-group__act">{action}</span> : null}</div> : null}
    <ul className={`st-list${plain ? ' st-list--plain' : ''}`}>{children}</ul>
  </section>
}

export type RowProps = {
  title: ReactNode
  meta?: ReactNode
  /** Leading 18px icon in a soft tile, or an <Avatar>. */
  icon?: ReactNode
  /** Trailing text ("Dark", "Not connected") or a node such as a StatusPill. */
  value?: ReactNode
  /** Router link (the whole row is the link). */
  to?: string
  href?: string
  onClick?: () => void
  /** Show the trailing chevron. Default: on for links and buttons. */
  chevron?: boolean
  /** Accessible name when the visible text is not enough ("Open Core Dashboard, due Saturday"). */
  label?: string
  disabled?: boolean
  /** Small controls beside the row (a quick-actions menu). Kept outside the link so they don't open it. */
  actions?: ReactNode
}

/** One row in a RowList: whole row is the target, 60px tall, icon, title, meta, value, chevron. */
export function Row({ title, meta, icon, value, to, href, onClick, chevron, label, disabled, actions }: RowProps) {
  const interactive = !!(to || href || onClick)
  const showChevron = chevron ?? interactive
  const body = <>
    {icon ? <span className="st-row__ic" aria-hidden="true">{icon}</span> : null}
    <span className="st-row__txt"><span className="st-row__title">{title}</span>{meta ? <span className="st-row__meta">{meta}</span> : null}</span>
    {value !== undefined && value !== null ? <span className="st-row__val">{value}</span> : null}
    {showChevron ? <ChevronRight className="st-row__chev" aria-hidden="true" /> : null}
  </>
  const cls = `st-row${interactive ? ' press press--row' : ''}`
  return <li className={actions ? 'st-row-wrap' : undefined}>{to ? <Link className={cls} to={to} aria-label={label}>{body}</Link>
    : href ? <a className={cls} href={href} aria-label={label}>{body}</a>
    : onClick ? <button type="button" className={cls} onClick={onClick} aria-label={label} disabled={disabled}>{body}</button>
    : <div className={cls}>{body}</div>}{actions ? <span className="st-row__actions">{actions}</span> : null}</li>
}

/* ── Status, progress, people ─────────────────────────── */

export { Status as StatusPill, statusTone, stateLabel } from '../Status'
export { ProgressBar } from './Choice'

const hueOf = (name: string) => { let h = 0; for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) % 360; return h }
const initialsOf = (name: string) => name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map(part => part[0]?.toUpperCase() ?? '').join('') || '?'

/** Initials on a hue derived from the name (stable per person), or a photo. Decorative unless `label`. */
export function Avatar({ name, src, size = 'md', label }: { name: string; src?: string | null; size?: 'sm' | 'md' | 'lg'; label?: boolean }) {
  return <span className={`st-av${size === 'md' ? '' : ' st-av--' + size}`} style={{ ['--h' as string]: hueOf(name) }}
    role={label ? 'img' : undefined} aria-label={label ? name : undefined} aria-hidden={label ? undefined : true}>
    {src ? <img src={src} alt="" /> : initialsOf(name)}
  </span>
}

/* ── Disclosure ───────────────────────────────────────── */

/**
 * The quiet "More details" row: a real button with aria-expanded and a turning chevron.
 * Content stays mounted (forms inside keep their values) and opens on the soft spring.
 */
export function Disclosure({ title, icon, meta, children, defaultOpen = false, open: controlled, onOpenChange, flush }: {
  title: ReactNode; icon?: ReactNode; meta?: ReactNode; children: ReactNode; defaultOpen?: boolean; open?: boolean; onOpenChange?: (open: boolean) => void; flush?: boolean
}) {
  const [own, setOwn] = useState(defaultOpen)
  const open = controlled ?? own
  const id = useId()
  return <div className="st-xp" data-open={open || undefined}>
    <button type="button" className="st-xp__btn" aria-expanded={open} aria-controls={id} onClick={() => { setOwn(!open); onOpenChange?.(!open) }}>
      {icon ?? null}<span>{title}</span>{meta !== undefined ? <span className="st-xp__meta">{meta}</span> : null}<ChevronDown className="st-xp__chev" aria-hidden="true" />
    </button>
    <div className="st-xp__body" id={id} inert={!open ? true : undefined}><div><div className={`st-xp__inner${flush || !icon ? ' st-xp__inner--flush' : ''}`}>{children}</div></div></div>
  </div>
}

/* ── Copy ─────────────────────────────────────────────── */

/** Copies `value`. The icon turns into a check and the word rolls to "Copied", then back. */
export function CopyButton({ value, label = 'Copy', copiedLabel = 'Copied', spoken = 'Copied', ariaLabel }: {
  value: string; label?: string; copiedLabel?: string; spoken?: string; ariaLabel?: string
}) {
  const [copied, setCopied] = useState(false)
  const timer = useRef(0)
  useEffect(() => () => window.clearTimeout(timer.current), [])
  async function copy() {
    try { await navigator.clipboard.writeText(value) }
    catch {
      const area = document.createElement('textarea'); area.value = value; area.setAttribute('readonly', ''); area.style.position = 'fixed'; area.style.opacity = '0'
      document.body.appendChild(area); area.select(); try { document.execCommand('copy') } finally { area.remove() }
    }
    setCopied(true); announce(spoken)
    window.clearTimeout(timer.current)
    timer.current = window.setTimeout(() => setCopied(false), 1800)
  }
  return <button type="button" className="st-copy" data-copied={copied || undefined} aria-label={ariaLabel} onClick={() => void copy()}>
    <span className="st-copy__ic" aria-hidden="true"><Copy className="st-copy__a" strokeWidth={1.9} /><Check className="st-copy__ok" strokeWidth={2.6} /></span>
    <span className="st-copy__rl" aria-hidden={ariaLabel ? true : undefined}><span>{label}</span><span>{copiedLabel}</span></span>
  </button>
}

/** A read-only line with its copy button (task links, invite links). */
export function CopyLine({ value, label, ariaLabel }: { value: string; label?: string; ariaLabel?: string }) {
  return <div className="st-copy-line"><code>{value}</code><CopyButton value={value} label={label} ariaLabel={ariaLabel ?? 'Copy link'} spoken="Link copied" /></div>
}

/* ── Segmented tabs ───────────────────────────────────── */

/**
 * A pill that slides under the chosen option (spring). role="tablist" for views, or
 * role="radiogroup" with `as="radio"` for filters. Arrow keys move; Home/End jump.
 */
export function SegmentedTabs<T extends string>({ options, value, onChange, label, size = 'md', block, as = 'tab', idPrefix }: {
  options: { value: T; label: ReactNode }[]; value: T; onChange: (v: T) => void; label: string; size?: 'md' | 'sm'; block?: boolean; as?: 'tab' | 'radio'
  /** With as="tab": tab i gets id `${idPrefix}-tab-${value}` and controls `${idPrefix}-panel-${value}`. */
  idPrefix?: string
}) {
  const wrap = useRef<HTMLDivElement>(null)
  const pill = useRef<HTMLSpanElement>(null)
  const refs = useRef<(HTMLButtonElement | null)[]>([])
  const first = useRef(true)
  const index = Math.max(0, options.findIndex(o => o.value === value))
  // Tabs that don't fit get an arrow on that side, so a cut-off tab never looks like the last one.
  const [more, setMore] = useState({ start: false, end: false })
  useEffect(() => {
    const el = wrap.current
    if (!el) return
    const check = () => {
      const start = el.scrollLeft > 4, end = el.scrollLeft + el.clientWidth < el.scrollWidth - 4
      setMore(m => m.start === start && m.end === end ? m : { start, end })
    }
    check()
    el.addEventListener('scroll', check, { passive: true })
    const ro = new ResizeObserver(check)
    ro.observe(el)
    return () => { el.removeEventListener('scroll', check); ro.disconnect() }
  }, [options.length])
  const slide = (way: 1 | -1) => wrap.current?.scrollBy({ left: way * wrap.current.clientWidth * .7, behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  useLayoutEffect(() => {
    const place = () => {
      const el = refs.current[index], p = pill.current
      if (!el || !p) return
      if (first.current) { p.style.transition = 'none'; first.current = false; requestAnimationFrame(() => { p.style.transition = '' }) }
      p.style.transform = `translateX(${el.offsetLeft}px)`
      p.style.width = el.offsetWidth + 'px'
    }
    place()
    const ro = new ResizeObserver(() => { first.current = true; place() })
    if (wrap.current) ro.observe(wrap.current)
    return () => ro.disconnect()
  }, [index, options.length])
  function keys(event: KeyboardEvent, i: number) {
    const last = options.length - 1
    const next = event.key === 'ArrowRight' ? (i + 1) % options.length : event.key === 'ArrowLeft' ? (i - 1 + options.length) % options.length : event.key === 'Home' ? 0 : event.key === 'End' ? last : -1
    if (next < 0) return
    event.preventDefault(); onChange(options[next].value); refs.current[next]?.focus()
  }
  const tab = as === 'tab'
  return <div ref={wrap} className={`st-tabs${size === 'sm' ? ' st-tabs--sm' : ''}${block ? ' st-tabs--block' : ''}`} role={tab ? 'tablist' : 'radiogroup'} aria-label={label}>
    <span className="st-tabs__pill" ref={pill} aria-hidden="true" />
    {more.start ? <span className="st-tabs__more st-tabs__more--start" aria-hidden="true" onClick={() => slide(-1)}><ChevronRight /></span> : null}
    {options.map((o, i) => <button key={o.value} ref={el => { refs.current[i] = el }} type="button" className="st-tabs__tab"
      role={tab ? 'tab' : 'radio'} aria-selected={tab ? i === index : undefined} aria-checked={tab ? undefined : i === index}
      id={tab && idPrefix ? `${idPrefix}-tab-${o.value}` : undefined} aria-controls={tab && idPrefix ? `${idPrefix}-panel-${o.value}` : undefined}
      tabIndex={i === index ? 0 : -1} onClick={() => onChange(o.value)} onKeyDown={e => keys(e, i)}>{o.label}</button>)}
    {more.end ? <span className="st-tabs__more" aria-hidden="true" onClick={() => slide(1)}><ChevronRight /></span> : null}
  </div>
}
