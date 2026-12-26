import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { Check, ChevronRight } from 'lucide-react'
import { Button, ChecklistProgress, Skeleton, toast } from '../../components/stage'
import { celebrate } from '../../components/celebrate/celebrate'
import { useShellServices } from '../../app/shellServices'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { learnerRole } from '../onboarding/role'
import { useFirstSteps, type FirstSteps } from '../onboarding/firstSteps'
import type { Progress } from './api'

/** "Your first steps" on Start here: about five items that tick themselves, gone once they are done. */
export function FirstStepsList({ state }: { state: FirstSteps }) {
  const { status, steps, hide } = state
  const mark = useRef<HTMLSpanElement>(null), cheered = useRef(false)
  useEffect(() => {
    if (status !== 'finished' || cheered.current) return
    cheered.current = true
    void celebrate(mark.current, 'complete')
  }, [status])
  if (status === 'hidden') return null
  if (status === 'loading') return <section className="resources-start" aria-label="Your first steps"><h2>Your first steps</h2><Skeleton rows={4} label="Checking what you have done" /></section>
  if (status === 'finished') return <section className="resources-start" aria-label="Your first steps">
    <p className="resources-done" role="status"><span ref={mark} className="resources-step__mark is-done" aria-hidden="true"><Check size={16} strokeWidth={2.5} /></span>
      You have done all of your first steps, so this list won't show again.</p>
  </section>
  return <section className="resources-start" aria-labelledby="first-steps-title">
    <div className="resources-start__head"><h2 id="first-steps-title">Your first steps</h2>
      <Button variant="quiet" size="sm" pendingLabel="Hiding…" onClick={async () => { if (await hide()) return true; toast('Couldn\'t hide the list. Try again.', { tone: 'error' }); return false }}>Hide</Button></div>
    <ChecklistProgress done={steps.filter(step => step.done).length} total={steps.length} />
    <ul className="st-list resources-steps">
      {steps.map(step => <li key={step.id}><Link className="resources-step" to={step.to} data-done={step.done || undefined}>
        <span className={'resources-step__mark' + (step.done ? ' is-done' : '')} aria-hidden="true">{step.done ? <Check size={16} strokeWidth={2.5} /> : null}</span>
        <span className="resources-step__txt"><b>{step.title}{step.done ? <span className="visually-hidden"> (done)</span> : null}</b>{step.done ? null : <span>{step.why}</span>}</span>
        {step.done ? null : <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />}
      </Link></li>)}
    </ul>
    <p className="muted resources-hint">Each one ticks itself when you do it.</p>
  </section>
}

/**
 * The next first step as one line, for Today. Shows nothing for guests, once the list is finished or
 * hidden, or when it can't be read.
 */
export function FirstStepsCard({ context }: { context: WorkspaceContext }) {
  const { gateway } = useShellServices()
  const api = gateway?.resources
  return isGuest(context) || !api ? null : <CardBody key={context.termId + context.memberId} context={context} who={context.memberId} />
}
function CardBody({ context, who }: { context: WorkspaceContext; who: string }) {
  const { gateway } = useShellServices()
  const api = gateway!.resources!
  const [progress, setProgress] = useState<Progress[] | null>(null)
  useEffect(() => {
    let live = true
    void api.read(context.termId).then(page => { if (live) setProgress(page.progress) }).catch(() => undefined)
    return () => { live = false }
  }, [api, context.termId])
  const { status, steps } = useFirstSteps({ gateway, api, term: context.termId, who, role: learnerRole(context), progress })
  const next = steps.find(step => !step.done)
  if (status !== 'open' || !next) return null
  return <section className="st-list" aria-label="Your first steps"><Link className="resources-step" to={next.to}>
    <span className="resources-step__mark" aria-hidden="true" />
    <span className="resources-step__txt"><b>{next.title}</b><span>First steps, {steps.filter(step => step.done).length} of {steps.length} done</span></span>
    <ChevronRight size={18} strokeWidth={1.75} aria-hidden="true" />
  </Link></section>
}
