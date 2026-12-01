import { useId, type ReactNode } from 'react'
import { CircleAlert } from 'lucide-react'

/** One numbered step of the import flow: a lit card with a step badge and a heading. */
export function Step({ n, title, lead, children }: { n?: number; title: string; lead?: ReactNode; children: ReactNode }) {
  const id = useId()
  return <section className="card imp-step" aria-labelledby={id}>
    <header className="imp-step__head">
      {n ? <span className="imp-step__n" aria-hidden="true">{n}</span> : null}
      <div><h2 id={id}>{n ? <span className="visually-hidden">Step {n}: </span> : null}{title}</h2>{lead ? <p>{lead}</p> : null}</div>
    </header>
    {children}
  </section>
}

/** A short list of problems, in a soft warning box (not a bullet dump). */
export function Problems({ items, label }: { items: string[]; label?: string }) {
  if (!items.length) return null
  return <div className="imp-problems" role="alert" aria-label={label}>
    <CircleAlert size={18} aria-hidden="true" />
    {items.length === 1 ? <p>{items[0]}</p> : <ul>{items.map((e, i) => <li key={i}>{e}</li>)}</ul>}
  </div>
}

/** Status text that sits where the action happened. */
export function Note({ tone = 'info', children, role }: { tone?: 'info' | 'ok' | 'warn'; children: ReactNode; role?: 'status' | 'alert' }) {
  return <p className={`imp-note imp-note--${tone}`} role={role}>{children}</p>
}
