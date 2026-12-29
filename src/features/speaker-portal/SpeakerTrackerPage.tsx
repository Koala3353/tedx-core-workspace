import { ViewActions } from '../../app/views/ViewPage'
import { useEffect, useId, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { followRead } from '../../lib/readCache'
import { Link, useRouteLoaderData } from 'react-router'
import { Copy, Link2, Pencil, Plus, UserPlus } from 'lucide-react'
import { Avatar, Button, Card, Checkbox, SelectField, Sheet, StatusPill, TextField, confirmSheet, prefersReducedMotion, toast } from '../../components/stage'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { manilaToday, relativeDue } from '../../lib/format'
import type { CommandResult } from '../../lib/commands'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { Requirement, RequirementKind, RequirementStatus, SpeakerPortalApi, SpeakerTracker, TrackedSpeaker } from './api'
import { invitationLabels, requirementKinds, requirementStatusLabel } from './labels'
import { EventHead, IconButton, SectionCard, StatTiles } from './event-ui'
import './speaker-portal.css'
import { EmptyStage, NotSwitchedOn } from '../../components/illustrations'

type Load = { state: 'loading' } | { state: 'ready'; data: SpeakerTracker } | { state: 'missing' } | { state: 'error' }

const description = 'Who\'s speaking, what they\'ve sent, and what\'s still missing.'

/** Talent Management view of every speaker and what they still owe. Route "/speakers". */
export function SpeakerTrackerPage({ api }: { api?: SpeakerPortalApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  if (!api) return <div className="speaker-page speaker-page--wide ev-page"><EventHead title="Speakers" description={description} />
    <EmptyState illustration={<NotSwitchedOn />} title="Speaker tracking isn't switched on yet" description="Ask WebDev to finish setting it up. Until then, keep the speaker list where Talent Management already tracks it." /></div>
  return <TrackerContent key={context.termId} api={api} termId={context.termId} />
}

const isLateItem = (r: Requirement, today: string) => r.status !== 'done' && r.status !== 'submitted' && r.dueOn !== null && r.dueOn < today

function TrackerContent({ api, termId }: { api: SpeakerPortalApi; termId: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [revision, setRevision] = useState(0)
  const [adding, setAdding] = useState(false)
  useEffect(() => {
    return followRead('speakers.tracker', [termId], () => api.readTracker(termId), data => setLoad(data ? { state: 'ready', data } : { state: 'missing' }), () => setLoad({ state: 'error' }), revision)
  }, [api, termId, revision])
  const refresh = () => setRevision(v => v + 1)

  if (load.state === 'loading') return <div className="speaker-page speaker-page--wide ev-page"><EventHead title="Speakers" description={description} /><LoadingState title="Loading speakers" /></div>
  if (load.state === 'missing') return <div className="speaker-page speaker-page--wide ev-page"><EventHead title="Speakers" description={description} />
    <EmptyState illustration={<NotSwitchedOn />} title="Speaker tracking isn't switched on yet" description="Ask WebDev to apply the speaker update. Until then, keep the speaker list where Talent Management already tracks it." /></div>
  if (load.state === 'error') return <div className="speaker-page speaker-page--wide ev-page"><EventHead title="Speakers" description={description} />
    <ErrorState title="Couldn't load speakers" description="Only Talent Management and admins can see this list. If you're one of them, try again."
      action={<Button variant="secondary" onClick={refresh}>Try again</Button>} /></div>

  const { data } = load
  const today = manilaToday()
  const all = data.speakers.flatMap(s => s.requirements)
  const toCheck = all.filter(r => r.status === 'submitted').length
  const late = all.filter(r => isLateItem(r, today)).length
  return <div className="speaker-page speaker-page--wide ev-page">
    <EventHead title="Speakers" description={description}
      actions={data.canManage ? <ViewActions>
        <Link className="button button--secondary" to="/speakers?view=guests"><UserPlus className="icon" size={18} strokeWidth={1.75} aria-hidden="true" />Invite a speaker</Link>
        <Button icon={<Plus />} onClick={() => setAdding(true)}>Add speaker</Button>
      </ViewActions> : undefined} />
    {data.speakers.length ? <StatTiles items={[
      { label: 'Speakers', value: data.speakers.length },
      { label: 'Sent, waiting for your check', value: toCheck, tone: toCheck ? 'warn' : undefined },
      { label: 'Late', value: late, tone: late ? 'accent' : undefined },
    ]} /> : null}
    {!data.speakers.length ? <EmptyState illustration={<EmptyStage />} title="No speakers yet"
      description={data.canManage ? 'Add each confirmed speaker with their talk topic and contact number, and assign them to someone on the team. Each speaker gets a checklist (bio, headshot, outline, script, slides, rehearsal RSVP) with dates before the event. Add their email when you want to invite them to their own speaker page.'
        : 'Talent Management heads add speakers here. Each speaker gets a checklist with due dates.'}
      action={data.canManage ? <Button variant="secondary" icon={<Plus />} onClick={() => setAdding(true)}>Add speaker</Button> : undefined} />
      : <>
        <Glance speakers={data.speakers} today={today} />
        {data.speakers.map(speaker => <SpeakerBlock key={speaker.id} api={api} termId={termId} speaker={speaker} data={data} today={today} onChanged={refresh} />)}
      </>}
    <p className="speaker-muted speaker-footnote">Speakers sign in with the invite link from the guest page and land on My part. Invite links can only be copied right after you create them there.</p>
    <Sheet open={adding} onClose={() => setAdding(false)} title="Add a speaker" description="They start with the usual checklist of bio, headshot, outline, script draft, slides and rehearsal RSVP, and you can change any item after.">
      {adding ? <SpeakerForm api={api} termId={termId} data={data} onDone={saved => { setAdding(false); if (saved) { refresh(); toast('Speaker added') } }} /> : null}
    </Sheet>
  </div>
}

/** One colour per assigned member, so each person's speakers are easy to spot. Same member, same colour, everywhere. */
const assigneePalette = ['#2563eb', '#16a34a', '#d97706', '#9333ea', '#0891b2', '#db2777', '#65a30d', '#ea580c']
export function assigneeColour(membershipId: string): string {
  let h = 0
  for (const c of membershipId) h = (h * 31 + c.charCodeAt(0)) >>> 0
  return assigneePalette[h % assigneePalette.length]
}
function assigneeStyle(contact: TrackedSpeaker['contact']): CSSProperties | undefined {
  return contact ? { '--assignee': assigneeColour(contact.membershipId) } as CSSProperties : undefined
}
export function AssigneeChips({ assignees }: { assignees: TrackedSpeaker['assignees'] }) {
  if (!assignees.length) return <AssigneeChip contact={null} />
  return <span className="assignee-chips">{assignees.map(a => <AssigneeChip key={a.membershipId} contact={a} />)}</span>
}
export function AssigneeChip({ contact }: { contact: TrackedSpeaker['contact'] }) {
  if (!contact) return <span className="speaker-muted">Not assigned</span>
  return <span className="assignee-chip" style={assigneeStyle(contact)}><span className="assignee-chip__dot" aria-hidden="true" />{contact.name}</span>
}

const columns: RequirementKind[] = ['bio', 'headshot', 'outline', 'script', 'slides', 'rehearsal_rsvp']
const kindLabel = (kind: RequirementKind) => requirementKinds.find(k => k.kind === kind)!.label

function jumpTo(id: string) {
  const block = document.getElementById('speaker-' + id)
  if (!block) return
  block.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' })
  document.getElementById('speaker-name-' + id)?.focus({ preventScroll: true })
}

/** Speakers by checklist item, for a quick scan. One lit row per speaker; the cells wrap on phones. */
function Glance({ speakers, today }: { speakers: TrackedSpeaker[]; today: string }) {
  return <SectionCard title="At a glance" count={speakers.length} className="speaker-glance-card">
    <ul className="speaker-glance">
      {speakers.map(speaker => {
        const done = speaker.requirements.filter(r => r.status === 'done').length
        return <li key={speaker.id} className="speaker-glance__row" style={assigneeStyle(speaker.contact)}>
          <button type="button" className="speaker-glance__who press" onClick={() => jumpTo(speaker.id)} aria-label={`Go to ${speaker.name}, ${done} of ${speaker.requirements.length} done`}>
            <Avatar name={speaker.name} size="sm" />
            <span className="speaker-glance__name">{speaker.name}<span className="speaker-glance__sub tnum">{done} of {speaker.requirements.length} done{speaker.assignees.length ? ' · ' + speaker.assignees.map(a => a.name).join(', ') : ''}</span></span>
          </button>
          <ul className="speaker-glance__cells" aria-label={`${speaker.name}'s checklist`}>
            {columns.map(kind => {
              const items = speaker.requirements.filter(r => r.kind === kind)
              const worst = items.find(r => r.status !== 'done') ?? items[0]
              const late = worst ? isLateItem(worst, today) : false
              return <li key={kind}>
                <span className="speaker-glance__k">{kindLabel(kind)}</span>
                {!worst ? <span className="speaker-glance__none">Not asked</span>
                  : <StatusPill state={late ? 'overdue' : worst.status} label={late ? 'Late' : requirementStatusLabel(worst.status, 'team')} />}
              </li>
            })}
          </ul>
        </li>
      })}
    </ul>
  </SectionCard>
}

function useRequest() {
  const ref = useRef<{ key: string; id: string } | null>(null)
  return (key: string) => {
    if (ref.current?.key !== key) ref.current = { key, id: crypto.randomUUID() }
    return { id: ref.current.id, clear: () => { ref.current = null } }
  }
}

function failure(result: CommandResult<unknown>): string {
  if (result.ok) return ''
  if (result.error.kind === 'stale_version') return 'Someone else just changed this. Refresh to see the latest.'
  if (result.error.kind === 'conflict') return 'A speaker with this email is already on the list.'
  if (result.error.kind === 'permission_denied') return 'Only Talent Management heads and admins can change this.'
  if (result.error.kind === 'validation_failed') return 'Check the fields, because links must start with https://.'
  return 'Couldn\'t save. Check your connection and try again.'
}

function SpeakerForm({ api, termId, data, speaker, onDone }: { api: SpeakerPortalApi; termId: string; data: SpeakerTracker; speaker?: TrackedSpeaker; onDone: (saved: boolean) => void }) {
  const id = useId()
  const [email, setEmail] = useState(speaker?.email ?? '')
  const [phone, setPhone] = useState(speaker?.phone ?? '')
  const [name, setName] = useState(speaker?.name ?? '')
  const [talk, setTalk] = useState(speaker?.talkTitle ?? '')
  // Assigned members in the order they were ticked; the first is the speaker's main contact.
  const [assigned, setAssigned] = useState<string[]>(() => speaker?.assignees.map(a => a.membershipId) ?? [])
  const toggle = (id: string, on: boolean) => setAssigned(list => on ? (list.includes(id) || list.length >= 5 ? list : [...list, id]) : list.filter(x => x !== id))
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [missing, setMissing] = useState<{ name?: boolean; email?: boolean; phone?: boolean }>({})
  const request = useRequest()
  async function save(event: FormEvent) {
    event.preventDefault()
    const gaps = { name: !name.trim(), email: !!email.trim() && !/^\S+@\S+\.\S+$/.test(email.trim()), phone: !!phone.trim() && !/^[0-9+() .-]{7,30}$/.test(phone.trim()) }
    setMissing(gaps)
    if (gaps.name || gaps.email || gaps.phone) { document.getElementById(id + (gaps.name ? '-name' : gaps.email ? '-email' : '-phone'))?.focus(); return }
    const values = { email: email.trim() || null, phone: phone.trim() || null, name: name.trim(), talkTitle: talk.trim() || null, contactMembershipIds: assigned }
    const r = request(JSON.stringify([speaker?.id, speaker?.version, values]))
    setBusy(true); setError('')
    const result = await api.saveSpeaker(termId, speaker ?? null, values, r.id)
    setBusy(false)
    if (result.ok) { r.clear(); onDone(true) } else setError(failure(result))
  }
  return <form className="speaker-form speaker-form--sheet" onSubmit={event => void save(event)} noValidate>
    <TextField placeholder="Example: Maria Santos" id={id + '-name'} label="Name" required maxLength={200} value={name} error={missing.name ? 'Enter the speaker\'s name.' : undefined} onChange={e => setName(e.target.value)} />
    <TextField placeholder="Example: Why small towns need libraries" id={id + '-talk'} label="Talk topic" maxLength={240} value={talk} onChange={e => setTalk(e.target.value)} />
    <TextField placeholder="Example: 0917 123 4567" id={id + '-phone'} label="Contact number" hint="Only Talent Management and PMs can see this." type="tel" inputMode="tel" maxLength={30} autoComplete="off" value={phone}
      error={missing.phone ? 'Use digits, spaces and + ( ) - only, like +63 917 123 4567.' : undefined} onChange={e => setPhone(e.target.value)} />
    <TextField placeholder="Example: maria.santos@gmail.com" id={id + '-email'} label="Email (optional)" hint="You'll need this later to invite them to their speaker page." type="email" maxLength={254} autoComplete="off" value={email}
      error={missing.email ? 'Enter an email like name@example.com.' : undefined} onChange={e => setEmail(e.target.value)} />
    <fieldset className="speaker-assign">
      <legend>Assigned to</legend>
      <p className="speaker-muted">Tick everyone handling this speaker, up to 5. The first one you tick is their main contact.</p>
      {data.contacts.length ? data.contacts.map(c => <Checkbox key={c.membershipId} checked={assigned.includes(c.membershipId)} onChange={e => toggle(c.membershipId, e.target.checked)}
        disabled={!assigned.includes(c.membershipId) && assigned.length >= 5}
        label={<>{c.name}{assigned[0] === c.membershipId ? <span className="speaker-muted"> (main contact)</span> : null}</>} />)
        : <p className="speaker-muted">No Talent Management members to assign yet.</p>}
    </fieldset>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="speaker-form__actions">
      <Button type="submit" block pending={busy} pendingLabel="Saving…">{speaker ? 'Save speaker' : 'Add speaker'}</Button>
      <Button type="button" block variant="quiet" disabled={busy} onClick={() => onDone(false)}>Cancel</Button>
    </div>
  </form>
}

function SpeakerBlock({ api, termId, speaker, data, today, onChanged }: { api: SpeakerPortalApi; termId: string; speaker: TrackedSpeaker; data: SpeakerTracker; today: string; onChanged: () => void }) {
  const [editing, setEditing] = useState(false)
  const [adding, setAdding] = useState(false)
  const [item, setItem] = useState<Requirement | null>(null)
  const [notice, setNotice] = useState('')
  const request = useRequest()
  const done = speaker.requirements.filter(r => r.status === 'done').length
  const invite = speaker.invitation ? invitationLabels[speaker.invitation.state] : { state: 'not_started', label: 'Not invited yet' }
  async function remove() {
    if (!await confirmSheet({ title: `Remove ${speaker.name}?`, body: `${speaker.name} leaves the speaker list. Their checklist is kept in the records but hidden.`, confirmLabel: `Remove ${speaker.name}`, cancelLabel: 'Cancel', tone: 'danger' })) return
    const values = { email: speaker.email, phone: speaker.phone, name: speaker.name, talkTitle: speaker.talkTitle, contactMembershipIds: speaker.assignees.map(a => a.membershipId), archived: true }
    const r = request(JSON.stringify(['archive', speaker.id, speaker.version]))
    const result = await api.saveSpeaker(termId, speaker, values, r.id)
    if (result.ok) { r.clear(); onChanged(); toast(`Removed ${speaker.name}`) } else { setNotice(failure(result)); toast(failure(result), { tone: 'error' }) }
  }
  async function copyEmail() {
    if (!speaker.email) return
    try { await navigator.clipboard.writeText(speaker.email); toast('Email copied. Now paste it on the guest page to create their invite link.'); setNotice('') }
    catch { setNotice('Select the email and copy it.') }
  }
  return <Card as="section" className="speaker-block" id={'speaker-' + speaker.id} aria-labelledby={'speaker-name-' + speaker.id} style={assigneeStyle(speaker.contact)}>
    <header className="speaker-block__head">
      <Avatar name={speaker.name} size="lg" />
      <div className="speaker-block__who">
        <h2 id={'speaker-name-' + speaker.id} tabIndex={-1}>{speaker.name}</h2>
        <p className="speaker-muted">{speaker.talkTitle ?? 'Talk title not set'} · <span className="tnum">{done} of {speaker.requirements.length} done</span></p>
        <p className="speaker-block__facts">
          <StatusPill state={invite.state} label={invite.label} />
          {speaker.phone ? <a className="speaker-selectable" href={'tel:' + speaker.phone.replace(/[^0-9+]/g, '')}>{speaker.phone}</a> : null}
          {speaker.email ? <span className="speaker-selectable">{speaker.email}</span> : <span className="speaker-muted">No email yet</span>}
          <AssigneeChips assignees={speaker.assignees} />
        </p>
      </div>
      {data.canManage ? <IconButton className="speaker-block__edit" label={`Edit ${speaker.name}`} icon={<Pencil />} onClick={() => setEditing(true)} /> : null}
    </header>
    <div className="speaker-block__actions">
      {speaker.email ? <Button variant="secondary" size="sm" icon={<Copy />} onClick={() => void copyEmail()}>Copy email</Button> : null}
      {data.canManage && speaker.email ? <Link className="button button--secondary button--sm" to="/speakers?view=guests"><Link2 className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Get invite link</Link> : null}
    </div>
    {notice ? <p className="speaker-muted" role="status">{notice}</p> : null}
    <ul className="speaker-list">{speaker.requirements.map(r => <RequirementRow key={r.id + ':' + r.version} item={r} canManage={data.canManage} today={today} onEdit={() => setItem(r)} />)}</ul>
    {data.canManage ? <div className="speaker-block__foot">
      <Button variant="secondary" size="sm" icon={<Plus />} onClick={() => setAdding(true)}>Add item</Button>
      <Button variant="danger" size="sm" onClick={() => void remove()}>Remove speaker</Button>
    </div> : null}
    <Sheet open={editing} onClose={() => setEditing(false)} title={`Edit ${speaker.name}`}>
      {editing ? <SpeakerForm api={api} termId={termId} data={data} speaker={speaker} onDone={saved => { setEditing(false); if (saved) { onChanged(); toast('Speaker saved') } }} /> : null}
    </Sheet>
    <Sheet open={adding} onClose={() => setAdding(false)} title={`Add an item for ${speaker.name}`} description="The speaker sees it on My part with its due date.">
      {adding ? <RequirementForm api={api} termId={termId} speakerId={speaker.id} onDone={saved => { setAdding(false); if (saved) { onChanged(); toast('Item added') } }} /> : null}
    </Sheet>
    <Sheet open={!!item} onClose={() => setItem(null)} title={item ? item.label : ''} description={`${speaker.name}'s checklist`}>
      {item ? <RequirementEditor key={item.id + ':' + item.version} api={api} termId={termId} item={item} onDone={message => { setItem(null); if (message) { onChanged(); toast(message) } }} /> : null}
    </Sheet>
  </Card>
}

function RequirementRow({ item, canManage, today, onEdit }: { item: Requirement; canManage: boolean; today: string; onEdit: () => void }) {
  const late = isLateItem(item, today)
  return <li className="speaker-row" data-done={item.status === 'done' || undefined}>
    <div className="speaker-row__line">
      <div className="speaker-row__text">
        <span className="speaker-row__title">{item.label}</span>
        <span className={`speaker-row__meta${late ? ' speaker-row__late' : ''}`}>{item.status === 'done' ? 'Done' : relativeDue({ dueOn: item.dueOn })}</span>
      </div>
      <StatusPill state={late ? 'overdue' : item.status} label={late ? 'Late' : requirementStatusLabel(item.status, 'team')} />
      {canManage ? <IconButton label={`Edit ${item.label}`} icon={<Pencil />} onClick={onEdit} /> : null}
    </div>
    {item.linkUrl ? <a className="speaker-row__link press" href={item.linkUrl} target="_blank" rel="noreferrer noopener"><Link2 aria-hidden="true" />Open what they sent</a> : null}
    {item.guestNote ? <p className="speaker-row__note">From the speaker: {item.guestNote}</p> : null}
    {item.note ? <p className="speaker-row__note">Note to the speaker: {item.note}</p> : null}
  </li>
}

function RequirementEditor({ api, termId, item, onDone }: { api: SpeakerPortalApi; termId: string; item: Requirement; onDone: (message?: string) => void }) {
  const id = useId()
  const [status, setStatus] = useState<RequirementStatus>(item.status)
  const [due, setDue] = useState(item.dueOn ?? '')
  const [note, setNote] = useState(item.note ?? '')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const request = useRequest()
  const dirty = status !== item.status || due !== (item.dueOn ?? '') || note !== (item.note ?? '')
  async function save(archived = false): Promise<boolean> {
    const values = { kind: item.kind, label: item.label, dueOn: due || null, status, linkUrl: item.linkUrl, note: note.trim() || null, ...(archived ? { archived: true } : {}) }
    const r = request(JSON.stringify([item.id, item.version, values]))
    setBusy(true); setError('')
    const result = await api.saveRequirement(termId, item, values, r.id)
    setBusy(false)
    if (result.ok) { r.clear(); onDone(archived ? `Removed ${item.label}` : 'Item saved'); return true }
    setError(failure(result)); return false
  }
  return <form className="speaker-form speaker-form--sheet" onSubmit={e => { e.preventDefault(); if (dirty) void save() }} noValidate>
    {item.linkUrl ? <a className="speaker-row__link press" href={item.linkUrl} target="_blank" rel="noreferrer noopener"><Link2 aria-hidden="true" />Open what they sent</a> : null}
    {item.guestNote ? <p className="speaker-row__note">From the speaker: {item.guestNote}</p> : null}
    <div className="speaker-form__pair">
      <SelectField id={id + '-status'} label="Status" value={status} onChange={e => setStatus(e.target.value as RequirementStatus)}>
        {(['not_started', 'submitted', 'changes_requested', 'done'] as const).map(s => <option key={s} value={s}>{requirementStatusLabel(s, 'team')}</option>)}
      </SelectField>
      <TextField id={id + '-due'} label="Due" type="date" value={due} onChange={e => setDue(e.target.value)} />
    </div>
    <TextField placeholder="Example: Please send your slides by Friday" id={id + '-note'} label="Note to the speaker" maxLength={500} value={note} onChange={e => setNote(e.target.value)} />
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="speaker-form__actions">
      <Button type="submit" block pending={busy} pendingLabel="Saving…" disabled={!dirty && !busy}>Save</Button>
      <Button type="button" block variant="danger" disabled={busy} onClick={() => void (async () => {
        if (await confirmSheet({ title: `Remove "${item.label}"?`, body: 'It comes off this speaker\'s checklist.', confirmLabel: 'Remove', cancelLabel: 'Cancel', tone: 'danger' })) await save(true)
      })()}>Remove item</Button>
      <Button type="button" block variant="quiet" disabled={busy} onClick={() => onDone()}>Cancel</Button>
    </div>
  </form>
}

function RequirementForm({ api, termId, speakerId, onDone }: { api: SpeakerPortalApi; termId: string; speakerId: string; onDone: (saved: boolean) => void }) {
  const id = useId()
  const [kind, setKind] = useState<RequirementKind>('script')
  const [label, setLabel] = useState('Script draft 2')
  const [due, setDue] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [missing, setMissing] = useState(false)
  const request = useRequest()
  async function save(event: FormEvent) {
    event.preventDefault()
    if (!label.trim()) { setMissing(true); document.getElementById(id + '-label')?.focus(); return }
    setMissing(false)
    const values = { speakerId, kind, label: label.trim(), dueOn: due || null }
    const r = request(JSON.stringify(values))
    setBusy(true); setError('')
    const result = await api.saveRequirement(termId, null, values, r.id)
    setBusy(false)
    if (result.ok) { r.clear(); onDone(true) } else setError(failure(result))
  }
  return <form className="speaker-form speaker-form--sheet" onSubmit={event => void save(event)} noValidate>
    <SelectField id={id + '-kind'} label="Type" value={kind} onChange={e => { const next = e.target.value as RequirementKind; setKind(next); setLabel(kindLabel(next)) }}>
      {requirementKinds.map(k => <option key={k.kind} value={k.kind}>{k.label}</option>)}
    </SelectField>
    <TextField placeholder="Example: Send your final slides" id={id + '-label'} label="What the speaker sees" required maxLength={120} value={label} error={missing ? 'Give the item a name.' : undefined} onChange={e => setLabel(e.target.value)} />
    <TextField id={id + '-due'} label="Due" type="date" value={due} onChange={e => setDue(e.target.value)} />
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="speaker-form__actions">
      <Button type="submit" block pending={busy} pendingLabel="Adding…">Add item</Button>
      <Button type="button" block variant="quiet" disabled={busy} onClick={() => onDone(false)}>Cancel</Button>
    </div>
  </form>
}
