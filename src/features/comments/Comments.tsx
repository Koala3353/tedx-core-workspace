import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useRouteLoaderData } from 'react-router'
import { History, MessageSquare, Pencil, SendHorizontal } from 'lucide-react'
import { Avatar, Button, Checkbox, Disclosure, Sheet, TextAreaField, TextField, confirmSheet, toast } from '../../components/stage'
import { LoadingState, ErrorState } from '../../components/FeedbackState'
import type { WorkspaceContext } from '../auth/gateway'
import { formatDateTime } from '../shared/dates'
import { Pager } from '../shared/Pager'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import type { CommentsApi, CommentPage, CommentItem, CommentHistory, CommentInput, Candidate } from './api'
import './comments.css'

const stamp = (value: string) => formatDateTime(value)

/**
 * A compact updates thread: the latest few, "See all", and a composer that opens in a sheet
 * (mentions and drafts live inside it). `quickUpdate` is the task flavour ("Updates").
 */
export function Comments({ api, workId, quickUpdate = false }: { api: CommentsApi; workId: string; quickUpdate?: boolean }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  const subject = context ? ('memberId' in context ? context.memberId : context.guestAccessId) : ''
  return <Thread key={workId + ':' + subject} api={api} workId={workId} quickUpdate={quickUpdate} />
}

function Thread({ api, workId, quickUpdate }: { api: CommentsApi; workId: string; quickUpdate: boolean }) {
  const headingId = useId()
  const [page, setPage] = useState(1), [reload, setReload] = useState(0)
  const [loaded, setLoaded] = useState<{ key: string; data: CommentPage | null; error: boolean } | null>(null)
  const [all, setAll] = useState(false)
  const [composing, setComposing] = useState(false)
  const [editing, setEditing] = useState<CommentItem | null>(null)
  const seen = useRef<Set<string> | null>(null)
  const key = page + ':' + reload
  useEffect(() => {
    let live = true
    void api.read(workId, page).then(data => { if (live) setLoaded({ key, data, error: false }) }).catch(() => { if (live) setLoaded(prev => prev && !prev.error ? prev : { key, data: null, error: true }) })
    return () => { live = false }
  }, [api, workId, page, key])
  useAutoRefresh(() => setReload(n => n + 1), { paused: composing || !!editing })
  const data = loaded?.data
  // New rows rise in once; rows that were already there stay still.
  const fresh = new Set<string>()
  if (data) { if (seen.current) for (const c of data.items) if (!seen.current.has(c.id)) fresh.add(c.id); seen.current = new Set(data.items.map(c => c.id)) }
  const title = quickUpdate ? 'Updates' : 'Updates and discussion'
  const items = data?.items ?? []
  const shown = all ? items : items.slice(-3)
  const refresh = () => setReload(n => n + 1)

  return <section className="cm" aria-labelledby={headingId}>
    <div className="cm__head"><h2 id={headingId}><MessageSquare aria-hidden="true" />{title}</h2>{data && data.total ? <span className="cm__n tnum">{data.total}</span> : null}</div>
    {!loaded ? <LoadingState title="Loading updates" rows={2} />
      : loaded.error ? <ErrorState title="Couldn't load updates" description="Check your connection and try again." action={<Button variant="secondary" onClick={refresh}>Try again</Button>} />
      : !data ? <p className="muted cm__empty">You need access to this work to see its updates.</p>
      : <>
        {items.length === 0 ? <p className="muted cm__empty">{quickUpdate ? 'No updates yet. When something changes, post it here and everyone on the task will see it.' : 'Nobody has posted an update yet. You can ask a question or share news about this work.'}</p>
          : <ol className="cm__list">{shown.map(item => <CommentRow key={item.id} api={api} item={item} fresh={fresh.has(item.id)} onEdit={() => setEditing(item)} />)}</ol>}
        {items.length > 3 || data.total > items.length ? <div className="cm__all">
          <button type="button" className="td-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? 'Show the latest only' : `See all ${data.total} updates`}</button>
          {all ? <Pager label="Update pages" page={page} total={data.total} onMove={setPage} /> : null}
        </div> : null}
        {data.canComment ? <button type="button" className="cm__compose" onClick={() => setComposing(true)}>
          <span>{quickUpdate ? 'Add an update' : 'Write an update'}</span><SendHorizontal aria-hidden="true" />
        </button> : <p className="muted cm__empty">You can read these updates but not add any.</p>}
      </>}
    <Sheet open={composing} onClose={() => setComposing(false)} title={quickUpdate ? 'Post an update' : 'New update'}
      description="Everyone on this work can see it. Save a draft to keep it to yourself for now.">
      <Composer api={api} workId={workId} onSaved={draft => { setComposing(false); toast(draft ? 'Draft saved. Only you can see it.' : 'Update posted.'); refresh() }} />
    </Sheet>
    <Sheet open={!!editing} onClose={() => setEditing(null)} title={editing?.state === 'draft' ? 'Your draft' : 'Edit update'}>
      {editing ? <Composer key={editing.id + ':' + editing.version} api={api} workId={workId} item={editing}
        onSaved={() => { setEditing(null); toast('Saved.'); refresh() }} /> : null}
    </Sheet>
  </section>
}

