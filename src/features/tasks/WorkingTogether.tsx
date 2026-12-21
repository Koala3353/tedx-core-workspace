import { useEffect, useState, type ReactNode } from 'react'
import { Link, useNavigate } from 'react-router'
import { ArrowRight, Check, CircleDashed, Handshake, MessageSquare, PackageCheck, Users, Waypoints } from 'lucide-react'
import { Button, Disclosure, Sheet } from '../../components/stage'
import { InlineError, Skeleton } from '../../components/stage/states'
import { HandoffSubmission, TaskHandoffs } from '../handoffs/HandoffScreens'
import type { HandoffsApi } from '../handoffs/api'
import { SynergyForm } from '../synergies/SynergyForm'
import type { SynergiesApi, SynergyOptions } from '../synergies/api'
import type { FilesApi } from '../files/api'
import { firstName, joinFirstNames } from '../who-to-ask/askPerson'
import { Dependencies } from './Dependencies'
import type { DependenciesApi } from './dependenciesApi'
import type { TaskItem, TaskOptions } from './api'
import type { TaskSpot } from './TaskGuide'

type Need = { ok: boolean | null; text: ReactNode; fix?: ReactNode }

/** A short "what you need" list: a tick for what's in place, an open circle and how to sort it for what isn't. */
function Needs({ items, label }: { items: Need[]; label: string }) {
  return <ul className="tw-needs" aria-label={label}>{items.map((n, i) => <li key={i} data-ok={n.ok === true || undefined} data-unknown={n.ok === null || undefined}>
    {n.ok ? <Check aria-hidden="true" /> : <CircleDashed aria-hidden="true" />}
    <span><span className="visually-hidden">{n.ok ? 'Done: ' : n.ok === null ? '' : 'Not yet: '}</span>{n.text}{!n.ok && n.fix ? <span className="tw-needs__fix">{n.fix}</span> : null}</span>
  </li>)}</ul>
}

const dayOf = (item: TaskItem) => (item.dueOn ?? item.dueAt ?? '').slice(0, 10)

/**
 * "Working with other committees": the three ways one task touches another committee, each saying in
 * plain words what it does, what it needs, and how to sort what's missing. The server still decides.
 */
