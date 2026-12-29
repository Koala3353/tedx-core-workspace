import { useCallback, useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useLocation, useNavigate, useRouteLoaderData } from 'react-router'
import { ArrowLeft, Bell, ClipboardCheck, Mic, Network, Smartphone, Users } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { isStandalone } from '../../app/InstallWorkspace'
import { setupNavigation, type NavigationCapability, type NavigationContext } from '../../app/navigation'
import { Button, DotShape, type DotPicture } from '../../components/stage'
import { safeStorage } from '../../lib/clientState'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { learnerRole, type LearnerRole } from '../onboarding/role'
import { useNoteVisits } from '../onboarding/visits'
import { tutorialVersion } from '../tutorial/events'
import { useWelcomeSettled } from '../welcome/settled'
import { readLocalSetup, readSetupGate, setSetupGate, setupKey, setupOpenEvent, type LocalSetup, type SetupStart } from './gate'
import { DemoStep, FinishStep, InstallStep, RemindersStep, YouStep, installApplies, landingIcon, usePlacement, type Commit, type Landing } from './steps'
import './setup-wizard.css'

/**
 * Saved step numbers. The saved step is an index into this list, so a number never changes meaning
 * and new steps are only ever appended. Slots 0, 3 and 6 belonged to older versions of the wizard
 * (a welcome, the theme and a device step); someone who stopped there resumes at the nearest step now.
 * `sequence` is the order people see them in.
 */
const slots = ['you', 'you', 'reminders', 'places', 'install', 'finish', 'reminders', 'places', 'lead'] as const
type StepId = typeof slots[number]
const slotOf: Record<StepId, number> = { you: 1, reminders: 2, install: 4, places: 7, lead: 8, finish: 5 }
const sequence: readonly StepId[] = ['you', 'reminders', 'install', 'places', 'lead', 'finish']
/** Steps that show Continue only once something happened on them (Skip is always there). */
const waits: readonly StepId[] = ['reminders', 'places', 'lead']
const stepAt = (slot: number): StepId => slots[Math.min(Math.max(slot, 0), slots.length - 1)]

function stepsFor(role: LearnerRole): StepId[] {
  return sequence.filter(id => id === 'reminders' ? role !== 'guest' : id === 'install' ? installApplies() && !isStandalone()
    : id === 'lead' ? role === 'head' || role === 'pm' || role === 'checker' : true)
}

const stepPictures: Record<StepId, DotPicture> = { you: Users, reminders: Bell, install: Smartphone, places: ClipboardCheck, lead: Network, finish: 'done' }

const laterKey = (who: string) => 'tedx-setup-later:' + who

type Identity = { who: string; name: string; role: LearnerRole; termId?: string; navigation: NavigationContext }

/**
 * The first-login wizard: you, reminders, the home screen, a try-it demo, and then the person's real
 * first task. It opens once per person as the welcome ends, saves every step, and carries on where it
 * stopped, on any device. Mounted in the signed-in shell for core members and guests. Settings and
 * Start here open it again (openSetup in ./gate). On the development /preview shell it opens with
 * ?setup=1 and saves nothing.
 */
export function SetupWizard({ preview = false }: { preview?: boolean }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const { search } = useLocation()
  if (preview) return import.meta.env.DEV && new URLSearchParams(search).get('setup') === '1' ? <PreviewWizard key={search} /> : null
  if (!context) return null
  return <Live key={context.termId + (isGuest(context) ? context.guestAccessId : context.memberId)} context={context} />
}

/** Development only: /preview?setup=1 shows the wizard with sample data and saves nothing. */
function PreviewWizard() {
  const [open, setOpen] = useState(true)
  return open ? <Wizard identity={{ who: 'preview', name: 'Sample member', role: 'member', navigation: setupNavigation }} from="you" record={false} onClose={() => setOpen(false)} /> : null
}

