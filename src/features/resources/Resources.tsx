import {formatDay} from '../shared/dates'
import{useAutoRefresh}from'../shared/useAutoRefresh'
import {PersonPicker,personOptions} from '../../components/list'
import {toast} from '../../components/Toast'
import {Reveal} from '../../components/Reveal'
import {refreshKey,settled} from '../shared/settled'
import type {ReactNode} from 'react'
import { appPath, stripBase } from '../../lib/basePath'
import {useEffect,useState} from 'react'
import {Link,useRouteLoaderData,useSearchParams} from 'react-router'
import {Button,Card,ChecklistProgress,CopyButton,Disclosure,InlineError,Row,RowList,Skeleton,StageEmptyState,StatusPill} from '../../components/stage'
import {Check,LifeBuoy,Plus,RotateCcw,Users} from 'lucide-react'
import {replayTour} from '../tutorial/events'
import {TextField} from '../../components/TextField'
import type {WorkspaceContext} from '../auth/gateway'
import type {PeopleGateway,Person,ProcessContact} from '../people/gateway'
import {useFinDecision} from '../finance/DecisionMemory'
import {Practice} from '../onboarding/Practice'
import type {Resource,ResourcePage,ResourcesApi,ResourceCommand,Progress} from './api'
import './resources.css'
const essentials=[['profile','Confirm profile'],['contacts','Find contacts'],['work','Locate work'],['gates','Understand review gates'],['practice','Confirm practice completed']]as const
export function ResourcesPage({api,people}:{api:ResourcesApi;people?:PeopleGateway}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return <ResourcesHub key={c.termId+('memberId'in c?c.memberId:c.guestAccessId)} api={api} people={people} term={c.termId} identity={'memberId'in c?c.memberId:c.guestAccessId} guest={'audience'in c&&c.audience==='guest'}/>}
export function ResourcesHub({api,people,term,identity,guest}:{api:ResourcesApi;people?:PeopleGateway;term:string;identity:string;guest:boolean}){
 const[params]=useSearchParams(),alias=params.get('alias'),selected=params.get('resource'),[epoch,setEpoch]=useState(0),[edit,setEdit]=useState<Resource|null|undefined>(undefined),[state,setState]=useState<{key:string;value:ResourcePage|null;error:boolean}|null>(null),key=refreshKey(term+identity+'|'+alias,epoch);
 useEffect(()=>{if(guest)return;let live=true;void api.read(term,alias).then(value=>{if(live)setState({key,value,error:false})}).catch(()=>{if(live)setState({key,value:null,error:true})});return()=>{live=false}},[api,term,guest,alias,key]);
 useAutoRefresh(()=>setEpoch(x=>x+1),{intervalMs:30_000});
 const current=settled(state,key),v=current?.value,refresh=()=>setEpoch(x=>x+1),guides=v?.items.filter(r=>!selected||r.id===selected)??[];
 // Following a step's link is the step: it ticks itself in the background (the practice still
 // needs its own Mark done, since nothing here can tell that it was finished).
 const progressOf=(item:string)=>v?.progress.find(p=>p.item===item&&p.revision===1)
 const autoDone=(item:string)=>{const previous=progressOf(item);if(!v||previous?.state==='done')return;void api.run({kind:'progress',term,item,revision:1,state:'done',version:previous?.version??0},crypto.randomUUID()).then(r=>{if(r.ok)refresh()}).catch(()=>undefined)}
 const steps:{item:typeof essentials[number][0];label:string;action:ReactNode;auto:boolean}[]=[
  {item:'profile',label:'Check your profile',auto:true,action:<Link to="/account" onClick={()=>autoDone('profile')}>Open account</Link>},
  {item:'contacts',label:'Find who to ask',auto:true,action:<Link to={guest?'/account':'/people'} onClick={()=>autoDone('contacts')}>Open People</Link>},
  {item:'work',label:'Find your work',auto:true,action:<Link to={guest?'/shared':'/tasks'} onClick={()=>autoDone('work')}>Open my tasks</Link>},
  {item:'gates',label:'Learn when you need Budget or Publicity sign-off',auto:true,action:<span><Link to="/resources?alias=fin" onClick={()=>autoDone('gates')}>Budget (FIN)</Link> · <Link to="/resources?alias=mcd" onClick={()=>autoDone('gates')}>Publicity sign-off (MCD)</Link></span>},
  {item:'practice',label:'Try the practice example',auto:false,action:<a href="#safe-practice">Start practice</a>},
 ],allDone=!!v&&essentials.every(([item])=>v.progress.some(p=>p.item===item&&p.revision===1&&p.state==='done'))
 const doneCount=v?essentials.filter(([item])=>v.progress.some(p=>p.item===item&&p.revision===1&&p.state==='done')).length:0
 return <div className="resources-page">
 <header className="resources-head"><h1>Start here</h1><p>If you are new, these five steps take about 10 minutes.</p></header>
 {guest?<Card className="resources-card"><p>As a guest you can see your own contact details and work shared with you.</p><Link className="button button--secondary" to="/shared">Open shared work</Link></Card>:<>
  <section className="resources-start" aria-labelledby="start-here-title">
   <h2 className="visually-hidden" id="start-here-title">Your first steps</h2>
   {v?<div className="resources-progress" aria-live="polite">{allDone?<p className="resources-done"><Check size={18} strokeWidth={2} aria-hidden="true"/>All done, nice work.</p>:<ChecklistProgress done={doneCount} total={essentials.length}/>}</div>:null}
   <RowList label="Your first steps">{steps.map(step=>{const previous=v?.progress.find(p=>p.item===step.item&&p.revision===1),done=previous?.state==='done';return <li key={step.item} className="resources-step" data-done={done||undefined}>
    <span className="resources-step__mark" aria-hidden="true">{done?<Check size={16} strokeWidth={2.25}/>:null}</span>
    <span className="resources-step__txt"><span className="resources-step__title">{step.label}{done?<span className="visually-hidden"> (done)</span>:null}</span><span className="resources-step__link">{step.action}</span></span>
    {v&&!done&&!step.auto?<ProgressButton api={api} term={term} item={step.item} revision={1} label="Mark done" doneLabel="Done" previous={previous} refresh={refresh}/>:null}
   </li>})}</RowList>
   {v&&!allDone?<p className="resources-note">Steps tick themselves when you open them. Start with your account, then find who to ask, and after that open your next task. To get something from another committee, go to <Link to="/help">Requests</Link> and send a request. The work stays yours until the other committee accepts your request.</p>:null}
   {v?<div className="resources-tour"><Button variant="quiet" size="sm" icon={<RotateCcw size={16} aria-hidden="true"/>} onClick={()=>replayTour()}>Replay the tour</Button></div>:null}
  </section>
 </>}
 {!guest?<Card as="section" className="resources-brand" aria-labelledby="brand-book-title"><h2 id="brand-book-title">Brand book for the event site</h2><p>Building the public website, a poster or a sign-up page? The brand book has every colour, typeface and animation from this portal, with code to copy and a Claude Skill that teaches your AI the whole style. It is public, so you can share the link with anyone helping out.</p><a className="button button--secondary" href={appPath('/brand-book/')} target="_blank" rel="noopener">Open the brand book</a></Card>:null}
 <div id="safe-practice"><Practice/></div>
 {!guest?<>{!current?<Skeleton rows={3} label="Loading guides"/>:current.error?<InlineError title="Couldn't load guides" description="Check your connection and try again. In the meantime, the steps above still work." onRetry={refresh}/>:v?<>
 <section className="resources-guides" aria-labelledby="guides-title"><h2 id="guides-title">Guides and glossary{guides.length?<span className="resources-count">{guides.length}</span>:null}</h2>
 {!guides.length?<StageEmptyState level={3} compact title="No guides yet" description={v.canPublishCore||v.managedUnits.length?'Write the first how-to or glossary term under Publishing tools below, and members can read them here.':'Committee heads publish how-tos and glossary terms here. Until they do, ask your committee head.'}/>:<div className="resources-list">{guides.map(r=><Card as="article" key={r.id} id={'resource-'+r.id} className="resource-article">
  <p className="resource-kind">{r.kind==='glossary'?'Glossary':'Guide'}{r.reviewDue?<StatusPill state="review_due" label="Review due" tone="warn"/>:null}</p>
  <h3><Link to={'/resources?alias='+r.alias}>{r.label}</Link></h3>
  <p className="resource-body">{r.body}</p>
  {r.links.length?<ul className="resource-links">{r.links.map((l,i)=><li key={i}><Link to={l.href}>{l.label}</Link></li>)}</ul>:null}
  <p className="resource-meta">Kept up to date by {r.ownerName} · Next check {formatDay(r.reviewOn)}</p>
  <div className="resource-actions">
   <ProgressButton api={api} term={term} item={'guide:'+r.id} revision={r.publishedVersion!} label="Mark as read" doneLabel="Read" previous={v.progress.find(p=>p.item==='guide:'+r.id&&p.revision===r.publishedVersion)} refresh={refresh}/>
   {r.serviceId?<Link className="button button--quiet button--sm" to={'/people#process-'+r.serviceId}>Who handles this</Link>:null}
   <CopyButton value={new URL(appPath('/resources?resource='+r.id),window.location.origin).href} label="Copy link" ariaLabel={'Copy a link to '+r.label}/>
  </div>
 </Card>)}</div>}</section>
 {v.canPublishCore||v.managedUnits.length?<Disclosure title="Publishing tools" meta={v.drafts.length?String(v.drafts.length):undefined}><div className="resources-drafts"><p className="muted">Heads can publish guides for their own committee, while admins can publish for everyone.</p><Button variant="secondary" icon={<Plus/>} onClick={()=>setEdit(null)}>New guide or glossary term</Button>{v.drafts.length?<ul className="resources-draft-list">{v.drafts.map(r=><li key={r.id}><span><b>{r.label}</b><span className="muted">{r.version!==r.publishedVersion?'Unpublished changes · ':''}{r.reviewDue?'Review due':'Review '+formatDay(r.reviewOn)}</span></span><Button variant="secondary" size="sm" aria-label={'Edit '+r.label} onClick={()=>setEdit(r)}>Edit</Button></li>)}</ul>:null}{edit!==undefined&&(edit===null||v.drafts.some(r=>r.id===edit.id))?<Reveal key={edit?.id??'new'}><Author api={api} term={term} identity={identity} existing={edit} page={v} people={people} close={()=>setEdit(undefined)} refresh={refresh}/></Reveal>:null}</div></Disclosure>:null}</>:null}
 <RowList title="Who to ask"><Row icon={<LifeBuoy/>} title="Who do I ask" meta="Pick what you need and see who handles it" to="/help"/><Row icon={<Users/>} title="People" meta="Every committee's contacts" to="/people"/></RowList></>:null}
 <p className="resources-foot"><Link to="/privacy">Privacy notice and requests</Link></p></div>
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
 async function save(publish:boolean):Promise<boolean>{setValidation('');let targets:unknown;try{targets=JSON.parse(f.targets)}catch{setValidation("One of the related links isn't valid, so remove it and add it again.");return false}const r=await mem.run({kind:'save',term,id:existing?.id??null,version:existing?.version??0,values:{label:f.label,body:f.body,alias:f.alias,ownerId:f.ownerId,reviewOn:f.reviewOn,serviceId:f.serviceId||null,targets,visibility:f.scope==='core'?'core':'unit',unitId:f.scope==='core'?null:f.scope,kind:f.kind,essential:f.essential==='true',publish,coreSafe:f.coreSafe==='true'}});if(r){toast(publish?'Guide published':'Draft saved');close();refresh();return true}return false}
 return <section className="resource-author" aria-label="Write a guide"><h3>{existing?'Edit '+existing.label:'New guide or glossary term'}</h3><fieldset disabled={mem.locked}>
 <TextField id="resource-label" label="Label" required value={f.label} maxLength={240} onChange={e=>change('label',e.target.value)}/><TextField id="resource-alias" label="Short link name" required hint="Use lowercase letters, numbers and hyphens, like room-booking. Old link names keep working." value={f.alias} onChange={e=>change('alias',e.target.value)}/>
 <label htmlFor="resource-body">What to say (required)</label><textarea id="resource-body" required maxLength={12000} value={f.body} onChange={e=>change('body',e.target.value)}/><label htmlFor="resource-owner">Who keeps it up to date</label><PersonPicker id="resource-owner" value={f.ownerId} onChange={value=>change('ownerId',value)} options={personOptions(directory?.people??[],{leadingOptions:!directory?.people.some(p=>p.id===f.ownerId)?[{value:f.ownerId,label:existing?.ownerName??'Current member'}]:[]})}/><TextField id="resource-review" label="Check again on" type="date" required value={f.reviewOn} onChange={e=>change('reviewOn',e.target.value)}/><label htmlFor="resource-service">Related service (optional)</label><select id="resource-service" value={f.serviceId} onChange={e=>change('serviceId',e.target.value)}><option value="">No service selected</option>{f.serviceId&&!directory?.processes.some(p=>p.id===f.serviceId)?<option value={f.serviceId}>Current service (contacts unavailable)</option>:null}{directory?.processes.map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select>
 <label htmlFor="resource-scope">Who can see it</label><select id="resource-scope" disabled={!!existing} value={f.scope} onChange={e=>change('scope',e.target.value)}>{page.canPublishCore?<option value="core">Core members</option>:null}{page.managedUnits.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select><label htmlFor="resource-kind">Type</label><select id="resource-kind" disabled={!!existing} value={f.kind} onChange={e=>change('kind',e.target.value)}><option value="guide">Process guide</option><option value="glossary">Glossary term</option></select><label><input type="checkbox" disabled={!!existing||f.scope!=='core'} checked={f.essential==='true'} onChange={e=>change('essential',String(e.target.checked))}/>Essential guide everyone should read</label><p>Only mark guidance approved after the school confirms its content and owner. Publishing it doesn't count as school approval.</p>
 <TextField id="resource-target-path" label="Link to related work or a guide (optional)" hint="Paste the workspace link to a task, deliverable or guide you can open. Files then open through their work page." value={targetPath} onChange={e=>setTargetPath(e.target.value)}/><button type="button" className="button button--secondary" onClick={()=>{try{const url=new URL(targetPath,window.location.origin);if(url.origin!==window.location.origin)throw Error();const urlPath=stripBase(url.pathname);const match=urlPath.match(/^\/(tasks|deliverables)\/([0-9a-f-]{36})$/i);const id=match?.[2]??(urlPath==='/resources'?url.searchParams.get('resource'):null);if(!id||!/^([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/i.test(id))throw Error();const targets=JSON.parse(f.targets)as Resource['targets'];change('targets',JSON.stringify([...targets,{kind:match?'work':'resource',id}]));setTargetPath('');setValidation('')}catch{setValidation('Use a link to a current task, deliverable or guide in the workspace.')}}}>Add related link</button><ul>{(JSON.parse(f.targets)as Resource['targets']).map((target,index)=><li key={index}>{target.kind==='work'?'Related work':'Related guidance'}<button type="button" className="button button--secondary" onClick={()=>change('targets',JSON.stringify((JSON.parse(f.targets)as Resource['targets']).filter((_,i)=>i!==index)))}>Remove link {index+1}</button></li>)}</ul><p>Readers only see links to work they already have access to.</p><label><input type="checkbox" checked={f.coreSafe==='true'} onChange={e=>change('coreSafe',String(e.target.checked))}/>This text is fine for everyone who can see it, and has nothing copied from private records.</label></fieldset>
 {validation||mem.error?<p role="alert" className="field-error resources-form-error">{validation||mem.error}</p>:null}{mem.pending?<div className="auth-actions"><Button pendingLabel="Saving…" onClick={()=>mem.run().then(r=>{if(r){toast('Saved');close();refresh();return true}return false})}>Try again</Button></div>:<div className="auth-actions"><Button variant="secondary" pendingLabel="Saving…" onClick={()=>save(false)}>Save draft</Button><Button pendingLabel="Publishing…" onClick={()=>save(true)}>Publish</Button><Button variant="quiet" onClick={close}>Close</Button></div>}</section>
}
