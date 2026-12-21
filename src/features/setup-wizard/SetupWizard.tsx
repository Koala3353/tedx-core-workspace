import { useCallback, useEffect, useId, useRef, useState, useSyncExternalStore, type KeyboardEvent } from 'react'
import { useLocation, useRouteLoaderData } from 'react-router'
import { ArrowLeft, ArrowRight } from 'lucide-react'
import { useShellServices } from '../../app/shellServices'
import { installPlatform, isStandalone } from '../../app/InstallWorkspace'
import { Button, ProgressBar } from '../../components/stage'
import { safeStorage, type ClientStateApi } from '../../lib/clientState'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { ProfileGateway } from '../account/gateway'
import type { NotificationsApi } from '../notifications/api'
import { onTourSettled, tourSettled } from '../tutorial/events'
import { openSetup, readSetupGate, setSetupGate, setupOpenEvent, type SetupGate } from './gate'
import { DoneStep, InstallStep, LookStep, NotificationsStep, ProfileStep, WelcomeStep, type Commit } from './steps'
import './setup-wizard.css'

/**
 * Saved step numbers. The saved step is an index into this list, so a number never changes meaning
 * and new steps are only ever appended. Slot 2 used to be "reminders" and slot 6 "device"; both are
 * now the one Notifications step, so anyone who stopped at either resumes there (and saves slot 2).
 * `sequence` is the order people see them in.
 */
const slots = ['welcome', 'profile', 'notifications', 'look', 'install', 'done', 'notifications'] as const
type StepId = typeof slots[number]
// Notifications first (UX proposal 2026-12): it's the step that matters, and people who stop early should have done it.
// After the tour, setup opens straight at Notifications: the tour already said welcome.
const sequence: readonly StepId[] = ['welcome', 'notifications', 'profile', 'install', 'look', 'done']
/** Same order on iPhone and iPad: Telegram and email work without installing; device alerts point to the Install step after. */
const iosSequence: readonly StepId[] = sequence
const afterTour = slots.indexOf('notifications')

type Local = { step: number; done: boolean }
const localKey = (who: string) => 'tedx-setup:' + who
const laterKey = (who: string) => 'tedx-setup-later:' + who
function readLocal(who: string): Local | null {
  try {
    const value = JSON.parse(safeStorage.get(localKey(who)) ?? 'null') as Local | null
    return value && Number.isSafeInteger(value.step) && typeof value.done === 'boolean' ? value : null
  } catch { return null }
}

type Identity = { who: string; name: string; guest: boolean; termId?: string; committee?: string | null; position?: string | null }

/**
 * First-run setup, shown once per member right after the tour finishes or is skipped. Mounted in the signed-in shell for
 * core members and guests. On the development /preview shell it opens with ?setup=1 and saves
 * nothing.
 */
export function SetupWizard({ preview = false }: { preview?: boolean }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const { search } = useLocation()
  if (preview) return import.meta.env.DEV && new URLSearchParams(search).get('setup') === '1' ? <PreviewWizard key={search} /> : null
  if (!context) return null
  const guest = isGuest(context)
  return <SetupGateKeeper key={context.termId + (guest ? context.guestAccessId : context.memberId)}
    identity={{ who: guest ? 'guest:' + context.guestAccessId : context.memberId, name: context.displayName, guest, termId: context.termId }} />
}

/** Development only: /preview?setup=1 shows the wizard with sample data and saves nothing. */
function PreviewWizard() {
  const [open, setOpen] = useState(true)
  return open ? <Wizard identity={{ who: 'preview', name: 'Sample member', guest: false, committee: 'Sample committee', position: 'Sample position' }}
    preview startAt={0} onClose={() => setOpen(false)} /> : null
}

