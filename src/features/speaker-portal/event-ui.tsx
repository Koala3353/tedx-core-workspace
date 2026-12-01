import { useId, type ButtonHTMLAttributes, type ReactNode } from 'react'
import { Link } from 'react-router'
import { ChevronLeft } from 'lucide-react'
import { Card } from '../../components/stage'
import './event-ui.css'

/*
 * Small pieces shared by the round 10 batch B pages (event pages, publicity, calendar, install).
 * Built on the Stage kit; nothing here replaces a kit component. Import only inside batch B.
 */

/** The page header every event page uses: optional back link, title, one line of description, actions on the right. */
export function EventHead({ title, description, actions, back }: { title: ReactNode; description?: ReactNode; actions?: ReactNode; back?: ReactNode }) {
  return <header className="ev-head">
    {back ? <div className="ev-head__back">{back}</div> : null}
    <div className="ev-head__txt">
      <h1>{title}</h1>
      {description ? <p>{description}</p> : null}
    </div>
    {actions ? <div className="ev-head__act">{actions}</div> : null}
  </header>
}

/** "Back to …" link above a page title. 44px target, chevron, never underlined. */
export function BackLink({ to, children }: { to: string; children: ReactNode }) {
  return <Link className="ev-back press" to={to}><ChevronLeft aria-hidden="true" />{children}</Link>
}

type IconButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, 'children' | 'aria-label'> & {
  /** Spoken and shown as the tooltip. Required: an icon alone has no name. */
  label: string
  icon: ReactNode
  tone?: 'default' | 'danger'
}

/** A 44px square icon button on a soft fill (move up, edit, remove, close). */
export function IconButton({ label, icon, tone = 'default', className, type = 'button', ...rest }: IconButtonProps) {
  return <button {...rest} type={type} aria-label={label} title={label}
    className={['ev-icon', tone === 'danger' ? 'ev-icon--danger' : '', className ?? ''].filter(Boolean).join(' ')}>
    <span aria-hidden="true">{icon}</span>
  </button>
}

/** A lit card with an h2 header row (title, optional count and action). Replaces the old Panel. */
export function SectionCard({ title, count, action, children, className, raised, id }: {
  title: ReactNode; count?: number; action?: ReactNode; children: ReactNode; className?: string; raised?: boolean; id?: string
}) {
  const headingId = useId()
  return <Card id={id} raised={raised} className={`ev-card${className ? ' ' + className : ''}`} aria-labelledby={headingId}>
    <div className="ev-card__head">
      <h2 id={headingId}>{title}</h2>
      {count !== undefined ? <span className="ev-card__n">{count}</span> : null}
      {action ? <span className="ev-card__act">{action}</span> : null}
    </div>
    {children}
  </Card>
}

/** Label and value pairs as lit hairline rows (instead of a bare definition list). */
export function Facts({ items, label }: { items: ({ label: ReactNode; value: ReactNode } | null | false)[]; label?: string }) {
  return <ul className="ev-facts" aria-label={label}>
    {items.filter((item): item is { label: ReactNode; value: ReactNode } => !!item).map((item, index) => <li key={index}>
      <span className="ev-facts__k">{item.label}</span>
      <span className="ev-facts__v">{item.value}</span>
    </li>)}
  </ul>
}

/** Big numbers in a row of tiles (war room, run of show, speakers). */
export function StatTiles({ items, large }: { items: ({ label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'warn' | 'accent' } | null | false)[]; large?: boolean }) {
  return <ul className={`ev-stats${large ? ' ev-stats--large' : ''}`}>
    {items.filter((item): item is { label: ReactNode; value: ReactNode; sub?: ReactNode; tone?: 'warn' | 'accent' } => !!item).map((item, index) => <li key={index} data-tone={item.tone}>
      <span className="ev-stats__k">{item.label}</span>
      <span className="ev-stats__v tnum">{item.value}</span>
      {item.sub ? <span className="ev-stats__sub">{item.sub}</span> : null}
    </li>)}
  </ul>
}
