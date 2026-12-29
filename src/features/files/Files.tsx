import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useRouteLoaderData } from 'react-router'
import { FileText, Link2, Lock, Upload } from 'lucide-react'
import { LoadingState, ErrorState } from '../../components/FeedbackState'
import { Button, Checkbox, Disclosure, SelectField, TextAreaField, TextField, toast } from '../../components/stage'
import type { WorkspaceContext } from '../auth/gateway'
import type { Asset, FileAction, FilesApi, FilesPage } from './api'
import { workingUrl } from '../../../supabase/functions/files/validation'
import { LINK_ACCESS_DEFAULT, checkLink, linkKind } from './links'
import { DriveSource } from '../integrations/drive/DriveSource'
import { formatDateTime } from '../shared/dates'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import './files.css'

const size = (n: number | null) => n === null ? '' : n < 1048576 ? Math.max(1, Math.round(n / 1024)) + ' KB' : (n / 1048576).toFixed(1) + ' MB'
/** Raw SHA-256 hashes are for MCD reviewers and admins only (owner decision D3). */
const seesHashes = (c: WorkspaceContext | undefined) => !!c && ['mcd.review', 'admin.configure'].some(cap => c.capabilities.includes(cap))

/** `bare`: no heading (when a Disclosure row already names it). `tuckAdd`: the add form starts closed, under the files. */
export function Files({ api, workId, uploadsOnly = false, downloadContext, allowDrive = false, roomEvidence = false, onFinalized, bare = false, tuckAdd = false }: { api: FilesApi; workId: string; uploadsOnly?: boolean; downloadContext?: string; allowDrive?: boolean; roomEvidence?: boolean; onFinalized?: (manifestId: string) => void; bare?: boolean; tuckAdd?: boolean }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined, subject = context ? ('memberId' in context ? context.memberId : context.guestAccessId) : ''
  const driveTerm = allowDrive && !uploadsOnly && context && 'memberId' in context ? context.termId : undefined
  return <FilesBody key={workId + ':' + subject} api={api} workId={workId} uploadsOnly={uploadsOnly} downloadContext={downloadContext} driveTerm={driveTerm} roomEvidence={roomEvidence} onFinalized={onFinalized} hashes={seesHashes(context)} bare={bare} tuckAdd={tuckAdd} />
}

