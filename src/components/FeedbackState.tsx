import type { ReactNode } from 'react'
import { InlineError, Skeleton, StageEmptyState } from './stage/states'

/*
 * The app's long-standing feedback components, now drawn by the Stage states kit
 * (src/components/stage/states). Same props as before, so every page gets the new empty, error
 * and loading states without edits. New code can use the kit directly for more options
 * (named scenes, retry buttons, the processing motif, the refresh chip).
 */

type FeedbackProps = { title: string; description: string; action?: ReactNode }
type EmptyProps = FeedbackProps & {
  /** A spot illustration from components/illustrations, e.g. <EmptyTasks />, or a Stage scene. Without one, a quiet one-line state shows. */
  illustration?: ReactNode
  /** Heading level for the title; use 3 inside a section that already has an h2. */
  level?: 2 | 3
}

/** Nothing here yet: what will appear, and the next step (or who to ask). */
export function EmptyState({ title, description, action, illustration, level = 2 }: EmptyProps) {
  return <StageEmptyState className="feedback-state-stage" title={title} description={description} action={action} art={illustration} level={level} compact={level === 3} />
}

/** A section that didn't load. Adds "Message the developer", prefilled with this message. */
export function ErrorState({ title, description, action }: FeedbackProps) {
  return <InlineError title={title} description={description} action={action} />
}

/** In-page loading: placeholder rows with a spotlight sweep, only after 300ms. */
export function LoadingState({ title = 'Opening this page', rows = 3 }: { title?: string; rows?: number }) {
  return <Skeleton label={title} rows={rows} variant="lines" />
}
