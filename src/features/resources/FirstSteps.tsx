import { useEffect, useRef } from 'react'
import { Link } from 'react-router'
import { Check, ChevronRight } from 'lucide-react'
import { Button, ChecklistProgress, SectionLoader, toast } from '../../components/stage'
import { celebrate } from '../../components/celebrate/celebrate'
import type { FirstSteps } from '../onboarding/firstSteps'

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
  if (status === 'loading') return <section className="resources-start" aria-label="Your first steps"><h2>Your first steps</h2><SectionLoader rows={4} label="Checking what you have done" /></section>
  if (status === 'finished') return <section className="resources-start" aria-label="Your first steps">
    <p className="resources-done" role="status"><span ref={mark} className="resources-step__mark is-done" aria-hidden="true"><Check size={16} strokeWidth={2.5} /></span>
      You've finished your first steps. This list won't show again.</p>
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

