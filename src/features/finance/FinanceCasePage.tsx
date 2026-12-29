import {useEffect,useState} from 'react'
import {refreshKey,settled} from '../shared/settled'
import {Link,useParams,useRouteLoaderData,useSearchParams} from 'react-router'
import {PageHeading,Panel} from '../../components/Page'
import {EmptyState,LoadingState} from '../../components/FeedbackState'
import {Button,Disclosure,StatusPill,stateLabel,toast} from '../../components/stage'
import {InlineError} from '../../components/stage/states'
import {Download} from 'lucide-react'
import type {WorkspaceContext} from '../auth/gateway'
import type {RequestsApi} from '../requests/api'
import {useRequestMemory} from '../requests/Memory'
import {requestDate} from '../requests/Payload'
import type {FilesApi} from '../files/api'
import {Files} from '../files/Files'
import {emptyPlan,phpText,quantityText,showPhp} from './intake'
import type {FinanceApi,FinanceIntake} from './api'
import {useFinanceMemory} from './Memory'
import {FinanceRequestForm} from './FinanceRequestForm'
import {HowThisWorks} from '../shared/HowThisWorks'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {RefreshButton} from '../shared/RefreshButton'
import './finance.css'
import { NoAccess } from '../../components/illustrations'
export function FinanceCasePage({api,requests,files}:{api:FinanceApi;requests:RequestsApi;files?:FilesApi}){
 const context=useRouteLoaderData('workspace')as WorkspaceContext,{financeTermId='',financeId=''}=useParams(),[params,setParams]=useSearchParams(),rev=params.get('revision'),revision=rev&&/^[1-9][0-9]{0,2}$/.test(rev)?Number(rev):undefined,[reload,setReload]=useState(0),key=refreshKey(financeTermId+financeId+revision+':'+('memberId'in context?context.memberId:context.guestAccessId),reload);
 const[state,setState]=useState<{key:string;data:FinanceIntake|null;error:boolean}|null>(null);
 useEffect(()=>{let live=true;void api.read(financeTermId,financeId,revision).then(data=>{if(live)setState({key,data,error:false})}).catch(()=>{if(live)setState({key,data:null,error:true})});return()=>{live=false}},[api,financeTermId,financeId,revision,key]);
 useAutoRefresh(()=>setReload(n=>n+1));
 const current=settled(state,key);
 const technical=context.capabilities.includes('finance.review')||context.capabilities.includes('admin.configure')
 return <div className="fin-page"><PageHeading title="Budget plan" description="Your plan, its evidence and where it is with Finance (FIN)."/><nav className="page-actions" aria-label="Budget"><Link className="button button--quiet" to="/finance">My budget plans</Link><span className="page-actions__spacer"/><RefreshButton onRefresh={()=>setReload(n=>n+1)}/></nav>
 {!current?<LoadingState/>:current.error?<InlineError title="Couldn't load this budget plan" description="Check your connection, then try again. What you typed is still here." onRetry={()=>setReload(n=>n+1)}/>:!current.data?<EmptyState illustration={<NoAccess />} title="You can't open this budget plan" description="It isn't shared with your account. Ask the person who sent you the link."/>:<FinanceBody key={financeTermId+financeId+revision+current.data.request.version} technical={technical} data={current.data} api={api} requests={requests} files={files} member={'memberId'in context?context.memberId:''} historical={revision!==undefined} refresh={()=>setReload(n=>n+1)} select={n=>setParams(n?{revision:String(n)}:{})}/>}
 </div>
}
function FinanceBody({data,api,requests,files,member,technical,historical,refresh,select}:{data:FinanceIntake;technical:boolean;api:FinanceApi;requests:RequestsApi;files?:FilesApi;member:string;historical:boolean;refresh:()=>void;select:(n:number|undefined)=>void}){
 const r=data.request,f=data.finance,plan=f?{kind:f.kind,purpose:f.purpose,fundSource:f.fundSource,beneficiaryMemberId:f.beneficiaryMemberId,relatedDeliverableId:f.relatedDeliverableId??'',plannedOn:f.plannedOn??'',termsRisks:f.termsRisks,price:f.pricing?phpText(f.pricing.unitPriceCentavos):'',forecastQuantity:f.pricing?quantityText(f.pricing.forecastQuantityMilli):'',lines:f.lines.map(l=>({description:l.description,quantity:quantityText(l.quantityMilli),amount:phpText(l.unitAmountCentavos)}))}:emptyPlan(member),m=useFinanceMemory(api,r.id,{plan,title:r.title,requestedOn:r.draft?.requestedOn??'',ack:false}),actions=useRequestMemory(requests,'finance-actions:'+r.id,{reason:''}),[fileError,setFileError]=useState('');
 async function download(id:string){if(!files||m.locked||actions.locked)return false;setFileError('');try{const blob=await files.download(r.id,id),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f?.files.find(v=>v.id===id)?.name??'finance-evidence';a.click();setTimeout(()=>URL.revokeObjectURL(url),0)}catch{setFileError('Couldn\'t download the file. Try again in a moment.');return false}return true}
 async function action(kind:'begin'|'cancel'){const result=await actions.run({kind,id:r.id,version:r.version,reason:actions.fields.reason});if(result){toast(kind==='begin'?'New version started':'Budget request cancelled');refresh()}else if(!actions.pending)refresh();return !!result}
 useEffect(()=>{const e=m.error||actions.error;if(e)toast(e,{tone:'error'})},[m.error,actions.error])
 return <>
 <section className="card fin-summary-card" aria-labelledby="fin-case-title"><div className="fin-head"><h2 id="fin-case-title">{r.trackingId??'Budget draft'}</h2><StatusPill state={r.state} label={r.state==='paused'?'Sent, waiting for a reviewer':undefined}/></div><dl className="fin-facts"><div><dt>Asked for</dt><dd className="tnum">{f?showPhp(f.requestedTotalCentavos):'Not sent yet'}</dd></div><div><dt>Forecast revenue</dt><dd className="tnum">{f?.pricing?showPhp(f.pricing.forecastRevenueCentavos):'No sales forecast'}</dd></div><div><dt>Spending limit</dt><dd className="tnum">{f?.authorization?showPhp(f.authorization.ceilingCentavos)+' · '+stateLabel(f.authorization.state):'Not set yet'}</dd></div><div><dt>Money spent</dt><dd>Only Finance can see this</dd></div><div><dt>Dates</dt><dd>First asked for {requestDate(r.originalRequestedOn)} · {r.acceptedOn?'Agreed for '+requestDate(r.acceptedOn):'Date not agreed yet'}</dd></div></dl></section>
 {m.error?<p className="field-error" role="alert">{m.error}</p>:null}{m.pending?<Panel title="Finish sending your plan"><p>We couldn't confirm your plan was sent. What you typed is kept and locked until you try again.</p><Button pending={m.busy} pendingLabel="Sending…" successLabel="Sent" onClick={()=>m.run().then(result=>{if(result)refresh();return !!result})}>Try again</Button></Panel>:null}
 {r.canEdit&&!historical?<div inert={actions.locked}><FinanceRequestForm data={data} m={m} refresh={refresh}/></div>:null}
 {(r.canEdit||f?.authorization?.state==='valid')&&!historical&&files?<div inert={m.locked||actions.locked}><Files api={files} workId={r.id} uploadsOnly={!r.canEdit}/></div>:null}
 {r.revisionHeaders.length?<Panel title="Plan history"><div className="form-field"><label htmlFor="finance-history">Version sent</label><select id="finance-history" value={historical?r.selected?.revision:r.revision} onChange={e=>select(Number(e.target.value))}>{r.revisionHeaders.map(h=><option key={h.revision} value={h.revision}>Version {h.revision}</option>)}</select></div>{historical?<button className="button button--secondary" onClick={()=>select(undefined)}>Back to current version</button>:null}
 {f?<><h3>{r.selected?.title??r.title}</h3><p>{stateLabel(f.kind)} · {f.purpose}</p><p>Fund source: {f.fundSource}</p>{f.authorization?<><p>Approval: <StatusPill state={f.authorization.state}/></p><p>Conditions: {f.authorization.conditions}</p><p>School approval: {stateLabel(f.authorization.externalOutcome)}</p></>:null}<p>Terms, risks and school requirements: {f.termsRisks}</p><p>Planned date: {requestDate(f.plannedOn)}</p><ol>{f.lines.map((l,i)=><li key={i}>{l.description} · {quantityText(l.quantityMilli)} × {showPhp(l.unitAmountCentavos)} = {showPhp(l.totalCentavos)}</li>)}</ol>{f.files.length?<div className="fin-files">{f.files.map(v=><Button key={v.id} variant="secondary" icon={<Download size={18} strokeWidth={1.75}/>} disabled={!files||m.locked} pendingLabel="Downloading…" onClick={()=>download(v.id)}>Download {v.name}</Button>)}</div>:null}{fileError?<p className="field-error" role="alert">{fileError}</p>:null}{technical?<Disclosure title="Technical details"><dl className="fin-hashes"><div><dt>Plan (SHA-256)</dt><dd><code>{f.payloadHash}</code></dd></div><div><dt>Evidence (SHA-256)</dt><dd><code>{f.manifestHash}</code></dd></div></dl></Disclosure>:null}</>:<p>This version has no itemized plan. Start a new version to add one.</p>}
 </Panel>:null}
 {r.canRevise||r.canCancel||actions.pending?<Panel title="Change this plan">{actions.error?<p className="field-error" role="alert">{actions.error}</p>:null}{actions.pending?<Button pending={actions.busy} disabled={m.locked} pendingLabel="Trying again…" onClick={()=>actions.run().then(result=>{if(result)refresh();return !!result})}>Try again</Button>:null}
 {r.canRevise?<Button variant="secondary" disabled={historical||m.locked||actions.locked} pendingLabel="Starting…" onClick={()=>action('begin')}>Start a new version</Button>:null}
 {r.canCancel?<div className="fin-cancel"><TextFieldForCancel value={actions.fields.reason} locked={m.locked||actions.locked} change={reason=>actions.change({reason})}/><Button variant="danger" disabled={historical||m.locked||actions.locked||!actions.fields.reason.trim()} pendingLabel="Cancelling…" onClick={()=>action('cancel')}>Cancel this budget request</Button></div>:null}</Panel>:null}
 <HowThisWorks><p>Finance (FIN) approval covers the exact plan, conditions and expiry. Sending or approving a plan never records a payment.</p><p>New receipts don't change the approved plan, because Finance records each actual expense separately.</p><p>Cancelling keeps earlier versions and tracking IDs, but school requirements still apply.</p></HowThisWorks>
 </>
}
function TextFieldForCancel({value,locked,change}:{value:string;locked:boolean;change:(value:string)=>void}){return <div className="form-field"><label htmlFor="finance-cancel">Cancellation reason</label><input placeholder="Example: A sponsor will cover this cost" id="finance-cancel" maxLength={2000} value={value} disabled={locked} onChange={e=>change(e.target.value)}/></div>}
