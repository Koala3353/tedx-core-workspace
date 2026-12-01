import { Status } from './Status'
import './review-gate.css'
export type ReviewApplicability = 'not_required' | 'pending_assessment' | 'verified' | 'pending'

/**
 * One sign-off line ("Publicity sign-off (MCD): Waiting for review"). Renders nothing when the
 * sign-off isn't required. Applicability must come from an authorized projection, never a task type.
 */
export function ReviewGate({ title, status, applicability, loading }: { title: string; status: string | null; applicability?: ReviewApplicability; loading: boolean }) {
  const approved = status === 'authorized' || status === 'reviewed'
  if (applicability === 'not_required' && !approved && status !== 'pending') return null
  if (!loading && status === 'not_verified' && applicability === 'not_required') return null
  const label = loading ? 'Checking…' : approved ? 'Approved for this version' : status === 'pending' || status === 'not_verified' && applicability === 'pending' ? 'Waiting for review'
    : status === 'not_verified' && applicability === 'pending_assessment' ? 'Being checked to see if it\'s needed' : 'Couldn\'t check'
  const state = loading ? 'pending' : approved ? 'approved' : label === 'Couldn\'t check' ? 'paused' : 'pending'
  return <div className="review-gate" role="status">
    <p className="review-gate__line"><b>{title}</b><Status state={state} label={label} /></p>
    {label === 'Couldn\'t check' ? <p className="review-gate__note">Couldn't check this sign-off right now. Refresh the page before you rely on it.</p> : null}
  </div>
}