function Live({ context }: { context: WorkspaceContext }) {
  const guest = isGuest(context)
  const identity = useMemo<Identity>(() => ({
    who: isGuest(context) ? 'guest:' + context.guestAccessId : context.memberId, name: context.displayName, role: learnerRole(context), termId: context.termId,
    navigation: { audience: isGuest(context) ? 'guest' : 'core', capabilities: context.capabilities as NavigationCapability[] },
  }), [context])
  const { clientState } = useShellServices()
  const { pathname } = useLocation()
  const [open, setOpen] = useState<{ from: StepId; record: boolean } | null>(null)
  const [waiting, setWaiting] = useState<StepId | null>(null)
  const resume = useRef<StepId>('you')
  const welcomeDone = useWelcomeSettled() || guest
  useNoteVisits(identity.who)

  // Done on the server or in this browser closes the gate. Otherwise it opens where they left off,
  // unless they chose "Finish later" earlier in this browser session.
  useEffect(() => {
    let live = true
    void (async () => {
      const server = !guest && clientState ? await clientState.read() : null
      if (!live) return
      const local = readLocalSetup(identity.who)
      if (server?.setupDone === true || local?.done) { setSetupGate({ status: 'closed' }); return }
      setSetupGate({ status: 'open' })
      // The furthest of the two, in the order people see the steps.
      const at = Math.max(...[server?.setupStep ?? 0, local?.step ?? 0].map(slot => sequence.indexOf(stepAt(slot))))
      resume.current = sequence[at]
      if (!safeStorage.session.get(laterKey(identity.who))) setWaiting(sequence[at])
    })()
    return () => { live = false }
  }, [clientState, guest, identity.who])

  useEffect(() => {
    const reopen = (event: Event) => {
      const at = (event as CustomEvent<SetupStart | null>).detail, unfinished = readSetupGate().status === 'open'
      const saved = unfinished ? readLocalSetup(identity.who) : null
      setOpen(current => current ?? { from: at ?? (unfinished ? saved ? stepAt(saved.step) : resume.current : 'you'), record: unfinished && !at })
    }
    window.addEventListener(setupOpenEvent, reopen)
    return () => window.removeEventListener(setupOpenEvent, reopen)
  }, [identity.who])

  const shown = open ?? (waiting && welcomeDone ? { from: waiting, record: true } : null)
  if (!shown) return null
  const home = guest ? '/my-part' : '/'
  return <Wizard identity={identity} from={shown.from} record={shown.record} cameFor={shown.record && !open && pathname !== '/' && pathname !== home ? pathname : null}
    onClose={() => { setOpen(null); setWaiting(null) }} />
}

