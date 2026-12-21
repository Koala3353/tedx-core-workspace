import {useEffect,useRef,useState} from 'react'
import {Button,Skeleton,StageEmptyState,confirmSheet} from '../../../components/stage'
import{useAutoRefresh}from'../../shared/useAutoRefresh'
import {Check,Minus,Pencil,X} from 'lucide-react'
import {AdminBack,AdminBar} from '../organization/AdminBack'
import {Status} from '../../../components/Status'
import {formatDateTime} from '../../shared/dates'
import type {CatalogApi} from '../../requests/catalog/api'
import '../../shared/shared.css'
import './config.css'
import {Link,useParams,useRouteLoaderData} from 'react-router'
import {PageHeading} from '../../../components/Page'
import {ErrorState,LoadingState} from '../../../components/FeedbackState'
import type {WorkspaceContext} from '../../auth/gateway'
import {forgetRecordDrafts} from '../../auth/draftScope'
import {ConfigurationEditor} from './ConfigurationEditor'
import {ConfigurationReadError,type ConfigurationApi,type ConfigurationData,type ServiceProblem,type ServiceSetup} from './api'

export function ConfigurationPage({api,catalog}:{api:ConfigurationApi;catalog?:CatalogApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,{configurationType}=useParams(),identity='memberId'in c?c.memberId:c.guestAccessId
 return <ConfigurationHub key={c.termId+identity+(configurationType??'')} api={api} term={c.termId} identity={identity} type={configurationType} catalog={catalog}/>
}
export function ConfigurationHub({api,term,identity,type,catalog}:{api:ConfigurationApi;term:string;identity:string;type?:string;catalog?:CatalogApi}){
 const[epoch,setEpoch]=useState(0),[state,setState]=useState<{epoch:number;data:ConfigurationData|null;items:{id:string;label:string;governedKind:string}[];error:boolean}|null>(null)
 useEffect(()=>{let live=true;const read=async()=>{
  try{const[data,items]=type?[await api.read(type),[]]as const:[null,await api.list(term)]as const
   if(!live)return
   if(data&&data.termId!==term){forgetRecordDrafts(type!);throw new ConfigurationReadError(true)}
   setState({epoch,data,items:[...items],error:false})
  }catch(error){if(live){if(type&&error&&typeof error==='object'&&'denied'in error&&error.denied===true)forgetRecordDrafts(type);setState({epoch,data:null,items:[],error:true})}}
 };void read();return()=>{live=false}},[api,term,type,identity,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1),{intervalMs:30_000})
 const current=state?.epoch===epoch?state:null
 return <div className={'admin-stage cfg-page'+(type?' cfg-page--editor':'')}><AdminBar back={type?<AdminBack to="/admin/config" label="All services" always/>:undefined}>{type?null:<nav className="cfg-scope" aria-label="Which view"><Link className="cfg-scope__tab" to="/admin/config" aria-current="page">Admin view</Link><Link className="cfg-scope__tab" to="/requests">Member view</Link></nav>}</AdminBar><PageHeading title={current?.data?.typeLabel??'Service setup'} description={type?'Edit a draft, check it, then publish. Requests already sent keep the version they were sent with.':'Each service needs a receiving committee, a contact, a lead time, a form and a workflow before members can send requests.'}/>
 {!current?(type?<LoadingState title="Loading this service"/>:<Skeleton rows={4} label="Loading services"/>):current.error?<ErrorState title="Couldn't load service setup" description="Check your connection and try again. Anything you typed is kept." action={<Button variant="secondary" onClick={()=>setEpoch(n=>n+1)}>Try again</Button>}/>:current.data?<><div className="card cfg-receiver"><p><span className="muted">Receiving committee</span> <strong>{current.data.serviceLabel??'Not set'}</strong>{current.data.governedKind!=='general'?<span className="muted"> · Budget and Publicity services are published from their own setup.</span>:null}</p>{current.data.serviceLabel?null:<Link className="button button--secondary button--sm" to="/admin/process">Set it in Phases and services</Link>}</div><ConfigurationEditor key={epoch} api={api} data={current.data} identity={identity} refreshed={()=>setEpoch(n=>n+1)}/></>:current.items.length?<ServiceReadiness api={api} term={term} catalog={catalog} items={current.items} epoch={epoch}/>:<StageEmptyState compact title="No services to set up yet" description="Services are added in Phases and statuses. Once one exists, set up its form and workflow here." action={<Link className="button button--secondary" to="/admin/process">Open Phases and statuses</Link>}/>}</div>
}
type ReadinessRow={id:string;checks:[string,boolean|null][];needsProcess:boolean;setup:ServiceSetup|null}
function ServiceReadiness({api,term,catalog,items,epoch}:{api:ConfigurationApi;term:string;catalog?:CatalogApi;items:{id:string;label:string;governedKind:string}[];epoch:number}){
 const[rows,setRows]=useState<{epoch:number;value:Record<string,ReadinessRow>}|null>(null)
 useEffect(()=>{let live=true;void(async()=>{
  const entries=await catalog?.read(term).catch(()=>null)??null
  const value:Record<string,ReadinessRow>={}
  await Promise.all(items.slice(0,30).map(async item=>{
   const data=await api.read(item.id).catch(()=>null),entry=entries?.find(e=>e.id===item.id)
   const committee=data?!!data.serviceLabel:entry?!!entry.receivingUnit:null,contact=entry?!!entry.primaryContact:null,lead=entry?entry.leadTimeDays!==null:null
   const setup=await api.serviceSetup?.(item.id).catch(()=>null)??null
   value[item.id]={id:item.id,setup,needsProcess:committee===false||contact===false||lead===false,checks:[['Receiving committee',committee],['Contact',contact],['Lead time',lead],['Form',data?data.formDefinition.fields.length>0:entry?!!entry.form:null],['Workflow',data?data.workflowDefinition.stages.length>0:null]]}
  }))
  if(live)setRows({epoch,value})
 })();return()=>{live=false}},[api,catalog,term,items,epoch])
 // The one red button on the page: Open on the first service that is ready but not open yet.
 const spotlight=items.find(item=>{const row=rows?.value[item.id];return row&&row.setup&&!row.setup.open&&!row.setup.problems.length&&!row.checks.some(([,ok])=>ok===false)})?.id
 return <ul className="service-cards">{items.map(item=>{const row=rows?.value[item.id],missing=row?.checks.filter(([,ok])=>ok===false).length??0,done=row?.checks.filter(([,ok])=>ok===true).length??0;return <li key={item.id}><article className="card service-card" aria-labelledby={'svc-'+item.id}><div className="service-card__head"><h2 id={'svc-'+item.id}>{item.label}</h2>{item.governedKind!=='general'?<span className="st-chip">{item.governedKind==='fin'?'Budget (FIN)':'Publicity (MCD)'}</span>:null}</div>
  {!row?<Skeleton rows={2} variant="lines" label={"Checking "+item.label}/>:<><p className="service-card__count">{done} of {row.checks.length} steps done</p><ul className="setup-checklist" aria-label={'Setup for '+item.label}>{row.checks.map(([label,ok])=><li key={label} className={ok?'setup-checklist__done':ok===false?'setup-checklist__missing':'muted'}>{ok?<Check size={16} aria-hidden="true"/>:ok===false?<X size={16} aria-hidden="true"/>:<Minus size={16} aria-hidden="true"/>}{label}<span className="visually-hidden">{ok?' done':ok===false?' missing':' unknown'}</span></li>)}</ul></>}
  {row?.setup?<ServiceSwitch api={api} label={item.label} setup={row.setup} spotlight={spotlight===item.id} onChange={setup=>setRows(r=>r&&r.epoch===epoch?{epoch,value:{...r.value,[item.id]:{...row,setup}}}:r)}/>:null}
  <div className="service-card__actions">{row&&missing?<Link className="button button--secondary button--sm" to={row.needsProcess?'/admin/process':'/admin/config/'+item.id}>Finish setup</Link>:null}<Link className="button button--secondary button--sm" to={'/admin/config/'+item.id}><Pencil size={16} aria-hidden="true"/>Edit form and workflow</Link></div>
  {row&&!missing&&!row.setup?<p className="muted">Ready for requests.</p>:null}
 </article></li>})}</ul>
}

const problemText:Record<ServiceProblem,string>={
 committee:'Pick the committee that receives these requests.',
 review_service:'In Admin, open Committees, edit the receiving committee and tick "Takes requests from other committees".',
 contacts:'Add two different contacts from the receiving committee.',
 lead_time:'Set how many days ahead people should ask.',
 form:'Publish the request form.',
 reviewer:'The receiving committee needs a head (or FIN or MCD member) who can review.',
 finance_privacy:'Finance privacy rules need an owner who is an active FIN member other than you. If they were set up before and expired, fix them in Privacy settings.',
}
function ServiceSwitch({api,label,setup,spotlight,onChange}:{api:ConfigurationApi;label:string;setup:ServiceSetup;spotlight?:boolean;onChange:(setup:ServiceSetup)=>void}){
 const[busy,setBusy]=useState(false),[error,setError]=useState(''),pending=useRef<{open:boolean;key:string}|null>(null)
 async function change(open:boolean){
  if(!api.setServiceOpen)return
  if(!open&&!await confirmSheet({title:'Close '+label+'?',body:'People can\'t send new requests until you open it again. Requests already sent stay as they are.',confirmLabel:'Close service',cancelLabel:'Keep it open',tone:'danger'}))return
  const request=pending.current?.open===open?pending.current:{open,key:crypto.randomUUID()};pending.current=request
  setBusy(true);setError('')
  const result=await api.setServiceOpen(setup.typeId,open,open?'Opened from Service setup':'Closed from Service setup',request.key)
  setBusy(false)
  if(!result.ok){setError(result.error.retryable?result.error.message:'Couldn\'t change this service. '+result.error.message);if(!result.error.retryable)pending.current=null;return}
  pending.current=null;onChange(result.value)
  if(open&&!result.value.open)setError('It isn\'t open yet, so finish the steps below first.')
 }
 const last=setup.lastChange
 return <div className="service-switch">
  <p><Status state={setup.open?'done':'draft'} label={setup.open?'Open for requests':'Not open yet'}/></p>
  {setup.open&&setup.reviewerName?<p className="muted">First reviewer: {setup.reviewerName}</p>:null}
  {last?<p className="muted">{last.action==='service_opened'?'Opened':'Closed'} by {last.by??'an admin'}, {formatDateTime(last.at)}</p>:null}
  {!setup.open&&setup.problems.length?<ul className="service-switch__todo" aria-label={'Before opening '+label}>{setup.problems.map(p=><li key={p}>{problemText[p]}</li>)}</ul>:null}
  {setup.open
   ?<Button size="sm" variant="secondary" pending={busy} pendingLabel="Closing…" disabled={!api.setServiceOpen} onClick={()=>void change(false)}>Close service</Button>
   :setup.problems.length?<p className="muted service-switch__hint">Finish {setup.problems.length===1?'this step':'these steps'} to open it.</p>:<Button size="sm" variant={spotlight?'primary':'secondary'} pending={busy} pendingLabel="Opening…" disabled={!api.setServiceOpen} onClick={()=>void change(true)}>Open service</Button>}
  {!setup.open&&!setup.problems.length?<p className="muted">Opening lets members send requests and puts the reviewer in charge. You can close it again any time.</p>:null}
  {error?<p role="alert">{error}</p>:null}
 </div>
}
