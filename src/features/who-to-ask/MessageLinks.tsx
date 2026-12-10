import { Link } from 'react-router'
import { MessageCircle } from 'lucide-react'
import { firstName, messageHref } from './askPerson'

/**
 * One "Message X" button per person (each opens that person's contact sheet in People), so a
 * committee with several heads offers every one of them. primary: messaging is the view's main
 * action, so every head's button is primary (the heads are equal choices; feature request c6750bcf).
 */
export function MessageLinks({ people, primary = false, small = false, plain = false, onNavigate }: {
  people: readonly { id: string; name: string }[]; primary?: boolean; small?: boolean
  /** "button" instead of "button--primary" (pages that style the default button as primary). */
  plain?: boolean; onNavigate?: () => void
}) {
  return <>{people.map(person => <Link key={person.id} to={messageHref(person)} onClick={onNavigate} aria-label={`Message ${person.name}`}
    className={'button' + (primary ? (plain ? '' : ' button--primary') : ' button--secondary') + (small ? ' button--sm' : '')}>
    <MessageCircle size={small ? 16 : 18} strokeWidth={1.75} aria-hidden="true" />Message {firstName(person.name)}</Link>)}</>
}
