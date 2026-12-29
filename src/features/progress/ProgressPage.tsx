import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { followRead } from '../../lib/readCache'
import { useRouteLoaderData } from 'react-router'
import { Link2, Pencil, Trash2 } from 'lucide-react'
import { Button, CopyLine, SelectField, Sheet, TextAreaField, TextField, confirmSheet, toast } from '../../components/stage'
import { EmptyState, ErrorState, LoadingState } from '../../components/FeedbackState'
import { NotSwitchedOn } from '../../components/illustrations'
import { formatDateTime } from '../../lib/format'
import { appPath } from '../../lib/basePath'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import { IconButton, SectionCard } from '../speaker-portal/event-ui'
import type { Progress, ProgressApi, Stage, StageStatus } from './api'
import { StageSummary, StageTrack, stageLabel, statusLabel } from './StageTrack'
import './progress.css'

type Load = { state: 'loading' } | { state: 'ready'; data: Progress } | { state: 'missing' } | { state: 'error' }

/** The adviser link as a full URL. The token sits after "#" so it never reaches a server log. */
export const adviserUrl = (token: string) => `${window.location.origin}${appPath('/adviser')}#${token}`

/** Event view "Progress": topic and speaker stages plus dated updates, and (admins) the adviser link. */
export function ProgressPage({ api }: { api?: ProgressApi }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext | undefined
  if (!context || isGuest(context)) return null
  if (!api) return <EmptyState illustration={<NotSwitchedOn />} title="Project progress isn't switched on yet" description="Ask WebDev to finish setting it up." />
  return <ProgressContent key={context.termId} api={api} termId={context.termId} />
}

function useRequestId() {
  const ref = useRef<string | null>(null)
  return { get: () => (ref.current ??= crypto.randomUUID()), done: () => { ref.current = null } }
}

function ProgressContent({ api, termId }: { api: ProgressApi; termId: string }) {
  const [load, setLoad] = useState<Load>({ state: 'loading' })
  const [revision, setRevision] = useState(0)
  const [editing, setEditing] = useState<Stage | null>(null)
  useEffect(() => {
    return followRead('progress.read', [termId], () => api.readProgress(termId),
      read => setLoad(read.kind === 'ok' ? { state: 'ready', data: read.value } : { state: 'missing' }),
      () => setLoad(current => current.state === 'ready' ? current : { state: 'error' }), revision)
  }, [api, termId, revision])

  if (load.state === 'loading') return <LoadingState title="Loading project progress" />
  if (load.state === 'missing') return <EmptyState illustration={<NotSwitchedOn />} title="Project progress isn't switched on yet" description="Ask WebDev to finish setting it up." />
  if (load.state === 'error') return <ErrorState title="Couldn't load project progress" description="Check your connection, then try again." action={<Button variant="secondary" onClick={() => { setLoad({ state: 'loading' }); setRevision(r => r + 1) }}>Try again</Button>} />
  const data = load.data
  const patch = (next: Partial<Progress>) => setLoad({ state: 'ready', data: { ...data, ...next } })

  return <div className="pg-page">
    <SectionCard title="Topic and speakers">
      <p>This shows where the event stands for the adviser and the team. {data.canEdit ? 'Edit a stage when it moves.' : 'Admins and the Talent Management and ProgAct heads keep this up to date.'}</p>
      <StageSummary stages={data.stages} />
      <StageTrack stages={data.stages} action={data.canEdit
        ? stage => <IconButton label={`Edit ${stageLabel[stage.stage].toLowerCase()}`} icon={<Pencil />} onClick={() => setEditing(stage)} />
        : undefined} />
    </SectionCard>
    <Updates api={api} termId={termId} data={data} onChange={patch} />
    {data.canShare ? <AdviserLink api={api} termId={termId} data={data} onChange={share => patch({ share })} /> : null}
    {editing ? <StageSheet api={api} termId={termId} stage={editing} onClose={() => setEditing(null)}
      onSaved={saved => { patch({ stages: data.stages.map(s => s.stage === saved.stage ? saved : s) }); setEditing(null) }}
      onStale={() => { setEditing(null); setRevision(r => r + 1) }} /> : null}
  </div>
}