export function WorkingTogether({ item, me, options, termId, guest, handoffs, synergies, dependencies, files, open, onOpen, onGo, onEdit, onPendingChange, onSaved, filesEpoch }: {
  item: TaskItem; me: string | null; options: TaskOptions | null; termId: string; guest: boolean
  handoffs?: HandoffsApi; synergies?: SynergiesApi; dependencies?: DependenciesApi; files?: FilesApi
  /** Which option is open (so "What to do next" can open one). */
  open: 'ask' | 'handoff' | 'needs' | null; onOpen: (which: 'ask' | 'handoff' | 'needs' | null) => void
  onGo: (to: TaskSpot) => void; onEdit?: () => void; onPendingChange: (pending: boolean) => void; onSaved: () => void; filesEpoch: number
}) {
  const heads = (item.reviewers ?? []).filter(r => r.id !== me)
  const headName = heads.length ? joinFirstNames(heads) : 'your committee head'
  const [expanded, setExpanded] = useState(false)
  // Most member tasks never involve another committee, so for members nothing is spelled out until they ask for it.
  const quiet = !item.canManage && !item.dependencyBlocked && open === null && !expanded
  if (quiet) return <section className="td-block tw tw--quiet" aria-label="Working with other committees" tabIndex={-1} id={'together-' + item.id}>
    <button type="button" className="tw-quiet" onClick={() => setExpanded(true)} aria-expanded="false">
      <Users aria-hidden="true" /><span><strong>Need another committee?</strong><small>Ask them for something, hand this off, or wait on their work.</small></span><ArrowRight aria-hidden="true" />
    </button>
  </section>
  return <section className="td-block tw" aria-labelledby={'tw-' + item.id} tabIndex={-1} id={'together-' + item.id}>
    <div className="td-block__head"><h2 id={'tw-' + item.id}><Users aria-hidden="true" />Working with other committees</h2></div>
    <p className="tw-lead">There are three ways this task can involve another committee. Open one to see what it does and what you need.</p>
    <div className="tw-list">
      {synergies && !guest ? <Disclosure title="Ask another committee for something" icon={<Handshake aria-hidden="true" />} open={open === 'ask'} onOpenChange={o => onOpen(o ? 'ask' : null)}>
        <AskOption item={item} termId={termId} api={synergies} headName={headName} canManage={item.canManage} onGo={onGo} onEdit={onEdit} />
      </Disclosure> : null}
      {handoffs && !guest ? <Disclosure title="Hand this off to another committee" icon={<PackageCheck aria-hidden="true" />} open={open === 'handoff'} onOpenChange={o => onOpen(o ? 'handoff' : null)}>
        <HandoffOption item={item} me={me} termId={termId} api={handoffs} files={files} onGo={onGo} onPendingChange={onPendingChange} filesEpoch={filesEpoch} />
      </Disclosure> : null}
      {dependencies ? <Disclosure title="This needs something first" icon={<Waypoints aria-hidden="true" />} open={open === 'needs'} onOpenChange={o => onOpen(o ? 'needs' : null)}
        meta={item.dependencyBlocked ? 'Waiting' : undefined}>
        <p className="tw-what">Link a task that has to finish before this one, for example work you're waiting on from another committee. While it's open, this task can't be finished.</p>
        {!item.canManage ? <p className="tw-who">Only heads can add or remove these links. Tell {headName} which task you're waiting on.</p> : null}
        <Dependencies api={dependencies} id={item.id} onPendingChange={onPendingChange} onSaved={onSaved} />
      </Disclosure> : null}
    </div>
    {options && !guest ? <p className="tw-foot"><Link to="/working-together">All requests between committees<ArrowRight aria-hidden="true" /></Link></p> : null}
  </section>
}

/**
 * Requests ("synergies") start from a deliverable, and only its lead committee's heads can send one.
 * Instead of a checklist of rules, each person sees one plain sentence and the one step that moves
 * them forward: a head puts the task in a deliverable, a member tells their head, a ready head asks.
 */
function AskOption({ item, termId, api, headName, canManage, onGo, onEdit }: {
  item: TaskItem; termId: string; api: SynergiesApi; headName: string; canManage: boolean; onGo: (to: TaskSpot) => void; onEdit?: () => void
}) {
  const navigate = useNavigate()
  const parentId = item.parentId
  const [state, setState] = useState<{ key: string; options: SynergyOptions | null; error: boolean }>()
  const [reload, setReload] = useState(0)
  const [sheet, setSheet] = useState(false)
  const key = (parentId ?? '') + ':' + reload
  useEffect(() => {
    if (!parentId) return
    let live = true
    void api.options(termId, parentId).then(o => { if (live) setState({ key, options: o, error: false }) }, () => { if (live) setState({ key, options: null, error: true }) })
    return () => { live = false }
  }, [api, termId, parentId, key])
  const current = state?.key === key ? state : undefined
  const ready = !!current?.options
  const tell = <Button variant="secondary" icon={<MessageSquare aria-hidden="true" />} onClick={() => onGo('updates')}>Tell {headName}</Button>
  const openDeliverable = parentId ? <Link className="button button--quiet button--sm" to={'/deliverables/' + parentId}>Open the deliverable</Link> : null

  if (!parentId) return <div className="tw-opt">
    {canManage ? <>
      <p className="tw-what">Ask another committee to do part of this work. Requests go out from a deliverable, so put this task in one first.</p>
      <p className="tw-hint">A deliverable is a bigger piece of work your committee owns, like an event booth or a video. Tasks are the steps inside it.</p>
      <div className="tw-acts">
        {onEdit ? <Button variant="secondary" onClick={onEdit}>Put it in a deliverable</Button> : null}
        <Link className="button button--quiet button--sm" to="/deliverables">See deliverables</Link>
      </div>
    </> : <>
      <p className="tw-what">If you need something from another committee, a head sends that request. Post an update saying what you need, and {headName} can send it.</p>
      <div className="tw-acts">{tell}</div>
    </>}
  </div>

  return <div className="tw-opt">
    {!current ? <Skeleton rows={1} variant="lines" label="Checking if you can send a request" /> : null}
    {current?.error ? <InlineError title="Couldn't check this" description="Nothing was sent. Please try again." onRetry={() => setReload(n => n + 1)} noDeveloper /> : null}
    {ready ? <p className="tw-what">They agree to do a piece of work for you. When their head accepts, it becomes a task on their side with a person on it, and you can follow it here.</p> : null}
    {current && !current.error && !ready ? <p className="tw-what">Only heads of the committee leading this deliverable can send requests. Post an update saying what you need, and {headName} can send it.</p> : null}
    <div className="tw-acts">
      {ready ? <Button variant="secondary" icon={<Handshake aria-hidden="true" />} onClick={() => setSheet(true)}>Ask a committee</Button> : null}
      {current && !current.error && !ready ? tell : null}
      {openDeliverable}
    </div>
    {ready ? <Sheet open={sheet} onClose={() => setSheet(false)} wide title="Ask another committee" description="Their head accepts, declines or suggests changes. You'll get a note either way.">
      <SynergyForm api={api} options={current!.options!} parentId={parentId} initial={{ output: item.title, dueOn: dayOf(item), reason: `For the task "${item.title}".` }}
        onRefresh={() => setReload(n => n + 1)} onSaved={r => { setSheet(false); void navigate('/working-together/' + r.agreementId) }} />
    </Sheet> : null}
  </div>
}

/** Hand-offs: finished files or working links from the person who set the task to someone in another committee. */
function HandoffOption({ item, me, termId, api, files, onGo, onPendingChange, filesEpoch }: {
  item: TaskItem; me: string | null; termId: string; api: HandoffsApi; files?: FilesApi; onGo: (to: TaskSpot) => void; onPendingChange: (pending: boolean) => void; filesEpoch: number
}) {
  const owner = !!me && item.ownerId === me
  const done = item.state === 'done'
  const [attached, setAttached] = useState<{ sets: number; links: number } | null>(null)
  const [sheet, setSheet] = useState(false)
  useEffect(() => {
    if (!files) return
    let live = true
    void files.read(item.id).then(page => { if (live) setAttached(page ? { sets: page.manifests.length, links: page.assets.filter(a => a.kind === 'working_link' && a.state === 'working').length } : null) }, () => { if (live) setAttached(null) })
    return () => { live = false }
  }, [files, item.id, filesEpoch])
  const ownerFirst = item.ownerName ? firstName(item.ownerName) : 'the person who set it'
  const count = attached ? attached.sets + attached.links : null
  const ready = owner && done && count !== 0
  const attachedText = !attached || !count ? 'Files or links attached' : `Files or links attached (${[attached.sets ? `${attached.sets} finalized ${attached.sets === 1 ? 'set' : 'sets'}` : '', attached.links ? `${attached.links} ${attached.links === 1 ? 'link' : 'links'}` : ''].filter(Boolean).join(', ')})`
  return <div className="tw-opt">
    <p className="tw-what">When this task is done, send its finished files or links to someone in another committee so they can carry on. It stays yours until they accept.</p>
    <Needs label="What you need to hand it off" items={[
      { ok: owner, text: owner ? 'You set this task' : <>Hand-offs come from the person who set the task: {item.ownerName ?? 'its owner'}</>,
        fix: <>{item.assigneeId === me ? `When you're done, ${ownerFirst} can hand it off.` : `${ownerFirst.charAt(0).toUpperCase() + ownerFirst.slice(1)} can hand it off once it's done.`} <button type="button" className="td-link" onClick={() => onGo('updates')}>Post an update</button> to ask.</> },
      { ok: done, text: 'Done', fix: <>Mark the task done first, because hand-offs open only once it's done.</> },
      { ok: count === null ? null : count > 0, text: attachedText,
        fix: <>Upload files and press Finalize, or add a Drive, Docs or Sheets link. <button type="button" className="td-link" onClick={() => onGo('files')}>Go to Files</button></> },
      { ok: true, text: <>Someone to receive it: any head of another committee, or the person whose task waits for this one. If they have no task yet, you can create one for them as you send it.</> },
    ]} />
    <TaskHandoffs bare api={api} termId={termId} id={item.id} canStart={false} />
    <div className="tw-acts">
      <Button variant="secondary" icon={<PackageCheck aria-hidden="true" />} disabled={!ready} aria-describedby={ready ? undefined : 'handoff-why-' + item.id} onClick={() => setSheet(true)}>Start a hand-off</Button>
    </div>
    {!ready ? <p className="tw-why" id={'handoff-why-' + item.id}>{!owner ? `Only ${ownerFirst} can start a hand-off for this task.` : !done ? 'You can start once the task is marked done.' : 'Add files or a link first.'}</p> : null}
    {ready ? <Sheet open={sheet} onClose={() => setSheet(false)} wide title="Hand this off" description="Pick the finished files or links and who gets them. Then they can accept it, ask for changes or decline, but it stays yours until they accept.">
      <HandoffSubmission heading={false} api={api} sourceId={item.id} prefill={{ output: item.title, dueOn: dayOf(item) }} onPendingChange={onPendingChange} />
    </Sheet> : null}
  </div>
}
