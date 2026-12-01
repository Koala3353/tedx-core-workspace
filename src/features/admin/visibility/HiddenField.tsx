import { EyeOff } from 'lucide-react'
import './visibility.css'

/**
 * Who chose to hide a detail: 'committee' the viewer's own committee head, 'owner' the head of the
 * committee the detail belongs to (another committee's event), 'org' the admins for the whole team.
 */
export type HiddenBy = 'committee' | 'owner' | 'org' | null | undefined

export function hiddenByText(by: HiddenBy) {
  return by === 'org' ? 'Hidden by the admins' : by === 'owner' ? 'Hidden by that committee\'s head' : 'Hidden by your committee head'
}

/**
 * Stands in for a detail the server left out for this viewer (visibility settings).
 * `label` names the detail for screen readers, for example "Location".
 */
export function HiddenField({ by, label, compact }: { by: HiddenBy; label?: string; compact?: boolean }) {
  const text = hiddenByText(by)
  return <span className={'vis-hidden' + (compact ? ' vis-hidden--compact' : '')} title={label ? `${label}: ${text}` : text}>
    <EyeOff aria-hidden="true" />
    {label ? <span className="visually-hidden">{label}: </span> : null}
    <span>{text}</span>
  </span>
}
