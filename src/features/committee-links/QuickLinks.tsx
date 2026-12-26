import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { ArrowDown, ArrowRight, ArrowUp, ExternalLink, Link2, Pencil, Pin, Plus, Trash2 } from 'lucide-react'
import { Button, Card, confirmSheet, toast } from '../../components/stage'
import { InlineError, Skeleton, StageEmptyState } from '../../components/stage/states'
import { celebrate, submitterOf } from '../../components/celebrate'
import { ListToolbar, EmptyResults, useListFilter } from '../../components/list'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { refreshKey, settled } from '../shared/settled'
import type { CommandError } from '../../lib/commands'
import type { CommitteeLink, CommitteeLinks, CommitteeLinksApi, LinkValues, LinksRead, MyCommitteeLinks } from './api'
import { NOTE_MAX, TITLE_MAX, checkUrl, domainOf, moved, ordered, suggestTitle } from './model'
import './committee-links.css'

type Loaded = { key: string; read: LinksRead | null; failed: boolean }

/** One request id per distinct submission, reused on retry of the same values. */
function useRequest() {
  const ref = useRef<{ key: string; id: string } | null>(null)
  return (key: string) => {
    if (ref.current?.key !== key) ref.current = { key, id: crypto.randomUUID() }
    return { id: ref.current.id, clear: () => { ref.current = null } }
  }
}

function saveMessage(error: CommandError, adding: boolean): string {
  if (error.kind === 'stale_version') return 'Someone else changed this link a moment ago. Close this and check the latest version.'
  if (error.kind === 'permission_denied') return 'Only this committee\'s heads and the PMs can change its links.'
  if (error.kind === 'quota_limit') return 'This committee already has 50 links. Remove one before adding another.'
  if (error.kind === 'validation_failed') return 'Check the name and link, because links must start with https://.'
  return adding ? 'The link wasn\'t added. Check your connection and try again.' : 'Your changes weren\'t saved. Check your connection and try again.'
}

/**
 * The committee's quick links, pinned first. Members see the list; heads and full admins can add,
 * edit, pin, reorder and remove. Renders nothing for people outside the committee.
 */