function StageSheet({ api, termId, stage, onClose, onSaved, onStale }: {
  api: ProgressApi; termId: string; stage: Stage; onClose: () => void; onSaved: (stage: Stage) => void; onStale: () => void
}) {
  const id = useId()
  const request = useRequestId()
  const [status, setStatus] = useState<StageStatus>(stage.status)
  const [target, setTarget] = useState(stage.targetOn ?? '')
  const [note, setNote] = useState(stage.note ?? '')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    if (busy) return
    setBusy(true)
    const result = await api.saveStage(termId, stage, { status, targetOn: target || null, note: note.trim() || null }, request.get())
    setBusy(false)
    if (result.ok) { request.done(); toast(`${stageLabel[stage.stage]} saved`); onSaved(result.value); return }
    request.done()
    if (result.error.kind === 'stale_version') { toast('Someone else just changed this stage. Here is the latest.', { tone: 'error' }); onStale(); return }
    toast(result.error.message, { tone: 'error' })
  }
  return <Sheet open onClose={onClose} title={`${stage.stage.startsWith('topic') ? 'Topic' : 'Speakers'}: ${stageLabel[stage.stage]}`}
    description="The adviser sees this on the read-only page."
    footer={<Button type="submit" form={id} pending={busy}>Save stage</Button>}>
    <form id={id} className="pg-form" onSubmit={submit}>
      <SelectField id={id + '-status'} label="Status" value={status} onChange={e => setStatus(e.target.value as StageStatus)}>
        {(Object.keys(statusLabel) as StageStatus[]).map(s => <option key={s} value={s}>{statusLabel[s]}</option>)}
      </SelectField>
      <TextField id={id + '-target'} label="Target date" hint="Optional" type="date" value={target} onChange={e => setTarget(e.target.value)} />
      <TextAreaField placeholder="Example: The speakers are confirmed" id={id + '-note'} label="Note" hint="Optional. Write one or two lines, like who is shortlisted or what's blocking." maxLength={500} rows={3}
        value={note} onChange={e => setNote(e.target.value)} />
    </form>
  </Sheet>
}

function Updates({ api, termId, data, onChange }: { api: ProgressApi; termId: string; data: Progress; onChange: (next: Partial<Progress>) => void }) {
  const id = useId()
  const request = useRequestId()
  const [body, setBody] = useState('')
  const [busy, setBusy] = useState(false)
  async function post(event: FormEvent) {
    event.preventDefault()
    if (busy || !body.trim()) return
    setBusy(true)
    const result = await api.saveUpdate(termId, null, body.trim(), request.get())
    setBusy(false)
    request.done()
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    setBody('')
    onChange(result.value)
    toast('Update posted')
  }
  async function remove(updateId: string) {
    if (!await confirmSheet({ title: 'Remove this update?', body: 'The adviser and the team will no longer see it.', confirmLabel: 'Remove update', tone: 'danger' })) return
    const result = await api.saveUpdate(termId, updateId, null, crypto.randomUUID())
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    onChange(result.value)
    toast('Update removed')
  }
  return <SectionCard title="Updates" count={data.updates.length}>
    {data.canEdit ? <form className="pg-form" onSubmit={post}>
      <TextAreaField placeholder="Example: We finished the shortlist and will message the speakers next" id={id + '-body'} label="Add an update" hint="Add anything the adviser should know, like decisions, dates or who said yes." maxLength={2000} rows={4}
        value={body} onChange={e => setBody(e.target.value)} />
      <div><Button type="submit" pending={busy} pendingLabel="Posting…" disabled={!body.trim()}>Post update</Button></div>
    </form> : null}
    {data.updates.length === 0
      ? <p className="pg-empty">No updates yet.{data.canEdit ? ' Post the first one above.' : ''}</p>
      : <ul className="pg-updates">
        {data.updates.map(u => <li key={u.id}>
          <div className="pg-update__meta"><strong>{u.author}</strong><span>{formatDateTime(u.createdAt)}</span>
            {data.canEdit && (u.mine || data.canShare) ? <IconButton label="Remove update" tone="danger" icon={<Trash2 />} onClick={() => void remove(u.id)} /> : null}
          </div>
          <p className="pg-update__body">{u.body}</p>
        </li>)}
      </ul>}
  </SectionCard>
}

function AdviserLink({ api, termId, data, onChange }: { api: ProgressApi; termId: string; data: Progress; onChange: (share: Progress['share']) => void }) {
  const [busy, setBusy] = useState(false)
  async function set(enabled: boolean) {
    if (data.share) {
      const ok = await confirmSheet(enabled
        ? { title: 'Make a new link?', body: 'The current link stops working. Send the new one to the adviser.', confirmLabel: 'Make new link' }
        : { title: 'Turn off the adviser link?', body: 'Anyone with the link loses access right away. You can make a new link later.', confirmLabel: 'Turn off link', tone: 'danger' })
      if (!ok) return
    }
    setBusy(true)
    const result = await api.setLink(termId, enabled, crypto.randomUUID())
    setBusy(false)
    if (!result.ok) { toast(result.error.message, { tone: 'error' }); return }
    onChange(result.value)
    toast(enabled ? 'Link ready to copy' : 'Link turned off')
  }
  return <SectionCard title="Adviser link" className="pg-share">
    <p>A read-only page with the stages and updates above. It opens without signing in, which is why you should only send it to the adviser. Only admins see this box.</p>
    {data.share
      ? <>
        <CopyLine value={adviserUrl(data.share.token)} label="Copy link" />
        <p className="pg-step__meta">Made {formatDateTime(data.share.createdAt)}</p>
        <div className="pg-actions">
          <Button variant="secondary" size="sm" pending={busy} onClick={() => set(true)}>Make new link</Button>
          <Button variant="danger" size="sm" onClick={() => set(false)}>Turn off</Button>
        </div>
      </>
      : <div><Button icon={<Link2 />} pending={busy} onClick={() => set(true)}>Create adviser link</Button></div>}
  </SectionCard>
}
