import { useEffect, useRef, useState, type FormEvent } from 'react'
import '../shared/shared.css'
import { useRevalidator } from 'react-router'
import { Button, TextField, focusFirstInvalid, SectionLoader } from '../../components/stage'
import { contactError, contactHandle, contactText, contactUrl } from '../people/contacts'
import { invalidatePeopleOptions } from '../people/peopleOptions'
import { cleanDisplayName, displayNameError, profileFields, visibleToCore, type OwnProfile, type ProfileGateway, type ProfileValues } from './gateway'

const empty: ProfileValues = { course: null, yearLevel: null, messenger: null, telegram: null }
const pick = (p: ProfileValues): ProfileValues => ({ course: p.course, yearLevel: p.yearLevel, messenger: p.messenger, telegram: p.telegram })

/** Save changed profile values, then make them visible to core members. Shared by Settings and the setup wizard. */
export async function saveProfile(api: ProfileGateway, termId: string, base: OwnProfile, values: ProfileValues,
  requestId: (signature: string) => string): Promise<OwnProfile> {
  // Explicit whitelist keeps server identity/version fields out of payloads.
  const payload: Partial<ProfileValues> = { course: values.course, yearLevel: values.yearLevel,
    ...(base.contactsAvailable ? { messenger: values.messenger, telegram: values.telegram } : {}) }
  let next = await api.save(termId, payload as ProfileValues, base.version, requestId(JSON.stringify(['values', base.version, payload])))
  const visibility = visibleToCore(next)
  if (visibility) next = await api.share(termId, visibility, next.version, requestId(JSON.stringify(['visibility', next.version, visibility])))
  return next
}

export function profileDirty(base: OwnProfile, values: ProfileValues): boolean {
  return profileFields.some(field => (base[field.value] ?? '') !== (values[field.value] ?? ''))
}

/**
 * Settings > Profile: display name and the optional details, with one Save for all of it.
 * The display name is its own server command; it saves first when it changed, then the details.
 * Retries reuse the same request ids, so nothing applies twice.
 */
export function ProfileEditor({ api, termId, onDirtyChange, onSaved }: {
  api: ProfileGateway; termId: string; onDirtyChange?: (dirty: boolean) => void; onSaved?: (profile: OwnProfile) => void
}) {
  const [current, setCurrent] = useState<OwnProfile | null>(null)
  const [values, setValues] = useState<ProfileValues>(empty)
  const [name, setName] = useState('')
  const [touched, setTouched] = useState(false)
  const [error, setError] = useState('')
  const [loadError, setLoadError] = useState(false)
  const [reload, setReload] = useState(0)
  const pending = useRef(new Map<string, string>())
  const form = useRef<HTMLFormElement>(null)
  const saveButton = useRef<HTMLButtonElement>(null)
  const revalidator = useRevalidator()

  useEffect(() => {
    let active = true
    void api.read(termId).then(result => {
      if (!active) return
      setCurrent(result); setValues(pick(result)); setName(result.displayName); setLoadError(false); pending.current.clear()
    }).catch(() => { if (active) setLoadError(true) })
    return () => { active = false }
  }, [api, termId, reload])

  const canRename = !!api.rename && current?.nameVersion !== null && current?.nameVersion !== undefined
  const fields = profileFields.filter(field => current?.contactsAvailable || (field.value !== 'messenger' && field.value !== 'telegram'))
  const problems = { name: canRename ? displayNameError(name) : '', messenger: contactError('messenger', values.messenger), telegram: contactError('telegram', values.telegram) }
  const nameDirty = canRename && !!current && cleanDisplayName(name) !== current.displayName
  const dirty = !!current && (nameDirty || profileDirty(current, values))
  useEffect(() => { onDirtyChange?.(dirty) }, [dirty, onDirtyChange])

  function requestId(signature: string) {
    const key = termId + signature
    if (!pending.current.has(key)) pending.current.set(key, crypto.randomUUID())
    return pending.current.get(key)!
  }

  async function save(): Promise<boolean> {
    if (!current) return false
    setTouched(true); setError('')
    if (problems.name || problems.messenger || problems.telegram) {
      requestAnimationFrame(() => { if (form.current) focusFirstInvalid(form.current) })
      return false
    }
    if (!dirty) return false
    try {
      let base = current
      if (nameDirty && api.rename && base.nameVersion !== null) {
        const clean = cleanDisplayName(name)
        const next = await api.rename(termId, clean, base.nameVersion, requestId(JSON.stringify(['name', clean, base.nameVersion])))
        base = { ...base, ...next }
        setCurrent(base); setName(next.displayName)
        invalidatePeopleOptions(termId)
        // The header and menus read the name from the workspace context.
        void revalidator.revalidate()
      }
      if (profileDirty(base, values)) {
        base = await saveProfile(api, termId, base, values, requestId)
        setCurrent(base); setValues(pick(base))
      }
      pending.current.clear(); setTouched(false)
      form.current?.dispatchEvent(new Event('workspace-edit-saved', { bubbles: true }))
      onSaved?.(base)
      return true
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Couldn\'t save. Try again.')
      return false
    }
  }

  function submit(event: FormEvent) {
    event.preventDefault()
    saveButton.current?.click()
  }

  if (loadError && !current) return <div className="profile-editor">
    <p role="alert">Couldn't load your profile. Check your connection and try again.</p>
    <Button variant="secondary" onClick={() => { setLoadError(false); setReload(n => n + 1) }}>Try again</Button>
  </div>
  if (!current) return <div className="profile-editor"><SectionLoader rows={4} /></div>

  return <form ref={form} className="profile-editor" onSubmit={submit} noValidate data-edit-form data-unsaved-changes={dirty || undefined}>
    {canRename ? <TextField placeholder="Example: Juan dela Cruz" id="profile-display-name" label="Display name" maxLength={160} autoComplete="name" value={name}
      hint="This is how your name shows on tasks, the directory and pickers, but older records keep the name used at the time."
      error={touched && problems.name ? problems.name : undefined}
      onChange={event => { setName(event.target.value); setError('') }} /> : null}
    {fields.map(field => {
      const contact = field.value === 'messenger' || field.value === 'telegram' ? field.value : null
      const problem = contact ? problems[contact] : ''
      const handle = contact ? contactHandle(contact, values[contact]) : null
      return <div key={field.value} className="profile-editor__field">
        <TextField id={`profile-${field.value}`} label={field.label} hint={field.hint} placeholder={field.placeholder} maxLength={field.max}
          value={values[field.value] ?? ''} autoComplete="off" spellCheck={false}
          error={touched && problem ? problem : undefined}
          onBlur={() => { if (problem) setTouched(true) }}
          onChange={event => { setValues({ ...values, [field.value]: event.target.value || null }); setError('') }} />
        {handle && contact ? <p className="profile-editor__opens">Opens as <a href={contactUrl(contact, handle)} target="_blank" rel="noopener noreferrer">{contactText(contact, handle)}</a></p> : null}
      </div>
    })}
    {error ? <p className="settings-error" role="alert">{error}</p> : null}
    <div className="profile-editor__actions">
      <Button ref={saveButton} block onClick={() => save()} pendingLabel="Saving…" successLabel="Saved" data-idle={!dirty || undefined}>Save profile</Button>
      <p className="profile-editor__state" aria-live="polite">{dirty ? 'You have changes that aren\'t saved yet.' : 'Everything is saved.'}</p>
    </div>
  </form>
}