export function QuickLinks({ api, termId, unitId, unitName, compact = false, openForm = 0, primaryAdd = false }: {
  api?: CommitteeLinksApi; termId: string; unitId: string; unitName: string; compact?: boolean
  /** Above 0 opens the add form for people who can add; a new number opens it again. */
  openForm?: number
  /** Team > Links, where adding a link is the page's main action. */
  primaryAdd?: boolean
}) {
  const [epoch, setEpoch] = useState(0)
  const [editing, setEditing] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const key = refreshKey(termId + ':' + unitId, epoch)
  const [state, setState] = useState<Loaded | null>(null)
  useAutoRefresh(() => setEpoch(n => n + 1), { paused: editing !== null || busy })
  useEffect(() => {
    if (!api) return
    let live = true
    api.readLinks(termId, unitId).then(read => { if (live) setState({ key, read, failed: false }) }, () => { if (live) setState({ key, read: null, failed: true }) })
    return () => { live = false }
    // The key identifies the request; the api object is stable.
  }, [key])
  const current = settled(state, key)
  const data = current?.read?.kind === 'ok' ? current.read.value : null
  const links = data ? ordered(data.links) : []
  const filter = useListFilter(links, { text: l => [l.title, l.note, domainOf(l.url)] })
  const focusAfter = useRef<string | null>(null)
  const canManage = !!data?.canManage, roomLeft = !!data && data.links.length < data.limit
  const opened = useRef(0)
  useEffect(() => {
    if (!openForm || opened.current === openForm || !canManage || !roomLeft) return
    opened.current = openForm
    setEditing('new')
  }, [openForm, canManage, roomLeft])
  const request = useRequest()

  const scrolled = useRef(false)
  useEffect(() => {
    // Arriving from "Your committee's links" (…#quick-links): bring the list into view once it loads.
    if (scrolled.current || compact || !data || window.location.hash !== '#quick-links') return
    scrolled.current = true
    document.getElementById('quick-links')?.scrollIntoView({ block: 'start', behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })
  })
  useEffect(() => {
    if (!focusAfter.current) return
    const target = document.querySelector<HTMLElement>(focusAfter.current)
    focusAfter.current = null
    target?.focus()
  })

  if (!api || !current) return api && !compact ? <section className="quick-links" aria-busy="true" aria-label="Committee links"><Skeleton rows={2} label="Loading committee links" /></section> : null
  if (current.read?.kind === 'denied' || current.read?.kind === 'unavailable') return null
  if (current.failed || !data) return <section className="quick-links" aria-labelledby={'ql-' + unitId}>
    <h2 id={'ql-' + unitId} className="quick-links__title">Committee links</h2>
    <InlineError title="The links didn't load" description="The rest of the page still works." onRetry={() => setEpoch(n => n + 1)} noDeveloper />
  </section>

  const replace = (next: CommitteeLinks) => setState(s => s ? { ...s, read: { kind: 'ok', value: next } } : s)
  const update = (link: CommitteeLink | null, archived: boolean, value: CommitteeLink) => replace({
    ...data, links: archived ? data.links.filter(l => l.id !== value.id) : link ? data.links.map(l => l.id === value.id ? value : l) : [...data.links, value],
  })

  async function move(link: CommitteeLink, step: -1 | 1) {
    if (!data || busy) return
    const next = moved(links, link.id, step)
    if (!next) return
    const order = next.map(l => l.id)
    const previous = data
    // Show the new order at once; put it back if the server says no.
    replace({ ...data, links: next.map((l, i) => ({ ...l, position: i })) })
    // Keep focus on the moved link: the same arrow if it can move further, otherwise the other one.
    focusAfter.current = `[data-link-move="${link.id}:${moved(next, link.id, step) ? step : -step}"]`
    const r = request(JSON.stringify(order))
    setBusy(true)
    const result = await api!.reorderLinks(termId, unitId, order, r.id)
    setBusy(false)
    if (result.ok) { r.clear(); replace(result.value); return }
    replace(previous)
    toast(result.error.kind === 'stale_version' ? 'The list changed while you were moving things. This is the latest order.' : 'The new order wasn\'t saved. Try again.', { tone: 'error' })
    if (result.error.kind === 'stale_version') setEpoch(n => n + 1)
  }

  const full = links.length >= data.limit
  const shown = links.length > 8 ? filter.results : links
  const headingId = 'ql-' + unitId
  return <section className={'quick-links' + (compact ? ' quick-links--compact' : '')} aria-labelledby={headingId} id={compact ? undefined : 'quick-links'}>
    <div className="quick-links__head">
      <h2 id={headingId} className="quick-links__title">{primaryAdd ? unitName + ' links' : <>Committee links{compact ? <span className="muted"> · {unitName}</span> : null}</>}</h2>
      {data.canManage && editing !== 'new' && links.length ? <Button variant={primaryAdd ? 'primary' : 'secondary'} size="sm" className="quick-links__add" disabled={full}
        icon={<Plus size={16} strokeWidth={1.75} aria-hidden="true" />} onClick={() => setEditing('new')}>Add link</Button> : null}
    </div>
    {full && data.canManage ? <p className="quick-links__full">This committee has {data.limit} links, the most it can keep. Remove one to add another.</p> : null}
    {editing === 'new' ? <Card raised className="quick-links__newform"><LinkForm api={api} termId={termId} unitId={unitId} onDone={(value) => { setEditing(null); if (value) update(null, false, value) }} /></Card> : null}

    {!links.length && editing !== 'new' ? <StageEmptyState level={3} compact framed icon={<Link2 strokeWidth={1.75} />} title="No links yet"
      description={data.canManage
        ? 'Add the Drive folder, trackers and group chats your committee uses, and everyone in the committee will see them here.'
        : `${unitName} heads add Drive folders, trackers and group chats here. Ask them if you need one.`}
      action={data.canManage ? <Button variant={primaryAdd ? 'primary' : 'secondary'} icon={<Plus size={18} strokeWidth={1.75} aria-hidden="true" />} onClick={() => setEditing('new')}>Add the first link</Button> : undefined}
      /> : null}

    {links.length > 8 ? <ListToolbar filter={filter} label={`Search ${unitName} links`} placeholder="Search links" noun={['link', 'links']} sticky={false} /> : null}
    {links.length > 8 && !shown.length ? <EmptyResults query={filter.query} noun="links" onClear={filter.clear} /> : null}

    {shown.length ? <ul className="quick-links__list">{shown.map(link => {
      const at = links.findIndex(l => l.id === link.id)
      if (editing === link.id) return <li key={link.id} className="quick-links__item quick-links__item--form">
        <LinkForm api={api} termId={termId} unitId={unitId} link={link} onDone={(value, archived) => { setEditing(null); if (value) update(link, archived, value) }} />
      </li>
      return <li key={link.id} className="quick-links__item">
        <a className="quick-links__link" href={link.url} target="_blank" rel="noopener noreferrer">
          <span className="quick-links__name">
            {link.pinned ? <Pin className="icon quick-links__pin" size={14} strokeWidth={1.75} aria-hidden="true" /> : null}
            <span>{link.title}</span>{link.pinned ? <span className="visually-hidden"> (pinned)</span> : null}
            <ExternalLink className="icon quick-links__out" size={14} strokeWidth={1.75} aria-hidden="true" />
            <span className="visually-hidden"> (opens in a new tab)</span>
          </span>
          <span className="quick-links__domain">{domainOf(link.url)}</span>
          {link.note ? <span className="quick-links__note">{link.note}</span> : null}
        </a>
        {data.canManage ? <div className="quick-links__tools">
          {links.length > 8 && filter.active ? null : <>
            <button className="ql-tool" type="button" data-link-move={link.id + ':-1'} aria-label={`Move ${link.title} up`} disabled={!moved(links, link.id, -1)} onClick={() => void move(link, -1)}><ArrowUp className="icon" size={16} strokeWidth={1.75} aria-hidden="true" /></button>
            <button className="ql-tool" type="button" data-link-move={link.id + ':1'} aria-label={`Move ${link.title} down`} disabled={!moved(links, link.id, 1)} onClick={() => void move(link, 1)}><ArrowDown className="icon" size={16} strokeWidth={1.75} aria-hidden="true" /></button>
          </>}
          <button className="ql-tool" type="button" aria-label={`Edit ${link.title}`} disabled={busy} onClick={() => setEditing(link.id)}><Pencil className="icon" size={16} strokeWidth={1.75} aria-hidden="true" /></button>
          <span className="visually-hidden">Position {at + 1} of {links.length}</span>
        </div> : null}
      </li>
    })}</ul> : null}
  </section>
}