function FilesBody({ api, workId, uploadsOnly = false, downloadContext, driveTerm, roomEvidence, onFinalized, hashes, bare, tuckAdd }: { api: FilesApi; workId: string; uploadsOnly?: boolean; downloadContext?: string; driveTerm?: string; roomEvidence: boolean; onFinalized?: (manifestId: string) => void; hashes: boolean; bare: boolean; tuckAdd: boolean }) {
  const [page, setPage] = useState<FilesPage | null>(), [error, setError] = useState(''), [reload, setReload] = useState(0), [accessBusy, setAccessBusy] = useState(false)
  useEffect(() => {
    let active = true
    void api.read(workId).then(r => { if (active) { setPage(r); setError('') } }).catch(() => { if (active) { setPage(undefined); setError('Check your connection and try again.') } })
    return () => { active = false }
  }, [api, workId, reload])
  useAutoRefresh(() => setReload(n => n + 1))
  async function access(a: Asset) {
    setAccessBusy(true)
    try {
      if (a.kind === 'working_link') { const url = await api.open(workId, a.id); window.open(workingUrl(url), '_blank', 'noopener,noreferrer') }
      else {
        const blob = await api.download(downloadContext ?? workId, a.id), url = URL.createObjectURL(blob), link = document.createElement('a')
        link.href = url; link.download = a.mime_type === 'application/pdf' ? 'download.pdf' : a.mime_type === 'image/png' ? 'download.png' : 'download.jpg'; link.click()
        setTimeout(() => URL.revokeObjectURL(url), 1000)
      }
    } catch { toast('Couldn\'t open this file. It may have moved, or your access changed. Try again.', { tone: 'error' }) }
    finally { setAccessBusy(false) }
  }
  const title = roomEvidence ? 'School reservation evidence' : uploadsOnly ? 'Receipt files' : 'Files and links'
  const heading = bare ? null : <h2 className="fl__h">{title}</h2>
  if (error) return <>{heading}<ErrorState title="Couldn't load files" description={error} action={<Button variant="secondary" onClick={() => setReload(n => n + 1)}>Try again</Button>} /></>
  if (page === undefined) return <>{heading}<LoadingState title="Loading files" rows={2} /></>
  if (page === null) return <>{heading}<p className="muted">You need access to this work to see its files.</p></>
  const nameOf = (id: string) => page.assets.find(a => a.id === id)?.filename
  const adding = <>
    <p className="fl__lead">{page.canEdit ? roomEvidence ? 'Upload the school record, then finalize it for this booking.' : uploadsOnly ? 'Upload your receipts, then finalize them.' : 'Paste links to the working files here for everyone on the task. Uploads are for PDFs and images you want to keep a fixed copy of.' : 'You can view and download these files.'}</p>
    {page.canEdit && driveTerm && api.drive ? <DriveSource api={api.drive} term={driveTerm} work={workId} version={page.workVersion} onSaved={() => setReload(value => value + 1)} /> : null}
  </>
  const editor = page.canEdit ? <FileEditor api={api} workId={workId} page={page} uploadsOnly={uploadsOnly} guardPending={roomEvidence} onSaved={(kind, value) => { setReload(n => n + 1); if (kind === 'finalize' && typeof value.manifestId === 'string') onFinalized?.(value.manifestId) }} /> : null
  return <section className={'fl' + (bare ? '' : ' fl--panel')} aria-label={title}>
    {heading}
    {tuckAdd ? null : adding}
    {page.assets.length === 0 ? <p className="muted fl__empty">No files yet. Add a link or upload one, and everyone on this work can open it.</p>
      : <ul className="fl__list">{page.assets.map(a => <li key={a.id} className="fl__row">
        <span className="fl__ic" aria-hidden="true">{a.kind === 'working_link' ? <Link2 /> : a.state === 'finalized' ? <Lock /> : <FileText />}</span>
        <div className="fl__txt">
          <b>{a.filename}</b>
          <span>{a.kind === 'working_link' ? `Link · version ${a.version} · ${a.source_label}` : `${a.state === 'finalized' ? 'Finalized' : 'Uploaded, not finalized yet'} · version ${a.version} · ${size(a.size_bytes)}`}</span>
          {a.kind === 'working_link' && a.access_notes !== LINK_ACCESS_DEFAULT ? <span>Who can open it: {a.access_notes}</span> : null}
          {a.kind === 'upload' && hashes ? <details className="fl__tech"><summary>Technical details</summary><p className="record-text">SHA-256: <code>{a.sha256}</code></p></details> : null}
        </div>
        <Button variant="secondary" size="sm" disabled={accessBusy} onClick={() => access(a)}>{a.kind === 'working_link' ? 'Open' : 'Download'}</Button>
      </li>)}</ul>}
    {!uploadsOnly && page.manifests.length ? <div className="fl__sets"><h3>Finalized sets</h3>
      <ul className="fl__list">{page.manifests.map(m => <li key={m.id} className="fl__row">
        <span className="fl__ic" aria-hidden="true"><Lock /></span>
        <div className="fl__txt"><b>{m.entries.map(e => nameOf(e.assetId) ?? (e.source ? e.source.label : 'File')).join(', ')}</b>
          <span>Finalized {formatDateTime(m.created_at)} · {m.entries.length} {m.entries.length === 1 ? 'file' : 'files'} · {size(m.size_bytes)}</span>
          {hashes ? <details className="fl__tech"><summary>Technical details</summary><p className="record-text">Set {m.id} · SHA-256: <code>{m.sha256}</code></p>
            <ul>{m.entries.map(e => <li key={e.assetId}><p className="record-text">File {e.assetId} · {size(e.size)} · SHA-256 <code>{e.sha256}</code></p>{e.source ? <p className="record-text">Copy of link version {e.source.version} · {e.source.label}</p> : null}</li>)}</ul></details> : null}
        </div>
      </li>)}</ul></div> : null}
    {tuckAdd && page.canEdit ? <Disclosure title="Add a link or file" icon={<Link2 aria-hidden="true" />}><div className="fl">{adding}{editor}</div></Disclosure> : tuckAdd ? null : editor}
  </section>
}

