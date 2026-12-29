import { useEffect, useState, useSyncExternalStore } from 'react'
import { followRead } from '../../lib/readCache'
import { Link, useRouteLoaderData, useSearchParams } from 'react-router'
import { Check, ExternalLink, Footprints, Hand, Plus, Sparkles, Users } from 'lucide-react'
import { appPath, stripBase } from '../../lib/basePath'
import { useShellServices } from '../../app/shellServices'
import { Button, Card, CopyButton, Disclosure, InlineError, Row, RowList, SectionLoader, StageEmptyState, StatusPill } from '../../components/stage'
import { PersonPicker, personOptions } from '../../components/list'
import { Reveal } from '../../components/Reveal'
import { TextField } from '../../components/TextField'
import { toast } from '../../components/Toast'
import { formatDay } from '../shared/dates'
import { refreshKey, settled } from '../shared/settled'
import { useAutoRefresh } from '../shared/useAutoRefresh'
import { isGuest, type WorkspaceContext } from '../auth/gateway'
import type { PeopleGateway, Person, ProcessContact } from '../people/gateway'
import { useFinDecision } from '../finance/DecisionMemory'
import { learnerRole, type LearnerRole } from '../onboarding/role'
import { useFirstSteps } from '../onboarding/firstSteps'
import { onSetupGate, openSetup, readSetupGate } from '../setup-wizard/gate'
import { replayTour } from '../tutorial/events'
import { FirstStepsList } from './FirstSteps'
import { Jobs } from './Jobs'
import type { Progress, Resource, ResourceCommand, ResourcePage, ResourcesApi } from './api'
import './resources.css'

/** Start here (/resources): the person's first steps, the common jobs, and the guides heads write. */
export function ResourcesPage({ api, people }: { api: ResourcesApi; people?: PeopleGateway }) {
  const context = useRouteLoaderData('workspace') as WorkspaceContext
  if (isGuest(context)) return <GuestStart />
  return <ResourcesHub key={context.termId + context.memberId} api={api} people={people} term={context.termId} identity={context.memberId} role={learnerRole(context)} />
}

function GuestStart() {
  return <div className="resources-page">
    <header className="resources-head"><h1>Start here</h1><p>Your page shows what we need from you, and Event info shows where to be.</p></header>
    <RowList label="Your pages">
      <Row icon={<Check />} title="My part" meta="What we need from you, and when" to="/my-part" />
      <Row icon={<Users />} title="Event info" meta="Where and when, and who to contact" to="/my-part/info" />
      <Row icon={<Hand />} title="Try a sample first" meta="Four presses, and nothing you do there is real" onClick={() => openSetup('places')} />
    </RowList>
  </div>
}

function ResourcesHub({ api, people, term, identity, role }: { api: ResourcesApi; people?: PeopleGateway; term: string; identity: string; role: LearnerRole }) {
  const { gateway } = useShellServices()
  const [params] = useSearchParams(), alias = params.get('alias'), selected = params.get('resource')
  const [epoch, setEpoch] = useState(0)
  const [edit, setEdit] = useState<Resource | null | undefined>(undefined)
  const [state, setState] = useState<{ key: string; value: ResourcePage | null; error: boolean } | null>(null)
  const key = refreshKey(term + identity + '|' + alias, epoch)
  useEffect(() => {
    return followRead('resources.read', [term, alias], () => api.read(term, alias), value => setState({ key, value, error: false }), () => setState({ key, value: null, error: true }), epoch)
  }, [api, term, alias, key, epoch])
  const refresh = () => setEpoch(n => n + 1)
  useAutoRefresh(refresh, { intervalMs: 30_000 })
  const current = settled(state, key), page = current?.value ?? null
  const first = useFirstSteps({ gateway, api, term, who: identity, role, progress: page?.progress ?? null })
  const unfinished = useSyncExternalStore(onSetupGate, () => readSetupGate().status === 'open')
  const guides = <Guides current={current} page={page} selected={selected} api={api} people={people} term={term} identity={identity} edit={edit} setEdit={setEdit} refresh={refresh} />
  const linked = !!alias || !!selected

  return <div className="resources-page">
    <header className="resources-head"><h1>Start here</h1><p>The quickest way to do the usual things.</p></header>
    {/* A link to one guide shows that guide first. */}
    {linked ? guides : null}
    {/* A failed read hides the list; the jobs below never depend on it. */}
    <div className="resources-top" data-alone={first.status === 'hidden' || first.status === 'finished' || (!!current?.error && !page) || undefined}>
      {current?.error && !page ? null : <FirstStepsList state={first} />}
      <Jobs role={role} overview={gateway?.overview} term={term} />
    </div>
    <RowList title="Learn by trying">
      {unfinished ? <Row icon={<Sparkles />} title="Finish setting up" meta="It carries on where you stopped" onClick={() => openSetup()} /> : null}
      <Row icon={<Hand />} title="Try a sample" meta="Open a task, finish it and find a file, with nothing real in it" onClick={() => openSetup('places')} />
      {role === 'head' || role === 'pm' ? <Row icon={<Users />} title={role === 'pm' ? 'Try the project manager pages' : 'Try what heads do'} meta={role === 'pm' ? 'Committees, approvals and setup' : 'Check work, give out a task and add a date'} onClick={() => openSetup('lead')} /> : null}
      <Row icon={<Footprints />} title="Walk through the real pages" meta="A short tour of each place in the menu" onClick={() => replayTour()} />
      <Row icon={<ExternalLink />} title="Brand book" meta="Colours, type and code for posters and the event site, safe to share" href={appPath('/brand-book/')} />
    </RowList>
    {linked ? null : guides}
  </div>
}

