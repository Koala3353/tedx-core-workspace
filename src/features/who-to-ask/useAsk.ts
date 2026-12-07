import { useMemo } from 'react'
import { usePeopleOptions } from '../people/peopleOptions'
import { projectManagers, type AskPerson } from './askPerson'

/** The project managers the viewer can ask (never the viewer). Empty until people options load. */
export function useProjectManagers(termId: string | null, viewerId: string | null): AskPerson[] {
  const people = usePeopleOptions(termId).people
  return useMemo(() => projectManagers(people, viewerId), [people, viewerId])
}

/** The viewer is a project manager themselves (tier 'leadership'). */
export function useViewerIsPm(termId: string | null, viewerId: string | null): boolean {
  const people = usePeopleOptions(termId).people
  return !!viewerId && !!people?.some(p => p.memberId === viewerId && p.tier === 'leadership')
}