function Wizard({ identity, from, record, cameFor = null, onClose }: {
  identity: Identity; from: StepId
  /** First run, or picking up an unfinished one: every step is saved. Looking again after finishing saves nothing. */
  record: boolean
  cameFor?: string | null; onClose: () => void
}) {
  const { gateway, clientState } = useShellServices()
  const { who, role, termId } = identity
  const navigate = useNavigate()
  const { pathname } = useLocation()
  const [steps] = useState(() => stepsFor(role))
  const [index, setIndex] = useState(() => Math.max(0, steps.findIndex(id => sequence.indexOf(id) >= sequence.indexOf(from))))
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [busy, setBusy] = useState(false)
  const [ready, setReady] = useState(() => !waits.includes(steps[index]))
  const [cheers, setCheers] = useState(0)
  const [name, setName] = useState(identity.name)
  const [landing, setLanding] = useState<Landing | null>(null)
  const placement = usePlacement(role === 'guest' ? undefined : termId, who)
  const commit = useRef<Commit | null>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<Element | null>(null)
  const headingId = useId()
  const step: StepId = steps[index] ?? 'finish'
  const registerCommit = useCallback((next: Commit | null) => { commit.current = next }, [])

  const save = useCallback((id: StepId, done = false) => {
    if (!record) return
    safeStorage.set(setupKey(who), JSON.stringify({ step: slotOf[id], done } satisfies LocalSetup))
    if (role !== 'guest') void clientState?.recordSetup(done ? { step: slotOf[id], done: true } : { step: slotOf[id] })
  }, [clientState, record, role, who])

  // The step on screen is the saved one, from the very first, so closing the app never starts it over.
  useEffect(() => { save(step) }, [save, step])

  // The demo took the tour's place, so finishing it is what "Finished the tour" means in People and roles.
  const learned = useCallback(() => {
    if (role !== 'guest' && termId) void clientState?.record({ tutorialDone: true, tutorialVersion })
  }, [clientState, role, termId])

  // Focus: remember what had it, lock the page behind, return it on close.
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
  // Each step starts at the top with focus on its heading, so the new content is announced.
  useEffect(() => {
    body.current?.scrollTo(0, 0)
    document.getElementById(headingId)?.focus({ preventScroll: true })
  }, [headingId, step])

  async function go(next: number, skip = false) {
    if (busy || next < 0 || next >= steps.length) return
    if (next > index && !skip && commit.current) {
      setBusy(true)
      const ok = await commit.current()
      setBusy(false)
      if (!ok) return
    }
    setReady(!waits.includes(steps[next]))
    setDirection(next > index ? 'forward' : 'back')
    setIndex(next)
  }

  function later() {
    if (record) safeStorage.session.set(laterKey(who), '1')
    onClose()
  }

  function finish(href: string | null) {
    save('finish', true)
    if (record) setSetupGate({ status: 'closed' })
    onClose()
    if (href && href !== pathname) void navigate(href)
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); later(); return }
    if (event.key !== 'Tab' || !dialog.current) return
    const focusable = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), summary, [tabindex="0"]'))
      .filter(element => element.offsetParent !== null || element === document.activeElement)
    const firstEl = focusable[0], lastEl = focusable[focusable.length - 1]
    if (!firstEl || !lastEl) return
    if (event.shiftKey && (document.activeElement === firstEl || !dialog.current.contains(document.activeElement))) { event.preventDefault(); lastEl.focus() }
    else if (!event.shiftKey && document.activeElement === lastEl) { event.preventDefault(); firstEl.focus() }
  }

  // Something on the step just worked, such as a reminder turned on: the picture ripples.
  const onReady = useCallback((next: boolean) => { setReady(was => { if (next && !was && waits.includes(step)) window.setTimeout(() => setCheers(n => n + 1)); return next }) }, [step])
  const pictures = role === 'guest' ? { ...stepPictures, you: Mic } : stepPictures
  const props = { headingId, registerCommit, onReady }
  const last = step === 'finish', home = role === 'guest' ? '/my-part' : '/'
  return <div className="setup-scrim" role="presentation">
    <div ref={dialog} className="setup-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId} onKeyDown={keys}>
      <header className="setup-head">
        <div className="setup-progress">
          <span className="setup-count" aria-hidden="true">Step <b>{index + 1}</b> of {steps.length}</span>
          <span className="setup-dots" role="progressbar" aria-label="Setup" aria-valuemin={1} aria-valuemax={steps.length} aria-valuenow={index + 1} aria-valuetext={`Step ${index + 1} of ${steps.length}`}
            style={{ ['--p' as string]: (index + 1) / steps.length }} />
        </div>
        {!last ? <button type="button" className="setup-later" onClick={later} aria-keyshortcuts="Escape">{record ? 'Finish later' : 'Close'}</button> : null}
      </header>
      <div className="setup-body" ref={body}>
        {/* One set of dots for the whole setup: they fly from each step's picture into the next. */}
        <DotShape className="setup-picture" picture={pictures[step]} motion={step === 'reminders' ? 'swing' : step === 'install' ? 'float' : 'breathe'} nudge={cheers} />
        <section key={step} className="setup-step" data-direction={direction} aria-labelledby={headingId}>
          {step === 'you' ? <YouStep {...props} api={role === 'guest' ? undefined : gateway?.profile} termId={termId} name={name} role={role} placement={placement} onRenamed={setName} />
            : step === 'reminders' ? <RemindersStep {...props} api={gateway?.notifications} termId={termId} />
              : step === 'install' ? <InstallStep {...props} guest={role === 'guest'} />
                : step === 'finish' ? <FinishStep {...props} name={name} role={role} termId={termId} cameFor={cameFor} onLanding={setLanding} onGo={id => { const at = steps.indexOf(id); if (at >= 0) void go(at) }} />
                  : <DemoStep {...props} part={step} role={role} navigation={identity.navigation} placement={placement} onLearned={learned} />}
        </section>
      </div>
      <footer className="setup-foot">
        {index > 0 ? <button type="button" className="setup-back" disabled={busy} onClick={() => void go(index - 1)} aria-label="Back">
          <ArrowLeft className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        </button> : <span />}
        <span className="setup-foot__end">
          {last ? <>
            {landing && landing.href !== home && !cameFor ? <button type="button" className="setup-skip" onClick={() => finish(home)}>{role === 'guest' ? 'My part' : 'Go to Today'}</button> : null}
            <Button variant="primary" className="setup-next" onClick={() => finish(landing?.href ?? home)}>{landing?.action ?? 'Open the portal'}{landingIcon}</Button>
          </> : <>
            {ready && waits.includes(step) ? null : <button type="button" className="setup-skip" disabled={busy} onClick={() => void go(index + 1, true)}>Skip</button>}
            {ready ? <Button variant="primary" className="setup-next" pending={busy} pendingLabel="Saving…" onClick={() => void go(index + 1)}>{step === 'you' && role !== 'guest' ? 'That is right' : 'Continue'}{landingIcon}</Button> : null}
          </>}
        </span>
      </footer>
    </div>
  </div>
}
