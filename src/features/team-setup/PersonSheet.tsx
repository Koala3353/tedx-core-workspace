import { useState } from 'react'
import { BellRing, KeyRound, Send, Shuffle, UserX } from 'lucide-react'
import { Avatar, Button, Row, RowList, Sheet, StatusPill, confirmSheet } from '../../components/stage'
import { timeAgo } from '../../lib/format'
import type { NudgeKind, Position, RemovalPreview, RemoveResult, TeamPerson, TeamSetupApi } from './api'
import { ChangePosition } from './PositionPicker'
import { nudgeKinds, nudgeLabels, nudgeOpen, tutorialLabel, waveLabels } from './model'
import { RemovalSummary, firstName, removalBlockers, removalFailureText } from './removal'

/** The first setup step this person still has to do, as a pill. "All set" when there is none. */
export function setupPills(p: TeamPerson) {
  const pills: { key: string; state: string; label: string; tone?: 'warn' | 'info' | 'neutral' }[] = []
  if (!p.signedIn) pills.push({ key: 'sign', state: 'not_started', label: 'Not signed in', tone: 'warn' })
  else {
    if (!p.installed) pills.push({ key: 'install', state: 'not_started', label: 'Not installed' })
    if (!p.tutorialDone) pills.push({ key: 'tour', state: p.tutorialStep > 0 ? 'in_progress' : 'not_started', label: `Tour ${tutorialLabel(p).toLowerCase()}` })
    if (!p.remindersOn) pills.push({ key: 'rem', state: 'not_started', label: 'Reminders off' })
  }
  return pills
}

/** Their position without the committee name it repeats: "Logistics head" in Logistics reads "Head". */
export function shortPosition(p: TeamPerson): string {
  if (!p.position) return p.committee ? 'Member' : 'No position'
  const c = p.committee?.trim()
  if (c && p.position.toLowerCase().startsWith(c.toLowerCase() + ' ')) {
    const rest = p.position.slice(c.length + 1)
    return rest.charAt(0).toUpperCase() + rest.slice(1)
  }
  return p.position
}

export function positionLine(p: TeamPerson, withCommittee = true) {
  return [withCommittee ? p.committee ?? 'No committee yet' : null, shortPosition(p), p.wave ? waveLabels[p.wave] : null].filter(Boolean).join(' · ')
}

type Caps = { placements: boolean; access: boolean }

/**
 * Everything an admin does to one person: setup state, position, where to move their committee or
 * change access, nudges, and Remove from the team (previewRemoval, a plain summary, then removeMember).
 */
