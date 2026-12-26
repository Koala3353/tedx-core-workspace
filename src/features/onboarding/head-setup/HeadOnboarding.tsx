import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent, type ReactNode } from 'react'
import { useNavigate, useRouteLoaderData } from 'react-router'
import { ArrowLeft, ArrowRight, Briefcase, CheckCheck, ClipboardList, ListChecks } from 'lucide-react'
import { Button, InlineError, ProgressBar, Skeleton, announce } from '../../../components/stage'
import { isGuest, type WorkspaceContext } from '../../auth/gateway'
import { useWelcomeSettled } from '../../welcome/settled'
import { onTourActive, onTourSettled, tourActive, tourSettled } from '../../tutorial/events'
import { onSetupGate, readSetupGate } from '../../setup-wizard/gate'
import type { CommitteeSetupApi, MyCommitteeSetup } from './api'
import { firstName } from './items'
import { SetupChecklist } from './SetupChecklist'
import { loadSetup, useCommitteeSetup, useCommitteeSetupApi } from './store'
import './head-setup.css'

/**
 * Head onboarding: four short steps for committee heads, shown once per head per device, after the
 * welcome, the tour and the setup wizard are out of the way. It explains what heads do (assign,
 * review, Desk) and ends on "Your committee setup". Opening it also creates the setup tasks
 * (ensure_committee_setup_tasks): one per item not done yet, solo or shared between the heads.
 *
 * Mount once in the signed-in shell (AppShell), next to <SetupWizard />. Renders nothing for
 * members, guests, PMs who head no committee, or before the server functions are deployed.
 */
const seenKey = (memberId: string) => 'tedx-setup-head:' + memberId
const laterKey = (memberId: string) => 'tedx-setup-later:' + memberId
const replayEvent = 'tedx:head-onboarding-replay'

/** Shows the head onboarding again (for a "Getting started" entry in Settings). */
export function replayHeadOnboarding(): void { window.dispatchEvent(new Event(replayEvent)) }

export function HeadSetupOnboarding({ api: given }: { api?: CommitteeSetupApi } = {}) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const fromShell = useCommitteeSetupApi()
  const api = given ?? fromShell
  if (!api || !context || isGuest(context)) return null
  return <Gate key={context.termId + context.memberId} api={api} termId={context.termId} memberId={context.memberId} name={context.displayName} />
}

/** The setup wizard is closed, or put off with "Finish later" in this browser session. */
function useWizardOutOfTheWay(memberId: string): boolean {
  const read = useCallback(() => {
    if (readSetupGate().status === 'closed') return true
    try { return readSetupGate().status === 'open' && !!window.sessionStorage.getItem(laterKey(memberId)) } catch { return false }
  }, [memberId])
  const [clear, setClear] = useState(read)
  useEffect(() => {
    const check = () => setClear(read())
    const off = onSetupGate(check)
    // "Finish later" closes the wizard without a gate event, so look again now and then while it is open.
    const timer = window.setInterval(check, 1500)
    return () => { off(); window.clearInterval(timer) }
  }, [read])
  return clear
}

function Gate({ api, termId, memberId, name }: { api: CommitteeSetupApi; termId: string; memberId: string; name: string }) {
  const welcomeDone = useWelcomeSettled()
  const tourDone = useSyncExternalStore(onTourSettled, tourSettled)
  const touring = useSyncExternalStore(onTourActive, tourActive)
  const wizardDone = useWizardOutOfTheWay(memberId)
  // First run no longer opens this on top of the tour: the head tour now covers it (UX proposal 2026-12).
  // It still opens from "Replay the head intro" (replayHeadOnboarding).
  const [seen, setSeen] = useState<boolean>(true)
  const [data, setData] = useState<MyCommitteeSetup | null | undefined>(undefined)
  const ready = welcomeDone && tourDone && !touring && wizardDone

  useEffect(() => {
    const replay = () => { setSeen(false); setData(undefined) }
    window.addEventListener(replayEvent, replay)
    return () => window.removeEventListener(replayEvent, replay)
  }, [])

  // First open as a head: create the setup tasks, then decide whether to show the steps.
  useEffect(() => {
    if (seen || !ready || data !== undefined) return
    let live = true
    // ensure: false since 2026-12-10: the setup checklist is off, so opening no longer creates setup tasks.
    void loadSetup(api, termId, { ensure: false }).then(result => { if (live) setData(result) })
    return () => { live = false }
  }, [api, termId, seen, ready, data])

  const close = useCallback(() => {
    try { window.localStorage.setItem(seenKey(memberId), '1') } catch { /* Storage optional. */ }
    setSeen(true)
  }, [memberId])

  if (seen || !ready || !data || data.scope !== 'head' || !data.units.length) return null
  return <HeadOnboarding api={api} termId={termId} memberId={memberId} name={name} committees={data.units.map(u => u.name)}
    coHeads={[...new Map(data.units.flatMap(u => u.heads).filter(h => h.id !== memberId).map(h => [h.id, h])).values()]} onClose={close} />
}