function SetupGateKeeper({ identity }: { identity: Identity }) {
  const { clientState } = useShellServices()
  const [open, setOpen] = useState<{ startAt: number; reopened: SetupGate | null } | null>(null)
  const [waiting, setWaiting] = useState<number | null>(null)
  const [info, setInfo] = useState<{ committee?: string | null; position?: string | null }>({})
  // Members see the tour first. Guests have no tour, so their setup opens straight away.
  const tourDone = useSyncExternalStore(onTourSettled, tourSettled) || identity.guest

  // Done on the server or in this browser closes the gate; otherwise open where they left off,
  // unless they chose "Finish later" earlier in this browser session.
  useEffect(() => {
    let live = true
    void (async () => {
      const server = !identity.guest && clientState ? await clientState.read() : null
      if (!live) return
      if (server) setInfo({ committee: server.committee, position: server.position })
      const local = readLocal(identity.who)
      const done = server?.setupDone === true || !!local?.done
      if (done) { setSetupGate({ status: 'closed' }); return }
      setSetupGate({ status: 'open' })
      if (safeStorage.session.get(laterKey(identity.who))) return
      const saved = Math.max(server?.setupStep ?? 0, local?.step ?? 0)
      // Never started: skip the welcome (the tour just gave it) and open at Notifications. Guests have no tour or Notifications step.
      setWaiting(saved === 0 && !identity.guest ? afterTour : saved)
    })()
    return () => { live = false }
  }, [clientState, identity.guest, identity.who])

  useEffect(() => {
    const reopen = () => setOpen(current => current ?? { startAt: 0, reopened: readSetupGate() })
    window.addEventListener(setupOpenEvent, reopen)
    return () => window.removeEventListener(setupOpenEvent, reopen)
  }, [])

  // First run opens once the tour is finished, skipped or not needed.
  const shown = open ?? (waiting !== null && tourDone ? { startAt: waiting, reopened: null } : null)
  if (!shown) return null
  return <Wizard identity={{ ...identity, ...info }} startAt={shown.startAt} clientState={identity.guest ? undefined : clientState}
    onClose={reason => {
      // "Finish later" after "Set up again" puts things back as they were.
      if (reason === 'later' && shown.reopened?.status === 'closed') setSetupGate(shown.reopened)
      setOpen(null)
      setWaiting(null)
    }} />
}

