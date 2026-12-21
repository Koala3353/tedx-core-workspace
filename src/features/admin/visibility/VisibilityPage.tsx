import { useCallback, useEffect, useId, useMemo, useState } from 'react'
import { Link, useRouteLoaderData } from 'react-router'
import { CalendarDays, Clock, History, LogOut, MapPin, Megaphone, MessageCircle, UserRound, KeyRound, ShieldCheck } from 'lucide-react'
import { PageHeading } from '../../../components/Page'
import { Card, ChoiceCards, InlineError, NoAccessState, RadioGroup, Row, RowList, SaveBar, SelectField, Skeleton, SwitchRow, confirmSheet, toast, type ChoiceOption } from '../../../components/stage'
import type { WorkspaceContext } from '../../auth/gateway'
import { HiddenField, type HiddenBy } from './HiddenField'
import { INHERIT, VisibilityError, openness, type SettingKey, type VisibilityApi, type VisibilitySettings } from './api'
import './visibility.css'

const ORG = 'org'
type Draft = Partial<Record<SettingKey, string>>

const titles: Record<SettingKey, string> = {
  'calendar.outside': 'Other committees see your committee-only events as',
  'calendar.location': 'Who sees where an event is',
  'calendar.notes': 'Who sees the event notes',
  'people.contacts': 'Who sees Messenger, Telegram and phone in People',
}
const short: Record<SettingKey, string> = {
  'calendar.outside': 'Events seen by other committees',
  'calendar.location': 'Event location',
  'calendar.notes': 'Event notes',
  'people.contacts': 'Contact details in People',
}
const choiceText: Record<string, { label: string; hint: string }> = {
  hidden: { label: 'Hidden', hint: 'Other committees do not see these events at all.' },
  busy: { label: 'Busy only', hint: 'They see a Busy block at that time, without the title, place or notes.' },
  title: { label: 'Title and time', hint: 'They see what it is and when, but not where it is or the notes.' },
  full: { label: 'Full details', hint: 'They see what a committee member sees.' },
  everyone: { label: 'Everyone who can see the event', hint: 'Nothing is hidden.' },
  committee: { label: 'Only that committee', hint: 'Only members of the event\'s committee see it, but all-team events stay visible to everyone.' },
  heads: { label: 'Only heads and admins', hint: 'Regular members see "Hidden" instead.' },
}
const peopleText: Record<string, { label: string; hint: string }> = {
  everyone: { label: 'Everyone on the core team', hint: 'Each person\'s own sharing choices still apply.' },
  committee: { label: 'Only people in the same committee', hint: 'Heads and admins still see everyone\'s details.' },
  heads: { label: 'Only heads and admins', hint: 'Regular members see "Hidden" instead.' },
}
const choiceLabel = (key: SettingKey, value: string) => value === INHERIT ? 'Whole-team setting' : (key === 'people.contacts' ? peopleText : choiceText)[value]?.label ?? value
const dateTime = new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Manila' })

type Load = { state: 'loading' } | { state: 'error'; denied: boolean } | { state: 'ready'; data: VisibilitySettings }

/** Values stored for one scope, with defaults (org) or 'inherit' (committee) where nothing is saved yet. */
function stored(data: VisibilitySettings, scope: string): Draft {
  const unit = scope === ORG ? null : scope
  const out: Draft = {}
  for (const c of data.catalog) {
    if (unit && !c.perCommittee) continue
    const row = data.values.find(v => v.key === c.key && v.unitId === unit)
    out[c.key] = row?.value ?? (unit ? INHERIT : c.default)
  }
  return out
}
function orgValue(data: VisibilitySettings, key: SettingKey) {
  return data.values.find(v => v.key === key && v.unitId === null)?.value ?? data.catalog.find(c => c.key === key)?.default ?? ''
}

