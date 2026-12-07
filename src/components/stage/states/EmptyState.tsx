import { useId, type ReactNode } from 'react'
import { stageArt, type StageArtName } from './StageArt'

export type StageEmptyProps = {
  title: string
  description?: ReactNode
  /** One next step (a button or link). A second, quieter one is fine; never two red ones. */
  action?: ReactNode
  /** A scene name from the Stage set, or your own <StageArt> scene. Leave out for a quiet one-line state. */
  art?: StageArtName | ReactNode
  /** A small line icon in a round tile, for section-level states that don't need a full scene. */
  icon?: ReactNode
  /** Heading level; use 3 inside a section that already has an h2. */
  level?: 2 | 3
  /** Draw it as its own card (for empty pages). Default: no card, so it sits inside panels. */
  framed?: boolean
  /** Smaller art and padding, for an empty section inside a page. */
  compact?: boolean
  className?: string
}

/** Says what happened in plain words and offers one next step. The art draws itself in once. */
export function StageEmptyState({ title, description, action, art, icon, level = 2, framed = false, compact = false, className }: StageEmptyProps) {
  const id = useId()
  const Heading = level === 3 ? 'h3' : 'h2'
  const Scene = typeof art === 'string' ? stageArt[art as StageArtName] : null
  const drawing = Scene ? <Scene width={compact ? 168 : 220} /> : art
  const classes = ['st-empty', drawing ? '' : icon ? 'st-empty--icon' : 'st-empty--plain', framed ? 'st-empty--framed' : '', compact ? 'st-empty--compact' : '', className ?? ''].filter(Boolean).join(' ')
  return <section className={classes} aria-labelledby={id}>
    {drawing ?? (icon ? <span className="st-empty__icon" aria-hidden="true">{icon}</span> : null)}
    <Heading className="st-empty__title" id={id}>{title}</Heading>
    {description ? <p className="st-empty__body">{description}</p> : null}
    {action ? <div className="st-empty__actions">{action}</div> : null}
  </section>
}