export function PersonSheet({ person: p, open, api, termId, positions, caps, onClose, onPositionChanged, sendNudge, onRemoved }: {
  person: TeamPerson; open: boolean; api?: TeamSetupApi; termId: string; positions: Position[]; caps: Caps
  onClose: () => void; onPositionChanged: (message: string) => void
  sendNudge: (kind: NudgeKind) => Promise<string | null>
  onRemoved: (preview: RemovalPreview, result: RemoveResult) => void
}) {
  const [busy, setBusy] = useState<'' | 'checking' | 'removing'>('')
  const [blocked, setBlocked] = useState<{ id: string; lines: string[] } | null>(null)
  const [nudgeError, setNudgeError] = useState('')
  const first = firstName(p.name)
  const nudges = nudgeKinds.filter(kind => nudgeOpen[kind](p))
  const lines = blocked?.id === p.membershipId ? blocked.lines : null

  function startRemove() {
    if (!api || busy) return
    void (async () => {
      setBusy('checking'); setBlocked(null)
      const preview = await api.previewRemoval(termId, p.membershipId)
      if (!preview.ok) { setBusy(''); setBlocked({ id: p.membershipId, lines: [removalFailureText[preview.reason]] }); return }
      const reasons = removalBlockers(preview.value)
      if (reasons.length) { setBusy(''); setBlocked({ id: p.membershipId, lines: reasons }); return }
      setBusy('')
      const ok = await confirmSheet({
        title: `Remove ${preview.value.name}?`, body: <RemovalSummary preview={preview.value} />,
        confirmLabel: `Remove ${first}`, cancelLabel: `Keep ${first}`, tone: 'danger',
      })
      if (!ok) return
      setBusy('removing')
      const result = await api.removeMember(termId, p.membershipId, preview.value.version, null, crypto.randomUUID())
      setBusy('')
      if (!result.ok) { setBlocked({ id: p.membershipId, lines: [removalFailureText[result.reason]] }); return }
      onRemoved(preview.value, result.value)
    })()
  }

  async function nudge(kind: NudgeKind): Promise<boolean> {
    setNudgeError('')
    const error = await sendNudge(kind)
    if (error) { setNudgeError(error); return false }
    return true
  }

  return <Sheet open={open} onClose={onClose} title={p.name} className="ts-sheet ts-person">
    <div className="ts-person__head">
      <Avatar name={p.name} size="lg" />
      <div className="ts-person__id">
        <p className="ts-person__line">{positionLine(p)}</p>
        <p className="ts-person__mail">{p.email}</p>
      </div>
    </div>

    <RowList plain label="Setup">
      <Row title="Signed in" chevron={false} value={p.signedIn ? <StatusPill state="done" label={p.lastSignInAt ? `Yes, ${timeAgo(p.lastSignInAt)}` : 'Yes'} /> : <StatusPill state="not_started" tone="warn" label={p.invitedAt ? `Not yet, invited ${timeAgo(p.invitedAt)}` : 'Not yet'} />} />
      <Row title="App installed" chevron={false} value={p.installed ? <StatusPill state="done" label="Yes" /> : <StatusPill state="not_started" label="No" />} />
      <Row title="Tour" chevron={false} value={<><StatusPill state={p.tutorialDone ? 'done' : p.tutorialStep > 0 ? 'in_progress' : 'not_started'} label={tutorialLabel(p)} /></>} />
      <Row title="Reminders" chevron={false} value={p.remindersOn ? <StatusPill state="done" label="On" /> : <StatusPill state="not_started" label="Off" />} />
      <Row title="Telegram" chevron={false} value={p.telegramLinked ? <StatusPill state="done" label="Linked" /> : <StatusPill state="not_started" label="Not linked" />} />
      <Row title="Team calendar" chevron={false} value={p.calendarAdded ? <StatusPill state="done" label="Added" /> : <StatusPill state="not_started" label="Not added" />} />
      <Row title="Last active" chevron={false} value={p.lastActiveAt ? <time dateTime={p.lastActiveAt}>{timeAgo(p.lastActiveAt)}</time> : 'Never opened'} />
    </RowList>

    {nudges.length ? <section className="ts-psec" aria-labelledby="ts-ps-nudge">
      <h3 id="ts-ps-nudge" className="ts-psec__title">Nudge</h3>
      <div className="ts-stack">
        {nudges.map(kind => <Button key={kind} block variant="secondary" icon={kind === 'sign_in' ? <Send /> : <BellRing />}
          pendingLabel="Sending…" successLabel={kind === 'sign_in' ? 'Invite sent' : 'Nudged'} onClick={() => nudge(kind)}>{nudgeLabels[kind].single}</Button>)}
      </div>
      {nudgeError ? <p className="field-error" role="alert">{nudgeError}</p> : <p className="ts-hint">They see a note in the app and get an email. One nudge of each kind a day.</p>}
    </section> : null}

    <section className="ts-psec" aria-labelledby="ts-ps-position">
      <h3 id="ts-ps-position" className="ts-psec__title">Position</h3>
      {api ? <ChangePosition key={p.membershipId + (p.positionCode ?? '')} api={api} termId={termId} person={p} positions={positions} onChanged={onPositionChanged} hideLabel /> : null}
      <p className="ts-hint">A committee position also puts them in that committee.</p>
    </section>

    {caps.placements || caps.access ? <RowList title="Committee and access" headingLevel={3} plain>
      {caps.placements ? <Row icon={<Shuffle />} title="Move to another committee" meta="Change their placement in Admin" to="/admin?view=placements" /> : null}
      {caps.access ? <Row icon={<KeyRound />} title="Change their role" meta="Roles and access: what they can see and do" to="/admin/access" /> : null}
    </RowList> : null}

    {api ? <section className="ts-psec ts-psec--end" aria-labelledby="ts-ps-remove">
      <h3 id="ts-ps-remove" className="visually-hidden">Remove</h3>
      <Button variant="danger" icon={<UserX />} pending={busy !== ''} pendingLabel={busy === 'removing' ? 'Removing…' : 'Checking…'} onClick={startRemove}>Remove from the team</Button>
      {lines ? <div className="ts-blocked" role="alert">
        <p className="ts-blocked__title">{first} can't be removed yet</p>
        <ul>{lines.map(line => <li key={line}>{line}</li>)}</ul>
      </div> : <p className="ts-hint">Ends their membership for this term. Their history stays, and you can undo it.</p>}
    </section> : null}
  </Sheet>
}