export function VisibilityPage({ api }: { api: VisibilityApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  const term = context.termId
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [epoch, setEpoch] = useState(0)
  const [scope, setScope] = useState<string | null>(null)
  const [draft, setDraft] = useState<Draft>({})
  // Settings whose "Use the whole-team setting" switch was turned off but no stricter value picked yet.
  // Turning the switch off alone changes nothing, so it must not count as an unsaved change.
  const [unpinned, setUnpinned] = useState<ReadonlySet<SettingKey>>(new Set())
  const [saving, setSaving] = useState(false)
  const scopeId = useId()

  useEffect(() => {
    let live = true
    api.read(term).then(data => { if (live) setLoad({ state: 'ready', data }) },
      (e: unknown) => { if (live) setLoad({ state: 'error', denied: e instanceof VisibilityError && e.code === 'denied' }) })
    return () => { live = false }
  }, [api, term, epoch])

  const data = load.state === 'ready' ? load.data : null
  const activeScope = scope ?? (data ? (data.canManageOrg ? ORG : data.units[0]?.id ?? ORG) : ORG)
  const base = useMemo(() => data ? stored(data, activeScope) : {}, [data, activeScope])
  const current: Draft = { ...base, ...draft }
  const changed = (Object.keys(draft) as SettingKey[]).filter(k => draft[k] !== base[k])
  const dirty = changed.length > 0

  const reset = useCallback(() => { setDraft({}); setUnpinned(new Set()) }, [])

  async function pickScope(next: string) {
    if (next === activeScope) return
    if (dirty && !await confirmSheet({ title: 'Discard your changes?', body: 'You have changes for this scope that are not saved yet.', confirmLabel: 'Discard changes', cancelLabel: 'Keep editing', tone: 'danger' })) return
    setDraft({}); setUnpinned(new Set()); setScope(next)
  }

  async function save() {
    if (!data || !dirty) return false
    setSaving(true)
    const unitId = activeScope === ORG ? null : activeScope
    try {
      for (const key of changed) {
        const row = data.values.find(v => v.key === key && v.unitId === unitId)
        const result = await api.save({ termId: term, unitId, key, value: draft[key]!, expectedVersion: row?.version ?? 0, requestId: crypto.randomUUID() })
        if (!result.ok) {
          toast(result.error.message, { tone: 'error' })
          if (result.error.kind === 'stale_version' || result.error.kind === 'conflict') setEpoch(n => n + 1)
          return false
        }
      }
      const fresh = await api.read(term).catch(() => null)
      if (fresh) setLoad({ state: 'ready', data: fresh }); else setEpoch(n => n + 1)
      setDraft({}); setUnpinned(new Set())
      toast(changed.length === 1 ? 'Setting saved. Members see the change on their next refresh.' : `${changed.length} settings saved. Members see the change on their next refresh.`)
      return true
    } finally { setSaving(false) }
  }

  function signOutOthers() {
    void (async () => {
      if (!api.signOutOthers) return
      if (!await confirmSheet({ title: 'Sign out your other devices?', body: 'Every other phone or browser signed in to your account is signed out. This device stays signed in.', confirmLabel: 'Sign out other devices', cancelLabel: 'Cancel' })) return
      const ok = await api.signOutOthers().catch(() => false)
      toast(ok ? 'Your other devices are signed out.' : 'Could not sign out your other devices. Try again.', { tone: ok ? 'success' : 'error' })
    })()
  }

  if (load.state === 'loading') return <div className="vis-page"><PageHeading title="Visibility and security" /><Skeleton rows={4} label="Loading visibility settings" /></div>
  if (load.state === 'error') return <div className="vis-page"><PageHeading title="Visibility and security" />
    {load.denied
      ? <NoAccessState description="These settings are for committee heads and admins (PMs)." />
      : <InlineError title="Couldn't load the settings" description="Check your connection and try again." onRetry={() => { setLoad({ state: 'loading' }); setEpoch(n => n + 1) }} />}
  </div>
  const d = load.data
  const unit = activeScope === ORG ? null : d.units.find(u => u.id === activeScope) ?? null
  const unitName = (id: string | null) => id === null ? 'Whole team' : d.units.find(u => u.id === id)?.name ?? 'A committee'
  const scopes = [...(d.canManageOrg ? [{ id: ORG, name: 'Whole team (the default for every committee)' }] : []), ...d.units]
  const effective = (key: SettingKey) => { const v = current[key], team = orgValue(d, key); return !v || v === INHERIT || openness(v) >= openness(team) ? team : v }
  const set = (key: SettingKey, value: string) => setDraft(prev => ({ ...prev, [key]: value }))

  const field = (key: SettingKey) => {
    const entry = d.catalog.find(c => c.key === key)
    if (!entry || (unit && !entry.perCommittee)) return null
    const texts = key === 'people.contacts' ? peopleText : choiceText
    const team = orgValue(d, key)
    // Committees may only be stricter than the whole team; the server rejects looser values too.
    const looser = (value: string) => unit !== null && openness(value) > openness(team)
    const options: ChoiceOption<string>[] = entry.choices.map(value => ({ value, label: texts[value]?.label ?? value,
      hint: looser(value) ? 'Looser than the whole-team setting' : unit && value === team ? 'Same as the whole-team setting' : texts[value]?.hint, disabled: looser(value) }))
    // Picking the whole-team value is no change at all: go back to following the whole team.
    const pick = (value: string) => {
      if (unit && value === team && base[key] === INHERIT) { setUnpinned(prev => { const next = new Set(prev); next.delete(key); return next }); set(key, INHERIT) }
      else set(key, value)
    }
    const pinnedOff = unpinned.has(key)
    const inherits = unit !== null && current[key] === INHERIT && !pinnedOff
    // Nothing is stricter than the whole-team value: there is no real choice to offer, so say so
    // instead of showing a switch whose only "off" option is the same value (a phantom change).
    const strictest = unit !== null && !entry.choices.some(value => openness(value) < openness(team))
      && (current[key] === INHERIT || current[key] === team || !current[key])
    if (strictest) return <div className="vis-setting" key={key}>
      <p className="vis-setting__title">{titles[key]}</p>
      <p className="vis-note" role="note">Set by admins for the whole team: <strong>{choiceLabel(key, team)}</strong>. Already as strict as it gets, so there is nothing to change here.</p>
    </div>
    const overridden = unit !== null && !inherits && !!current[key] && looser(current[key]!)
    const picker = key === 'calendar.outside'
      ? <ChoiceCards label={titles[key]} value={inherits || current[key] === INHERIT ? null : current[key] ?? null} onChange={pick} options={options} />
      : <RadioGroup label={titles[key]} value={inherits || current[key] === INHERIT ? null : current[key] ?? null} onChange={pick} options={options} />
    return <div className="vis-setting" key={key}>
      {unit ? <SwitchRow title={`Use the whole-team setting for ${short[key].toLowerCase()}`} checked={inherits}
        onChange={on => {
          setUnpinned(prev => { const next = new Set(prev); if (on) next.delete(key); else next.add(key); return next })
          // Off only reveals the choices; the draft changes when a stricter value is picked.
          set(key, on ? INHERIT : base[key] === INHERIT ? INHERIT : base[key] ?? INHERIT)
        }} onText={`On: ${choiceLabel(key, orgValue(d, key))}`} offText={`Off: ${unit.name} chooses`} /> : null}
      {unit && !inherits ? <p className="vis-note">Your admins set this to {choiceLabel(key, team)} for the whole team. You can only make it stricter{current[key] === INHERIT ? '. Pick one below; nothing changes until you do.' : '.'}</p> : null}
      {overridden ? <p className="vis-note vis-note--warn" role="status">Not in effect: the whole-team setting is stricter now, so {choiceLabel(key, team)} applies.</p> : null}
      {inherits ? null : picker}
    </div>
  }

  return <div className="vis-page clear-bottom" data-unsaved-changes={dirty ? 'true' : undefined}>
    <PageHeading title="Visibility and security" description="Choose what regular members can see. Heads, admins and the person who made an event always see everything. The server applies these settings, so hidden details never reach a member's phone." />

    {scopes.length > 1 ? <div className="vis-scope">
      <SelectField id={scopeId} label="Settings for" value={activeScope} onChange={e => void pickScope(e.target.value)}
        hint={unit ? `This applies only to ${unit.name}. Anything you leave on the whole-team setting follows the admins.` : 'Committee heads can choose differently for their own committee.'}>
        {scopes.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
      </SelectField>
    </div> : <p className="vis-scope-note">Settings for <b>{unit?.name ?? 'the whole team'}</b>.</p>}

    <div className="vis-layout">
      <div className="vis-settings">
        <section className="vis-section" aria-labelledby={scopeId + '-cal'}>
          <h2 id={scopeId + '-cal'}><CalendarDays aria-hidden="true" /> Calendar</h2>
          {field('calendar.outside')}
          {field('calendar.location')}
          {field('calendar.notes')}
        </section>
        {unit ? null : <section className="vis-section" aria-labelledby={scopeId + '-people'}>
          <h2 id={scopeId + '-people'}><UserRound aria-hidden="true" /> People</h2>
          {field('people.contacts')}
          <p className="vis-note">School email stays visible so people can still reach each other.</p>
        </section>}
      </div>
      <Preview unitName={unit?.name ?? d.units[0]?.name ?? 'Logistics'} outside={effective('calendar.outside')} location={effective('calendar.location')}
        notes={effective('calendar.notes')} contacts={unit ? null : effective('people.contacts')}
        byOf={key => unit && current[key] !== INHERIT ? 'committee' : 'org'} />
    </div>

    <section className="vis-section vis-security" aria-labelledby={scopeId + '-sec'}>
      <h2 id={scopeId + '-sec'}><ShieldCheck aria-hidden="true" /> Security</h2>
      <RowList title="Your account" headingLevel={3}>
        <Row icon={<LogOut />} title="Sign out my other devices" meta="Use this if you signed in on a shared or lost phone" onClick={signOutOthers} disabled={!api.signOutOthers} />
        {d.canManageOrg ? <Row icon={<Megaphone />} title="Who can post announcements" meta="Set on the Announcements page" to="/admin/announcements" /> : null}
      </RowList>
      <RowList title="Change history" count={d.history.length} headingLevel={3}>
        {d.history.length ? d.history.slice(0, 20).map(h => <Row key={h.id} icon={<History />} chevron={false}
          title={`${short[h.key]}: ${choiceLabel(h.key, h.from)} to ${choiceLabel(h.key, h.to)}`}
          meta={`${h.by}, ${unitName(h.unitId)}, ${dateTime.format(new Date(h.at))}`} />)
          : <Row icon={<Clock />} chevron={false} title="No changes yet" meta="Everything is on the default settings" />}
      </RowList>
      {d.canManageOrg ? <div className="vis-foot"><p className="vis-note">Admins see every change. Heads see changes to the whole team and to their own committees.</p><Link className="button button--secondary button--sm" to="/admin/access"><KeyRound size={16} aria-hidden="true" />Roles and access</Link></div> : null}
    </section>

    <SaveBar dirty={dirty} saving={saving} onSave={save} onDiscard={reset}
      message={dirty ? (changed.length === 1 ? '1 unsaved change' : `${changed.length} unsaved changes`) : undefined} />
  </div>
}

/** "What a member sees": the same rules the server applies, drawn on sample events. */
function Preview({ unitName, outside, location, notes, contacts, byOf }: {
  unitName: string; outside: string; location: string; notes: string; contacts: string | null; byOf: (key: SettingKey) => HiddenBy
}) {
  const other = (key: SettingKey): HiddenBy => byOf(key) === 'committee' ? 'owner' : 'org'
  // A member of this committee, and a member of another committee.
  const insiderSees = (level: string) => level !== 'heads'
  const outsiderSees = (level: string) => outside === 'full' && level === 'everyone'
  return <aside className="vis-preview" aria-labelledby="vis-preview-title" aria-live="polite">
    <h2 id="vis-preview-title">What a member sees</h2>
    <p className="vis-preview__lede">Sample events from {unitName}. Updates as you choose.</p>
    <PreviewEvent who={`A ${unitName} member`} title={`${unitName} huddle`} where={insiderSees(location) ? 'Room 204' : null} note={insiderSees(notes) ? 'Bring the load-in list.' : null} whereBy={byOf('calendar.location')} noteBy={byOf('calendar.notes')} />
    {outside === 'hidden'
      ? <Card className="vis-ev vis-ev--none"><p className="vis-ev__who">Someone in another committee</p><p className="vis-ev__empty">Sees nothing. The event is not on their calendar.</p></Card>
      : <PreviewEvent who="Someone in another committee" title={outside === 'busy' ? 'Busy' : `${unitName} huddle`} busy={outside === 'busy'}
        where={outsiderSees(location) ? 'Room 204' : null} note={outsiderSees(notes) ? 'Bring the load-in list.' : null}
        whereBy={outside === 'full' ? other('calendar.location') : other('calendar.outside')} noteBy={outside === 'full' ? other('calendar.notes') : other('calendar.outside')} />}
    {contacts ? <Card className="vis-ev">
      <p className="vis-ev__who">{contacts === 'everyone' ? 'Any core member' : 'A member of another committee'}, in People</p>
      <p className="vis-ev__title">Dana Velasco</p>
      <p className="vis-ev__line"><MessageCircle aria-hidden="true" />{contacts === 'everyone' ? 'm.me/dana.velasco' : <HiddenField by="org" label="Messenger" compact />}</p>
    </Card> : null}
  </aside>
}

function PreviewEvent({ who, title, where, note, busy, whereBy, noteBy }: { who: string; title: string; where: string | null; note: string | null; busy?: boolean; whereBy: HiddenBy; noteBy: HiddenBy }) {
  return <Card className={'vis-ev' + (busy ? ' vis-ev--busy' : '')}>
    <p className="vis-ev__who">{who}</p>
    <p className="vis-ev__title">{title}</p>
    <p className="vis-ev__line"><Clock aria-hidden="true" />Tue 4:30 PM to 5:30 PM</p>
    {busy ? null : <>
      <p className="vis-ev__line"><MapPin aria-hidden="true" />{where ?? <HiddenField by={whereBy} label="Location" compact />}</p>
      <p className="vis-ev__note">{note ?? <HiddenField by={noteBy} label="Notes" compact />}</p>
    </>}
  </Card>
}