function LinkForm({ api, termId, unitId, link, onDone }: { api: CommitteeLinksApi; termId: string; unitId: string; link?: CommitteeLink; onDone: (value: CommitteeLink | null, archived: boolean) => void }) {
  const id = useId()
  const [title, setTitle] = useState(link?.title ?? '')
  const [url, setUrl] = useState(link?.url ?? '')
  const [note, setNote] = useState(link?.note ?? '')
  const [pinned, setPinned] = useState(link?.pinned ?? false)
  const [urlError, setUrlError] = useState('')
  const [titleError, setTitleError] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const titleTouched = useRef(!!link)
  const first = useRef<HTMLInputElement>(null)
  const request = useRequest()
  useEffect(() => { first.current?.focus() }, [])

  function remove() {
    if (!link) return
    void (async () => {
      if (!await confirmSheet({ title: `Remove "${link.title}"?`, body: 'It disappears for everyone in the committee, but you can add it again later.', confirmLabel: 'Remove link', cancelLabel: 'Keep it', tone: 'danger' })) return
      await run({ title: link.title, url: link.url, note: link.note, pinned: link.pinned, archived: true }, null, true)
    })()
  }

  function prefill(value: string) {
    if (titleTouched.current && title.trim()) return
    const suggestion = suggestTitle(value)
    if (suggestion) setTitle(suggestion)
  }

  async function run(values: LinkValues, button: HTMLElement | null, archived: boolean) {
    const r = request(JSON.stringify([link?.id, link?.version, values]))
    setBusy(true); setError('')
    const result = await api.saveLink(termId, unitId, link ?? null, values, r.id)
    setBusy(false)
    if (!result.ok) { setError(saveMessage(result.error, !link)); return }
    r.clear()
    if (archived) toast('Link removed')
    else { await celebrate(button, link ? 'save' : 'create'); toast(link ? 'Link saved' : 'Link added') }
    onDone(result.value, archived)
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const check = checkUrl(url)
    // Left empty, the name comes from the link itself ("Drive folder", "Google Sheet").
    const cleanTitle = title.trim() || suggestTitle(url)
    setUrlError(check.ok ? '' : check.message)
    setTitleError(cleanTitle || !check.ok ? '' : 'Give the link a short name that tells people what it opens.')
    if (!check.ok || !cleanTitle) return
    setUrl(check.url)
    void run({ title: cleanTitle, url: check.url, note: note.trim() || null, pinned }, submitterOf(event), false)
  }

  return <form className="quick-links__form" onSubmit={submit} noValidate aria-label={link ? `Edit ${link.title}` : 'Add a link'}>
    <div className="form-field">
      <label htmlFor={id + '-url'}>Link</label>
      <input ref={first} id={id + '-url'} type="url" inputMode="url" autoComplete="off" spellCheck={false} placeholder="Paste a Drive folder, tracker or group chat link"
        maxLength={2100} value={url} aria-invalid={urlError ? true : undefined} aria-describedby={urlError ? id + '-url-error' : undefined}
        onChange={e => { setUrl(e.target.value); if (urlError) setUrlError('') }}
        onPaste={e => prefill(e.clipboardData.getData('text'))}
        onBlur={() => { if (url.trim()) { const check = checkUrl(url); setUrlError(check.ok ? '' : check.message); if (check.ok) prefill(check.url) } }} />
      {urlError ? <p className="field-error" id={id + '-url-error'}>{urlError}</p> : null}
    </div>
    <div className="form-field">
      <label htmlFor={id + '-title'}>Name</label>
      {link ? null : <p className="field-hint" id={id + '-title-hint'}>If you leave this empty, we name it after the kind of link.</p>}
      <input id={id + '-title'} maxLength={TITLE_MAX} value={title} aria-invalid={titleError ? true : undefined} aria-describedby={titleError ? id + '-title-error' : link ? undefined : id + '-title-hint'}
        onChange={e => { titleTouched.current = true; setTitle(e.target.value); if (titleError) setTitleError('') }} />
      {titleError ? <p className="field-error" id={id + '-title-error'}>{titleError}</p> : null}
    </div>
    <div className="form-field">
      <label htmlFor={id + '-note'}>Note (optional)</label>
      <p className="field-hint" id={id + '-note-hint'}>Say what it's for, or who keeps it up to date.</p>
      <input id={id + '-note'} maxLength={NOTE_MAX} value={note} aria-describedby={id + '-note-hint'} onChange={e => setNote(e.target.value)} />
    </div>
    <label className="quick-links__check"><input type="checkbox" checked={pinned} onChange={e => setPinned(e.target.checked)} /> Pin to the top</label>
    {error ? <p className="field-error" role="alert">{error}</p> : null}
    <div className="quick-links__actions">
      <Button type="submit" pending={busy} pendingLabel={link ? 'Saving…' : 'Adding…'}>{link ? 'Save link' : 'Add link'}</Button>
      <Button variant="quiet" disabled={busy} onClick={() => onDone(null, false)}>Cancel</Button>
      {link ? <Button variant="danger" className="quick-links__remove" disabled={busy} icon={<Trash2 size={18} strokeWidth={1.75} aria-hidden="true" />} onClick={remove}>Remove</Button> : null}
    </div>
  </form>
}