function CommentRow({ api, item, fresh, onEdit }: { api: CommentsApi; item: CommentItem; fresh: boolean; onEdit: () => void }) {
  const [history, setHistory] = useState<{ version: number; rows: CommentHistory[] } | null>(null), [error, setError] = useState('')
  const [open, setOpen] = useState(false)
  const removed = item.state === 'removed' || item.state === 'redacted'
  function toggleHistory() {
    if (open) { setOpen(false); return }
    setOpen(true); setError('')
    if (history?.version === item.version) return
    void api.history(item.id).then(rows => setHistory({ version: item.version, rows })).catch(() => setError('Couldn\'t load the edit history. Try again.'))
  }
  return <li className="cm__row" data-new={fresh || undefined}>
    <Avatar name={item.author} size="sm" />
    <div className="cm__body">
      <p className="cm__who">{item.author}<small><time dateTime={item.createdAt}>{stamp(item.createdAt)}</time>{item.state === 'draft' ? ' · Draft, only you' : ''}{item.version > 1 && !removed ? ' · Edited' : ''}</small></p>
      <p className={'cm__text record-text' + (removed ? ' muted' : '')}>{item.body ?? (item.state === 'redacted' ? 'This update was removed.' : 'Draft deleted.')}</p>
      {item.canEdit || item.canRedact || item.version > 1 || item.evidence.length ? <div className="cm__acts">
        {item.canEdit || item.canRedact ? <button type="button" className="cm__act" onClick={onEdit}><Pencil aria-hidden="true" />{item.state === 'draft' ? 'Open draft' : 'Edit'}</button> : null}
        {item.version > 1 || item.evidence.length ? <button type="button" className="cm__act" aria-expanded={open} onClick={toggleHistory}><History aria-hidden="true" />Edit history</button> : null}
      </div> : null}
      {error ? <p className="field-error" role="alert">{error}</p> : null}
      {open && history?.version === item.version ? <ol className="cm__history">{history.rows.map(h => <li key={h.revision}>
        <p className="muted">Version {h.revision} · {stamp(h.recordedAt)}</p><p className="record-text">{h.body ?? 'Text removed.'}</p>{h.reason ? <p className="muted record-text">Why: {h.reason}</p> : null}
      </li>)}{item.evidence.map((e, i) => <li key={'e' + i}><p className="muted">Version {e.revision} is kept as a record for the {e.purpose} (work version {e.workVersion}).</p></li>)}</ol> : null}
    </div>
  </li>
}