function Wizard({ identity, startAt, preview = false, clientState, onClose }: {
  identity: Identity; startAt: number; preview?: boolean; clientState?: ClientStateApi; onClose: (reason: 'later' | 'done') => void
}) {
  const { gateway } = useShellServices()
  const live = !preview
  const profile: ProfileGateway | undefined = live && !identity.guest ? gateway?.profile : undefined
  const notifications: NotificationsApi | undefined = live && !identity.guest ? gateway?.notifications : undefined
  const [order] = useState(() => installPlatform(false) === 'ios' ? iosSequence : sequence)
  const steps = order.filter(id => !(identity.guest && (id === 'profile' || id === 'notifications')) && !(id === 'install' && isStandalone()))
  const resume = order.indexOf(slots[Math.min(Math.max(startAt, 0), slots.length - 1)])
  const first = Math.max(0, steps.findIndex(id => order.indexOf(id) >= resume))
  const [index, setIndex] = useState(first)
  const [direction, setDirection] = useState<'forward' | 'back'>('forward')
  const [busy, setBusy] = useState(false)
  const commit = useRef<Commit | null>(null)
  const dialog = useRef<HTMLDivElement>(null)
  const returnFocus = useRef<Element | null>(null)
  const headingId = useId()
  const step: StepId = steps[index] ?? 'done'
  const registerCommit = useCallback((next: Commit | null) => { commit.current = next }, [])

  const save = useCallback((stepId: StepId, done = false) => {
    if (preview) return
    const position = slots.indexOf(stepId)
    safeStorage.set(localKey(identity.who), JSON.stringify({ step: position, done } satisfies Local))
    void clientState?.recordSetup(done ? { step: position, done: true } : { step: position })
  }, [clientState, identity.who, preview])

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
  // Each step moves focus to its heading so the new content is announced.
  useEffect(() => { document.getElementById(headingId)?.focus({ preventScroll: true }) }, [headingId, step])

  async function go(next: number) {
    if (busy || next < 0 || next >= steps.length) return
    if (next > index && commit.current) {
      setBusy(true)
      const ok = await commit.current()
      setBusy(false)
      if (!ok) return
    }
    setDirection(next > index ? 'forward' : 'back')
    setIndex(next)
    if (steps[next]) save(steps[next])
  }

  function later() {
    save(step)
    if (!preview) safeStorage.session.set(laterKey(identity.who), '1')
    onClose('later')
  }

  function finish() {
    save('done', true)
    if (!preview) setSetupGate({ status: 'closed' })
    onClose('done')
  }

  function keys(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); later(); return }
    if (event.key !== 'Tab' || !dialog.current) return
    const focusable = Array.from(dialog.current.querySelectorAll<HTMLElement>('button:not(:disabled), a[href], input:not(:disabled), [tabindex="0"]'))
      .filter(element => element.offsetParent !== null || element === document.activeElement)
    const firstEl = focusable[0], lastEl = focusable[focusable.length - 1]
    if (!firstEl || !lastEl) return
    if (event.shiftKey && (document.activeElement === firstEl || !dialog.current.contains(document.activeElement))) { event.preventDefault(); lastEl.focus() }
    else if (!event.shiftKey && document.activeElement === lastEl) { event.preventDefault(); firstEl.focus() }
  }

  const props = { headingId, registerCommit }
  const last = step === 'done'
  return <div className="setup-scrim" role="presentation">
    <div ref={dialog} className="setup-dialog" role="dialog" aria-modal="true" aria-labelledby={headingId} onKeyDown={keys}>
      <header className="setup-head">
        <div className="setup-progress">
          <span className="setup-count" aria-hidden="true">Step <b>{index + 1}</b> of {steps.length}</span>
          <ProgressBar value={index + 1} max={steps.length} tone="ink" label={`Step ${index + 1} of ${steps.length}`} />
        </div>
        {!last ? <button type="button" className="setup-later" onClick={later} aria-keyshortcuts="Escape">Finish later</button> : null}
      </header>
      <div className="setup-body">
        <section key={step} className="setup-step" data-direction={direction} aria-labelledby={headingId}>
          {step === 'welcome' ? <WelcomeStep {...props} name={identity.name} committee={identity.committee} position={identity.position} guest={identity.guest} />
            : step === 'profile' ? <ProfileStep {...props} api={profile} termId={identity.termId} />
              : step === 'notifications' ? <NotificationsStep {...props} api={notifications} termId={identity.termId} />
                : step === 'look' ? <LookStep {...props} />
                  : step === 'install' ? <InstallStep {...props} />
                    : <DoneStep {...props} guest={identity.guest} api={notifications} termId={identity.termId}
                      goTo={id => { const target = steps.indexOf(id as StepId); if (target >= 0) { setDirection('back'); setIndex(target); save(steps[target]) } }} />}
        </section>
      </div>
      <footer className={`setup-foot${last ? ' setup-foot--final' : ''}`}>
        {index > 0 ? <button type="button" className="setup-back" disabled={busy} onClick={() => void go(index - 1)} aria-label="Back">
          <ArrowLeft className="icon" size={20} strokeWidth={1.75} aria-hidden="true" />
        </button> : <span />}
        <span className="setup-foot__end">
          {last ? <Button className="button setup-next" onClick={finish}>Open the workspace</Button>
            : <>
              {index > 0 ? <button type="button" className="setup-skip" disabled={busy} onClick={() => { commit.current = null; void go(index + 1) }}>{step === 'notifications' ? 'Skip for now' : 'Skip'}</button> : null}
              <Button className="button setup-next" variant="primary" pending={busy} pendingLabel="Saving…" onClick={() => void go(index + 1)}>
                {index === 0 ? 'Get started' : 'Continue'}<ArrowRight className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />
              </Button>
            </>}
        </span>
      </footer>
    </div>
  </div>
}

/** "Set up again" for the Account page. Reopens the wizard from the first step. */
export function SetupAgainButton({ className = 'button button--secondary' }: { className?: string }) {
  return <button className={className} type="button" onClick={openSetup}>Set up again</button>
}