function FileEditor({ api, workId, page, onSaved, uploadsOnly, guardPending }: { api: FilesApi; workId: string; page: FilesPage; onSaved: (kind: FileAction['kind'], value: Record<string, unknown>) => void; uploadsOnly: boolean; guardPending: boolean }) {
  const fid = useId(), form = useRef<HTMLFormElement>(null), pending = useRef<{ input: FileAction; key: string } | null>(null)
  const [busy, setBusy] = useState<FileAction['kind'] | null>(null), [uncertain, setUncertain] = useState(false), [conflict, setConflict] = useState(false), [error, setError] = useState(''), [selected, setSelected] = useState<string[]>([])
  const [baseVersion, setBaseVersion] = useState(page.workVersion)
  const [sourceVersion, setSourceVersion] = useState<number | null>(null), [snapshotVersion, setSnapshotVersion] = useState<number | null>(null)
  async function send(input: FileAction) {
    const p = pending.current ?? { input, key: crypto.randomUUID() }
    pending.current = p
    setBusy(p.input.kind); setError('')
    const result = await api.execute(p.input, p.key)
    setBusy(null)
    if (!result.ok) {
      setError(result.error.message); setUncertain(result.error.retryable); setConflict(['stale_version', 'conflict', 'idempotency_conflict'].includes(result.error.kind))
      if (!result.error.retryable) pending.current = null
      toast(result.error.retryable ? 'Couldn\'t confirm that. Try again.' : result.error.message, { tone: 'error' })
      return false
    }
    pending.current = null; setUncertain(false)
    if (p.input.kind === 'finalize') setSelected([])
    const fields = p.input.kind === 'upload' ? ['file', 'source'] : p.input.kind === 'link' ? ['existing', 'url', 'name', 'notes', 'label'] : []
    for (const name of fields) { const control = form.current?.elements.namedItem(name) as HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement | null; if (control) control.value = '' }
    if (p.input.kind === 'upload') setSnapshotVersion(null)
    if (p.input.kind === 'link') setSourceVersion(null)
    setBaseVersion(page.workVersion)
    toast(p.input.kind === 'upload' ? 'File uploaded.' : p.input.kind === 'finalize' ? 'Files finalized.' : 'Link saved.')
    onSaved(p.input.kind, result.value)
    return true
  }
  function act(action: 'upload' | 'finalize' | 'link') {
    if (!form.current) return Promise.resolve(false)
    const data = new FormData(form.current)
    try {
      if (action === 'upload') {
        const file = data.get('file')
        if (!(file instanceof File) || !file.size || file.size > 5242880) throw new Error('Choose a PDF, JPEG or PNG no larger than 5 MB.')
        const source = page.assets.find(a => a.id === data.get('source'))
        return send({ kind: 'upload', workId, version: baseVersion, file, sourceId: source?.id ?? null, sourceVersion: snapshotVersion })
      }
      if (action === 'finalize') return send({ kind: 'finalize', workId, version: baseVersion, assetIds: selected })
      const existing = page.assets.find(a => a.id === data.get('existing'))
      const url = checkLink(String(data.get('url') ?? ''))
      const text = (k: string) => String(data.get(k) ?? '').trim()
      return send({ kind: 'link', workId, assetId: existing?.id ?? null, version: existing ? sourceVersion ?? 0 : baseVersion, url,
        name: text('name') || existing?.filename || linkKind(url), notes: text('notes') || existing?.access_notes || LINK_ACCESS_DEFAULT, label: text('label') || 'Working copy' })
    } catch (e) {
      setError(e instanceof Error && e.message !== 'File request rejected' ? e.message : 'Use a Google Drive, Docs, Sheets, Slides or Canva file link that starts with https://.')
      return Promise.resolve(false)
    }
  }
  const finalizable = page.assets.filter(a => a.kind === 'upload' && a.origin_work_item_id === workId)
  const locked = !!busy || uncertain || conflict
  return <form className="fl__form" ref={form} onSubmit={(e: FormEvent) => { e.preventDefault(); if (!uploadsOnly && (form.current?.elements.namedItem('url') as HTMLInputElement | null)?.value.trim()) void act('link') }} data-pending-command={guardPending && (!!busy || uncertain)}>
    {error ? <p className="field-error" role="alert">{error}{conflict ? ' What you typed is still here. Copy any notes, then reload the page to see the latest version.' : ''}</p> : null}
    {uncertain ? <Button variant="secondary" size="sm" onClick={() => pending.current ? send(pending.current.input) : false}>Try again</Button> : null}
    <fieldset disabled={locked} className="fl__fs">
      {!uploadsOnly ? <div className="fl__quick">
        <div className="fl__quickrow">
          <TextField placeholder="https://drive.google.com/..." id={fid + '-url'} name="url" type="url" inputMode="url" maxLength={2048} label="Add a link" hint="Paste a link to a Drive folder or file, a Google Doc, Sheet or Form, or a Canva design, then press Add link." onChange={() => setError('')} />
          <TextField placeholder="Example: Sponsor list" id={fid + '-name'} name="name" maxLength={160} label="Name it (optional)" hint="For example Run sheet. If you leave this empty, we use the file type." />
        </div>
        <Disclosure title="More details" flush>
          <div className="fl__stack">
            <SelectField id={fid + '-existing'} name="existing" label="Is this a new version of a link already here?" onChange={e => setSourceVersion(page.assets.find(a => a.id === e.target.value)?.version ?? null)}>
              <option value="">No, it's a new link</option>{page.assets.filter(a => a.kind === 'working_link' && a.origin_work_item_id === workId).map(a => <option key={a.id} value={a.id}>{a.filename} · version {a.version}</option>)}
            </SelectField>
            <TextAreaField placeholder="Example: Logistics owns it, and the core team can open it" id={fid + '-notes'} name="notes" maxLength={2000} label="Who owns it and who can open it" hint="If you leave this empty, it says the file's own sharing settings apply." />
            <TextField placeholder="Example: Final, 12 March" id={fid + '-label'} name="label" maxLength={120} label="Version label" hint="For example Final v3. If you leave this empty, it says Working copy." />
          </div>
        </Disclosure>
        <div><Button variant="secondary" icon={<Link2 size={18} aria-hidden="true" />} pending={busy === 'link'} pendingLabel="Adding…" onClick={() => act('link')}>Add link</Button></div>
      </div> : null}
      <div className="card card--flush fl__tools">
      <Disclosure title="Upload a file" icon={<Upload aria-hidden="true" />}>
        <div className="fl__stack">
          <div className="form-field"><label htmlFor={fid + '-file'}>PDF, JPEG or PNG, up to 5 MB</label><input id={fid + '-file'} type="file" name="file" accept=".pdf,.jpg,.jpeg,.png" /></div>
          {!uploadsOnly ? <SelectField id={fid + '-source'} name="source" label="Is it a copy of a linked file?" onChange={e => setSnapshotVersion(page.assets.find(a => a.id === e.target.value)?.version ?? null)}>
            <option value="">No</option>{page.assets.filter(a => a.kind === 'working_link').map(a => <option key={a.id} value={a.id}>{a.filename} · version {a.version}</option>)}
          </SelectField> : null}
          <p className="field-hint">Export the file yourself and upload it here. Some complex PDFs or PNGs may be rejected.</p>
          <Button variant="secondary" pending={busy === 'upload'} pendingLabel="Uploading…" onClick={() => act('upload')}>Upload file</Button>
        </div>
      </Disclosure>
      {finalizable.length ? <Disclosure title="Finalize files" icon={<Lock aria-hidden="true" />} meta={String(finalizable.length)}>
        <div className="fl__stack">
          <p className="field-hint">Finalizing keeps a fixed copy that can't change later.</p>
          {finalizable.map(a => <Checkbox key={a.id} checked={selected.includes(a.id)} label={a.filename} hint={size(a.size_bytes)} onChange={e => setSelected(e.target.checked ? [...selected, a.id] : selected.filter(id => id !== a.id))} />)}
          <Button variant="secondary" disabled={!selected.length} pending={busy === 'finalize'} pendingLabel="Finalizing…" onClick={() => act('finalize')}>Finalize {selected.length || ''} {selected.length === 1 ? 'file' : 'files'}</Button>
        </div>
      </Disclosure> : null}
      </div>
    </fieldset>
  </form>
}