/**
 * "Your committee's links": the top links of each committee the person is deployed in, for hubs.
 * Renders nothing when they are in no committee or the feature is not switched on.
 */
export function MyCommitteeLinks({ api, termId, limit = 4 }: { api?: CommitteeLinksApi; termId: string; limit?: number }) {
  const [state, setState] = useState<{ key: string; value: MyCommitteeLinks | null } | null>(null)
  const [epoch, setEpoch] = useState(0)
  useAutoRefresh(() => setEpoch(n => n + 1))
  const key = refreshKey(termId + ':' + limit, epoch)
  useEffect(() => {
    if (!api) return
    let live = true
    api.readMyLinks(termId, limit).then(value => { if (live) setState({ key, value }) }, () => { if (live) setState({ key, value: null }) })
    return () => { live = false }
  }, [key])
  const current = settled(state, key)
  // Members can't add links, so an empty list would only be noise for them.
  const units = (current?.value?.units ?? []).filter(u => u.links.length || u.canManage)
  if (!units.length) return null
  const page = (unitId: string, add = false) => '/files?unit=' + unitId + (add ? '&add=1' : '')
  return <section className="my-links" aria-labelledby="my-links-title">
    <h2 id="my-links-title" className="today-section__title">Committee links</h2>
    <div className="my-links__grid">{units.map(u => <Card key={u.unitId} className="my-links__unit" aria-label={u.name + ' links'}>
      {units.length > 1 ? <h3>{u.name}</h3> : null}
      {u.links.length ? <ul className="my-links__list">{u.links.map(l => <li key={l.id}>
          <a href={l.url} target="_blank" rel="noopener noreferrer">
            <span>{l.title}<span className="visually-hidden"> (opens in a new tab)</span></span>
            <ExternalLink className="icon" size={14} strokeWidth={1.75} aria-hidden="true" />
          </a>
          <span className="quick-links__domain">{domainOf(l.url)}</span>
        </li>)}</ul> : <p className="my-links__none">Add your Drive folder, trackers and group chats, and {u.name} can open them from here.</p>}
      <div className="my-links__acts">
        {u.canManage ? <Link className="button button--secondary button--sm" to={page(u.unitId, true)}><Plus size={16} strokeWidth={1.75} aria-hidden="true" />Add link</Link> : null}
        {u.links.length ? <Link className="button button--quiet button--sm" to={page(u.unitId)}>{u.total > u.links.length ? `See all ${u.total}` : u.canManage ? 'Manage' : 'See all'}<ArrowRight size={16} strokeWidth={1.75} aria-hidden="true" /></Link> : null}
      </div>
    </Card>)}</div>
  </section>
}