type StepId = 'assign' | 'review' | 'desk' | 'setup'
// 'setup' (the committee setup checklist) is off since 2026-12-10 (PM request). Add it back here to restore it.
const steps: readonly StepId[] = ['assign', 'review', 'desk']

function listNames(names: string[]): string {
  return names.length <= 1 ? names[0] ?? 'your committee' : names.slice(0, -1).join(', ') + ' and ' + names[names.length - 1]
}

export function HeadOnboarding({ api, termId, memberId, name, committees, coHeads = [], onClose }: {
  api: CommitteeSetupApi; termId: string; memberId: string; name: string; committees: string[]
  /** The other heads of the caller's committees, so the intro says who they lead it with. */
  coHeads?: { id: string; name: string }[]; onClose: () => void
}) {
  const navigate = useNavigate()
  const [index, setIndex] = useState(0)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const dialog = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<Element | null>(null)
  const headingId = useId()
  const step = steps[index]
  const last = index === steps.length - 1

  useEffect(() => {
    returnFocus.current = document.activeElement
    const root = document.documentElement
    const previous = root.style.overflow
    root.style.overflow = 'hidden'
    return () => {
      root.style.overflow = previous
      if (returnFocus.current instanceof HTMLElement && returnFocus.current.isConnected) returnFocus.current.focus({ preventScroll: true })
    }
  }, [])
  useEffect(() => { document.getElementById(headingId)?.focus({ preventScroll: true }) }, [headingId, step])

  function go(next: number) {
    if (next < 0 || next >= steps.length) return
    setDirection(next > index ? 'forward' : 'back')
    setIndex(next)
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); onClose(); return }
    if (event.key !== 'Tab' || !dialog.current) return
    const focusable = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], [tabindex="0"]'))
      .filter(element => element.offsetParent !== null || element === document.activeElement)
    const first = focusable[0], lastEl = focusable[focusable.length - 1]
    if (!first || !lastEl) return
    if (event.shiftKey && (document.activeElement === first || !dialog.current.contains(document.activeElement))) { event.preventDefault(); lastEl.focus() }
    else if (!event.shiftKey && document.activeElement === lastEl) { event.preventDefault(); first.focus() }
  }

  const committee = listNames(committees)
  return <div className="hs-scrim" role="presentation">
    <div ref={dialog} className="hs-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId} onKeyDown={keys}>
      <header className="hs-head">
        <div className="hs-progress">
          <span className="hs-count" aria-hidden="true">Step <b>{index + 1}</b> of {steps.length}</span>
          <ProgressBar value={index + 1} max={steps.length} tone="ink" label={`Step ${index + 1} of ${steps.length}`} />
        </div>
        {!last ? <button type="button" className="hs-skip" onClick={onClose}>Skip</button> : null}
      </header>
      <div className="hs-body">
        <section key={step} className="hs-step" data-direction={direction} aria-labelledby={headingId}>
          {step === 'assign' ? <Intro headingId={headingId} eyebrow={`Head of ${committee}`} icon={<ClipboardList size={22} strokeWidth={1.75} />}
            title={`${firstName(name)}, you lead ${committee}${coHeads.length ? ` with ${listNames(coHeads.map(h => firstName(h.name)))}` : ''}.`}
            lead="Heads do three things here, and this intro takes under a minute.">
            <Point n={1} title="Give out the work" text="Press Add, choose Task, then pick who does each one and when it's due. Each task then lands on their Today." />
            <p className="hs-preview__label">Example</p>
            <Preview>
              <span className="hs-preview__row"><span className="hs-preview__dot" /><span><b>Confirm the sound quote</b><small>A member · due Fri</small></span></span>
              <span className="hs-preview__row"><span className="hs-preview__dot" /><span><b>Book the loading dock</b><small>Another member · due Mon</small></span></span>
            </Preview>
          </Intro>
            : step === 'review' ? <Intro headingId={headingId} eyebrow="Review" icon={<CheckCheck size={22} strokeWidth={1.75} />}
              title="Say OK to finished work."
              lead="When someone sends work for review, it waits for you under To approve, and Today reminds you too.">
              <Point n={2} title="Check, then accept or send back" text="Open it and look it over before you accept it. If it needs changes, send it back with a short note." />
              <Point title="Publicity goes through you first" text="Anything headed to Publicity shows up as Check before sending to Publicity." />
            </Intro>
              : step === 'desk' ? <Intro headingId={headingId} eyebrow="Your committee" icon={<Briefcase size={22} strokeWidth={1.75} />}
                title="Your committee has its own place in the menu."
                lead="Members don't have it, so this is where you run things.">
                <Point n={3} title="Overview, tasks and files" text="Overview shows who is doing what and what needs fixing first, and Committee tasks shows the same work as a board." />
                <Point title="Files and links" text="Members open it for your Drive folders, trackers and group chats, so keep it current." />
              </Intro>
                : <SetupStep headingId={headingId} api={api} termId={termId} memberId={memberId}
                  onNavigate={() => { onClose() }} />}
        </section>
      </div>
      <footer className={`hs-foot${last ? ' hs-foot--final' : ''}`}>
        {index > 0 ? <button type="button" className="hs-back" onClick={() => go(index - 1)} aria-label="Back">
          <ArrowLeft size={20} strokeWidth={1.75} aria-hidden="true" />
        </button> : <span />}
        <span className="hs-foot__end">
          {last ? <Button className="button hs-next" onClick={() => { onClose(); navigate('/') }}>Go to Today</Button>
            : <Button className="button hs-next" variant="primary" onClick={() => go(index + 1)}>
              {index === 0 ? 'Show me' : 'Continue'}<ArrowRight size={18} strokeWidth={1.75} aria-hidden="true" />
            </Button>}
        </span>
      </footer>
    </div>
  </div>
}

