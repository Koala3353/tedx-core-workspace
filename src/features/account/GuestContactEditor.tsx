import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Mail } from 'lucide-react'
import { Button, RowList, Row, SectionLoader, TextField } from '../../components/stage'
import type { GuestContactGateway, GuestContactView } from './guestContacts'

/** Settings > Your contacts (guests): their own details, one Save, and the contacts shared with them. */
export function GuestContactEditor({ api, termId, onDirtyChange }: { api: GuestContactGateway; termId: string; onDirtyChange?: (dirty: boolean) => void }) {
  const [data, setData] = useState<GuestContactView | null>(null)
  const [name, setName] = useState('')
  const [contact, setContact] = useState('')
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const pending = useRef<{ signature: string; id: string } | null>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    let active = true
    void api.read(termId).then(result => {
      if (!active) return
      setData(result); setName(result.own.displayName); setContact(result.own.contactRoute ?? ''); setLoadError(false); pending.current = null
    }).catch(() => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [api, termId, attempt])
  const dirty = !!data && (name !== data.own.displayName || contact !== (data.own.contactRoute ?? ''))
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  async function save(): Promise<boolean> {
    if (!data || !dirty) return false
    setError('')
    const values = { displayName: name || null, contactRoute: contact || null }
    const signature = JSON.stringify([termId, data.own.version, values])
    if (pending.current?.signature !== signature) pending.current = { signature, id: crypto.randomUUID() }
    try {
      const result = await api.save(termId, values, data.own.version, pending.current.id)
      setData(result); setName(result.own.displayName); setContact(result.own.contactRoute ?? '')
      pending.current = null
      return true
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Couldn\'t save. Try again.'); return false }
  }
  function submit(event: FormEvent) { event.preventDefault(); saveButton.current?.click() }

  if (loadError && !data) return <div className="profile-editor">
    <p role="alert">Couldn't load your contacts. Check your connection and try again.</p>
    <Button variant="secondary" onClick={() => { setLoadError(false); setAttempt(n => n + 1) }}>Try again</Button>
  </div>
  if (!data) return <div className="profile-editor"><SectionLoader rows={3} /></div>

  return <div className="profile-editor">
    <form className="profile-editor" onSubmit={submit} noValidate data-edit-form data-unsaved-changes={dirty || undefined}>
      <p className="profile-editor__lead">Signed in as <strong>{data.own.verifiedEmail}</strong>. Only you can see these, and both are optional.</p>
      <TextField placeholder="Example: Juan dela Cruz" id="guest-contact-name" label="Display name" maxLength={200} value={name} onChange={event => setName(event.target.value)} autoComplete="off" />
      <TextField placeholder="Example: Messenger, or 0917 123 4567" id="guest-contact-route" label="Best way to reach you" hint="A phone number, email or handle." maxLength={320} value={contact} onChange={event => setContact(event.target.value)} autoComplete="off" />
      {error ? <p className="settings-error" role="alert">{error}</p> : null}
      <div className="profile-editor__actions">
        <Button ref={saveButton} block onClick={() => save()} pendingLabel="Saving…" successLabel="Saved" data-idle={!dirty || undefined}>Save my details</Button>
        <p className="profile-editor__state" aria-live="polite">{dirty ? 'You have changes that aren\'t saved yet.' : 'Everything is saved.'}</p>
      </div>
    </form>
    {data.sharedContacts.length ? <RowList title="Contacts shared with you" headingLevel={3}>
      {data.sharedContacts.map(person => <Row key={person.id} icon={<Mail />} title={person.name}
        meta={person.organizationContact ?? 'No contact details shared'}
        href={person.organizationContact ? `mailto:${encodeURIComponent(person.organizationContact)}` : undefined}
        label={person.organizationContact ? `Email ${person.name}` : undefined} />)}
    </RowList> : <p className="profile-editor__lead">No other contacts are shared with this invitation. Ask the person who gave you the link.</p>}
  </div>
}