function Guides({ current, page, selected, api, people, term, identity, edit, setEdit, refresh }: {
  current: { error: boolean } | null | undefined; page: ResourcePage | null; selected: string | null
  api: ResourcesApi; people?: PeopleGateway; term: string; identity: string
  edit: Resource | null | undefined; setEdit: (next: Resource | null | undefined) => void; refresh: () => void
}) {
  if (!current) return <SectionLoader rows={3} label="Loading guides" />
  if (!page) return <InlineError title="Couldn't load guides" description="Check your connection and try again. Everything else on this page still works." onRetry={refresh} />
  const guides = page.items.filter(guide => !selected || guide.id === selected)
  const canWrite = page.canPublishCore || page.managedUnits.length > 0
  return <>
    <section className="resources-guides" aria-labelledby="guides-title">
      <h2 id="guides-title">Guides and glossary</h2>
      {!guides.length ? <StageEmptyState level={3} compact title="No guides yet" description={canWrite ? 'Write the first how-to or glossary term under Publishing tools below, and members can read it here.' : 'Committee heads publish how-tos and glossary terms here. Until they do, ask your committee head.'} />
        : <div className="resources-list">{guides.map(guide => <Card as="article" key={guide.id} id={'resource-' + guide.id} className="resource-article">
          <p className="resource-kind">{guide.kind === 'glossary' ? 'Glossary' : 'Guide'}{guide.reviewDue ? <StatusPill state="review_due" label="Review due" tone="warn" /> : null}</p>
          <h3><Link to={'/resources?alias=' + guide.alias}>{guide.label}</Link></h3>
          <p className="resource-body">{guide.body}</p>
          {guide.links.length ? <ul className="resource-links">{guide.links.map((link, index) => <li key={index}><Link to={link.href}>{link.label}</Link></li>)}</ul> : null}
          <p className="resource-meta">Kept up to date by {guide.ownerName} · Next check {formatDay(guide.reviewOn)}</p>
          <div className="resource-actions">
            <ProgressButton api={api} term={term} item={'guide:' + guide.id} revision={guide.publishedVersion!} label="Mark as read" doneLabel="Read" previous={page.progress.find(p => p.item === 'guide:' + guide.id && p.revision === guide.publishedVersion)} refresh={refresh} />
            {guide.serviceId ? <Link className="button button--quiet button--sm" to={'/people#process-' + guide.serviceId}>Who handles this</Link> : null}
            <CopyButton value={new URL(appPath('/resources?resource=' + guide.id), window.location.origin).href} label="Copy link" ariaLabel={'Copy a link to ' + guide.label} />
          </div>
        </Card>)}</div>}
    </section>
    {canWrite ? <Disclosure title="Publishing tools" meta={page.drafts.length ? String(page.drafts.length) : undefined}><div className="resources-drafts">
      <p className="muted">Heads can publish guides for their own committee, while admins can publish for everyone.</p>
      <Button variant="secondary" icon={<Plus />} onClick={() => setEdit(null)}>New guide or glossary term</Button>
      {page.drafts.length ? <ul className="resources-draft-list">{page.drafts.map(draft => <li key={draft.id}>
        <span><b>{draft.label}</b><span className="muted">{draft.version !== draft.publishedVersion ? 'Unpublished changes · ' : ''}{draft.reviewDue ? 'Review due' : 'Review ' + formatDay(draft.reviewOn)}</span></span>
        <Button variant="secondary" size="sm" aria-label={'Edit ' + draft.label} onClick={() => setEdit(draft)}>Edit</Button>
      </li>)}</ul> : null}
      {edit !== undefined && (edit === null || page.drafts.some(draft => draft.id === edit.id)) ? <Reveal key={edit?.id ?? 'new'}><Author api={api} term={term} identity={identity} existing={edit} page={page} people={people} close={() => setEdit(undefined)} refresh={refresh} /></Reveal> : null}
    </div></Disclosure> : null}
  </>
}
function ProgressButton({api,term,item,revision,label,doneLabel,state='done',previous,refresh}:{api:ResourcesApi;term:string;item:string;revision:number;label:string;doneLabel:string;state?:'done'|'skipped';previous?:Progress;refresh:()=>void}){
 const mem=useFinDecision<ResourceCommand,{version:number}>(api,term+item+revision,{}),already=previous?.state===state
 if(already)return <span className="resource-state"><Check size={14} strokeWidth={2.25} aria-hidden="true"/>{doneLabel}</span>
 return <Button variant="secondary" size="sm" pendingLabel="Saving…" successLabel={doneLabel} onClick={()=>mem.run({kind:'progress',term,item,revision,state,version:previous?.version??0}).then(r=>{if(r){refresh();return true}toast(mem.error||"Couldn't save that. Please try again.",{tone:'error'});return false})}>{mem.pending?'Try again':label}</Button>
}
function Author({api,term,identity,existing,page,people,close,refresh}:{api:ResourcesApi;term:string;identity:string;existing:Resource|null;page:ResourcePage;people?:PeopleGateway;close:()=>void;refresh:()=>void}){
 const [directory,setDirectory]=useState<{people:Person[];processes:ProcessContact[]}|null>(null),[targetPath,setTargetPath]=useState('');useEffect(()=>{let live=true;if(people)void people.read(term).then(value=>{if(live)setDirectory(value)}).catch(()=>{if(live)setDirectory(null)});return()=>{live=false}},[people,term]);
 const initial={label:existing?.label??'',body:existing?.body??'',alias:existing?.alias??'',ownerId:existing?.ownerId??identity,reviewOn:existing?.reviewOn??'',serviceId:existing?.serviceId??'',scope:existing?.visibility==='unit'?existing.unitId!:page.canPublishCore?'core':page.managedUnits[0]?.id??'',kind:existing?.kind??'guide',essential:String(existing?.essential??false),targets:JSON.stringify(existing?.targets??[]),coreSafe:'false'};
 const mem=useFinDecision<ResourceCommand,{version:number}>(api,term+'resource-author'+(existing?.id??'new'),initial),f=mem.fields,[validation,setValidation]=useState('');const change=(name:string,value:string)=>mem.change({...f,[name]:value});
 async function save(publish:boolean):Promise<boolean>{setValidation('');let targets:unknown;try{targets=JSON.parse(f.targets)}catch{setValidation("One of the related links isn't valid. Remove it, then add it again.");return false}const r=await mem.run({kind:'save',term,id:existing?.id??null,version:existing?.version??0,values:{label:f.label,body:f.body,alias:f.alias,ownerId:f.ownerId,reviewOn:f.reviewOn,serviceId:f.serviceId||null,targets,visibility:f.scope==='core'?'core':'unit',unitId:f.scope==='core'?null:f.scope,kind:f.kind,essential:f.essential==='true',publish,coreSafe:f.coreSafe==='true'}});if(r){toast(publish?'Guide published':'Draft saved');close();refresh();return true}return false}
 return <section className="resource-author" aria-label="Write a guide"><h3>{existing?'Edit '+existing.label:'New guide or glossary term'}</h3><fieldset disabled={mem.locked}>
 <TextField placeholder="Example: How to book a room" id="resource-label" label="Label" required value={f.label} maxLength={240} onChange={e=>change('label',e.target.value)}/><TextField placeholder="Example: event-guide" id="resource-alias" label="Short link name" required hint="Use lowercase letters, numbers and hyphens, like room-booking. Old link names keep working." value={f.alias} onChange={e=>change('alias',e.target.value)}/>
 <label htmlFor="resource-body">What to say (required)</label><textarea placeholder="Example: Fill in the form a week before your meeting, then wait for the email." id="resource-body" required maxLength={12000} value={f.body} onChange={e=>change('body',e.target.value)}/><label htmlFor="resource-owner">Who keeps it up to date</label><PersonPicker id="resource-owner" value={f.ownerId} onChange={value=>change('ownerId',value)} options={personOptions(directory?.people??[],{leadingOptions:!directory?.people.some(p=>p.id===f.ownerId)?[{value:f.ownerId,label:existing?.ownerName??'Current member'}]:[]})}/><TextField id="resource-review" label="Check again on" type="date" required value={f.reviewOn} onChange={e=>change('reviewOn',e.target.value)}/><label htmlFor="resource-service">Related service (optional)</label><select id="resource-service" value={f.serviceId} onChange={e=>change('serviceId',e.target.value)}><option value="">No service selected</option>{f.serviceId&&!directory?.processes.some(p=>p.id===f.serviceId)?<option value={f.serviceId}>Current service (contacts unavailable)</option>:null}{directory?.processes.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
 <label htmlFor="resource-scope">Who can see it</label><select id="resource-scope" disabled={!!existing} value={f.scope} onChange={e=>change('scope',e.target.value)}>{page.canPublishCore?<option value="core">Core members</option>:null}{page.managedUnits.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select><label htmlFor="resource-kind">Type</label><select id="resource-kind" disabled={!!existing} value={f.kind} onChange={e=>change('kind',e.target.value)}><option value="guide">Process guide</option><option value="glossary">Glossary term</option></select><label><input type="checkbox" disabled={!!existing||f.scope!=='core'} checked={f.essential==='true'} onChange={e=>change('essential',String(e.target.checked))}/>Essential guide everyone should read</label><p>Only mark guidance approved after the school confirms its content and owner. Publishing it doesn't count as school approval.</p>
 <TextField placeholder="https://drive.google.com/..." id="resource-target-path" label="Link to related work or a guide (optional)" hint="Paste the workspace link to a task, deliverable or guide you can open. Files then open through their work page." value={targetPath} onChange={e=>setTargetPath(e.target.value)}/><button type="button" className="button button--secondary" onClick={()=>{try{const url=new URL(targetPath,window.location.origin);if(url.origin!==window.location.origin)throw Error();const urlPath=stripBase(url.pathname);const match=urlPath.match(/^\/(tasks|deliverables)\/([0-9a-f-]{36})$/i);const id=match?.[2]??(urlPath==='/resources'?url.searchParams.get('resource'):null);if(!id||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))throw Error();const targets=JSON.parse(f.targets)as Resource['targets'];change('targets',JSON.stringify([...targets,{kind:match?'work':'resource',id}]));setTargetPath('');setValidation('')}catch{setValidation('Use a link to a current task, deliverable or guide in the workspace.')}}}>Add related link</button><ul>{(JSON.parse(f.targets)as Resource['targets']).map((target,index)=><li key={index}>{target.kind==='work'?'Related work':'Related guidance'}<button type="button" className="button button--secondary" onClick={()=>change('targets',JSON.stringify((JSON.parse(f.targets)as Resource['targets']).filter((_,i)=>i!==index)))}>Remove link {index+1}</button></li>)}</ul><p>Readers only see links to work they already have access to.</p><label><input type="checkbox" checked={f.coreSafe==='true'} onChange={e=>change('coreSafe',String(e.target.checked))}/>This text is fine for everyone who can see it, and has nothing copied from private records.</label></fieldset>
 {validation||mem.error?<p role="alert" className="field-error resources-form-error">{validation||mem.error}</p>:null}{mem.pending?<div className="auth-actions"><Button pendingLabel="Saving…" onClick={()=>mem.run().then(r=>{if(r){toast('Saved');close();refresh();return true}return false})}>Try again</Button></div>:<div className="auth-actions"><Button variant="secondary" pendingLabel="Saving…" onClick={()=>save(false)}>Save draft</Button><Button pendingLabel="Publishing…" onClick={()=>save(true)}>Publish</Button><Button variant="quiet" onClick={close}>Close</Button></div>}</section>
}