function Composer({ api, workId, item, onSaved }: { api: CommentsApi; workId: string; item?: CommentItem; onSaved: (draft: boolean) => void }) {
  const fieldId = useId()
  const [baseVersion] = useState(item?.version)
  const [body, setBody] = useState(item?.body ?? ''), [reason, setReason] = useState(''), [draft, setDraft] = useState(false), [mentions, setMentions] = useState<string[]>(item?.mentions ?? [])
  const [search, setSearch] = useState(''), [candidates, setCandidates] = useState<Candidate[]>([]), [candidateError, setCandidateError] = useState('')
  const [finding, setFinding] = useState(false), [searched, setSearched] = useState(false)
  const [busy, setBusy] = useState(false), [uncertain, setUncertain] = useState(false), [conflict, setConflict] = useState(false), [error, setError] = useState('')
  const [bodyError, setBodyError] = useState('')
  const pending = useRef<{ input: CommentInput; key: string } | null>(null)
  const action = useRef<CommentInput['action']>('edit')
  const canWrite = !item || item.canEdit

  async function send(input: CommentInput) {
    const request = pending.current ?? { input, key: crypto.randomUUID() }
    pending.current = request
    setBusy(true); setError('')
    const result = await api.execute(request.input, request.key)
    setBusy(false)
    if (!result.ok) {
      setError(result.error.message); setUncertain(result.error.retryable)
      setConflict(['stale_version', 'conflict', 'idempotency_conflict', 'unexpected'].includes(result.error.kind))
      if (!result.error.retryable) pending.current = null
      return false
    }
    pending.current = null; setUncertain(false)
    window.setTimeout(() => onSaved(request.input.draft && request.input.action === 'edit' && !item), 450)
    return true
  }
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    const act = action.current
    if (canWrite && act !== 'remove' && act !== 'redact' && !body.trim()) { setBodyError('Write something first.'); return }
    if (item && act === 'edit' && !reason.trim()) { setError('Say why you are changing it.'); return }
    void send({ workId, commentId: item?.id, version: baseVersion, body, mentions, draft, action: act, reason })
  }
  const locked = busy || uncertain || conflict
  const primaryLabel = item ? 'Save changes' : draft ? 'Save draft' : 'Post update'
  return <form className="cm-form" onSubmit={submit} noValidate>
    <fieldset disabled={locked}>
      <TextAreaField id={fieldId + '-body'} label={item ? 'Update' : 'What changed?'} value={body} maxLength={8000} readOnly={!canWrite} autoFocus={!item}
        error={bodyError || undefined} onChange={e => { setBody(e.target.value); setBodyError('') }} />
      {item && (canWrite || item.canRedact) ? <TextField placeholder="Example: Fixed the wrong date" id={fieldId + '-reason'} label="Why are you changing it?" value={reason} maxLength={2000} onChange={e => setReason(e.target.value)} /> : null}
      {canWrite ? <div className="cm-form__more"><Disclosure title={item ? 'Mentions' : 'Mentions and drafts'} meta={[draft ? 'Draft' : '', mentions.length ? `${mentions.length} picked` : ''].filter(Boolean).join(' · ') || undefined} flush>
        {!item ? <Checkbox checked={draft} onChange={e => setDraft(e.target.checked)} label="Save as a draft" hint="Only you can see it until you publish it." /> : null}
        <div className="cm-form__search">
          <TextField placeholder="Type a name" id={fieldId + '-search'} label="Mention someone" value={search} maxLength={100} onChange={e => setSearch(e.target.value)}
            onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); find() } }} />
          <Button variant="secondary" size="sm" pending={finding} pendingLabel="Searching…" onClick={() => find()}>Search</Button>
        </div>
        {searched ? <p className="muted" role="status">{candidates.length ? `${candidates.length} ${candidates.length === 1 ? 'person' : 'people'} found.` : 'No one on this work matches that name.'}</p> : null}
        {candidateError ? <p className="field-error" role="alert">{candidateError}</p> : null}
        {candidates.map(c => <Checkbox key={c.id} checked={mentions.includes(c.id)} disabled={!mentions.includes(c.id) && mentions.length >= 20} label={c.name}
          onChange={e => setMentions(e.target.checked ? [...mentions, c.id] : mentions.filter(id => id !== c.id))} />)}
        <p className="muted cm-form__note">{mentions.length} mentioned. People aren't notified of mentions yet.</p>
      </Disclosure></div> : null}
    </fieldset>
    {error ? <p className="field-error" role="alert">{error}{conflict ? ' What you typed is still here. Copy it, then close this and reload to see the latest.' : ''}</p> : null}
    <div className="cm-form__actions">
      {uncertain ? <Button block onClick={() => pending.current ? send(pending.current.input) : false} pendingLabel="Trying again…">Try again</Button>
        : canWrite ? <Button block type="submit" pending={busy && action.current === 'edit'} pendingLabel="Posting…" disabled={locked} onClick={() => { action.current = 'edit' }}>{primaryLabel}</Button> : null}
      {item?.canEdit && item.state === 'draft' ? <Button block variant="secondary" type="submit" disabled={locked} onClick={() => { action.current = 'publish' }}>Publish draft</Button> : null}
      {item?.canEdit && item.state === 'draft' ? <Button block variant="danger" disabled={locked} onClick={() => { void (async () => {
        if (await confirmSheet({ title: 'Delete this draft?', body: 'The draft is gone for good. This can\'t be undone.', confirmLabel: 'Delete draft', cancelLabel: 'Keep it', tone: 'danger' }))
          await send({ workId, commentId: item.id, version: baseVersion, body, mentions, draft, action: 'remove', reason: reason || 'Draft deleted' })
      })() }}>Delete draft</Button> : null}
      {item?.canRedact ? <Button block variant="danger" disabled={locked} onClick={() => { void (async () => {
        if (!reason.trim()) { setError('Say why you are removing it.'); return }
        if (await confirmSheet({ title: 'Remove the text of this update?', body: 'People will see that an update was removed, but not what it said.', confirmLabel: 'Remove the text', cancelLabel: 'Keep it', tone: 'danger' }))
          await send({ workId, commentId: item.id, version: baseVersion, body, mentions, draft, action: 'redact', reason })
      })() }}>Remove the text</Button> : null}
    </div>
  </form>
  function find() {
    setCandidates([]); setCandidateError(''); setFinding(true); setSearched(false)
    void api.candidates(workId, search).then(rows => { setCandidates(rows); setSearched(true) }).catch(() => setCandidateError('Couldn\'t search. Try again.')).finally(() => setFinding(false))
  }
}