function Intro({ headingId, eyebrow, icon, title, lead, children }: { headingId: string; eyebrow: string; icon: ReactNode; title: string; lead: string; children: ReactNode }) {
  return <>
    <div className="hs-step__head">
      <span className="hs-eyebrow"><span className="hs-eyebrow__icon" aria-hidden="true">{icon}</span>{eyebrow}</span>
      <h2 id={headingId} tabIndex={-1}>{title}</h2>
      <p className="hs-lead">{lead}</p>
    </div>
    <div className="hs-points">{children}</div>
  </>
}

function Point({ n, title, text }: { n?: number; title: string; text: string }) {
  return <div className="hs-point">
    <span className="hs-point__n tnum" aria-hidden="true" data-quiet={n === undefined || undefined}>{n ?? ''}</span>
    <span className="hs-point__text"><strong>{title}</strong><span>{text}</span></span>
  </div>
}

function Preview({ children }: { children: ReactNode }) {
  return <div className="hs-preview" aria-hidden="true">{children}</div>
}

function SetupStep({ headingId, api, termId, memberId, onNavigate }: {
  headingId: string; api: CommitteeSetupApi; termId: string; memberId: string; onNavigate: () => void
}) {
  const snap = useCommitteeSetup(api, termId)
  const units = snap.data?.scope === 'head' ? snap.data.units : []
  const done = units.reduce((n, u) => n + u.done, 0), total = units.reduce((n, u) => n + u.total, 0)
  const shared = units.some(u => u.mode === 'shared')
  const spoken = useRef(false)
  useEffect(() => {
    if (spoken.current || !units.length) return
    spoken.current = true
    announce(total - done ? `${total - done} setup ${total - done === 1 ? 'item' : 'items'} left` : 'Your committee is all set up')
  }, [units.length, done, total])
  return <>
    <div className="hs-step__head">
      <span className="hs-eyebrow"><span className="hs-eyebrow__icon" aria-hidden="true"><ListChecks size={22} strokeWidth={1.75} /></span>Your committee setup</span>
      <h2 id={headingId} tabIndex={-1}>{units.length && done === total ? 'Your committee is all set.' : "Here's what's left to set up."}</h2>
      <p className="hs-lead">{units.length && done === total
        ? 'Everything on the list is already in place, so there is nothing left to do.'
        : shared
          ? 'Each one is also a task in Tasks, shared between the heads. Any of you can do it, and it ticks itself off once the workspace sees it done.'
          : 'Each one is also a task in Tasks, and it ticks itself off once the workspace sees it done.'}</p>
    </div>
    {snap.status === 'loading' && !units.length ? <Skeleton rows={4} label="Loading your committee setup" />
      : snap.status === 'error' && !units.length ? <InlineError title="Your committee setup didn't load." description="Check your connection and try again." onRetry={snap.reload} />
        : <div className="hs-units">
          {units.length > 1 ? <p className="hs-total tnum">{done} of {total} done across {units.length} committees</p> : null}
          {units.map(unit => <SetupChecklist key={unit.unitId} unit={unit} myId={memberId} onNavigate={onNavigate} showHeader />)}
          <p className="hs-note">This list stays on Today until it's done.</p>
        </div>}
  </>
}
