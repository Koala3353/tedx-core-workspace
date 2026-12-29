import {recordAuthority,useRecordAuthority,forgetRecordDrafts} from '../auth/draftScope'
import {refreshKey,settled} from '../shared/settled'
import {stateLabel} from '../../components/Status'
import {useEffect,useRef,useState,type ReactNode} from 'react'
import{followRead}from '../../lib/readCache'
import {Link,Navigate,useNavigate,useParams,useRouteLoaderData,useSearchParams} from 'react-router'
import {ArrowLeft,FileText,History,Send} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {TextField,TextAreaField} from '../../components/TextField'
import {celebrate} from '../../components/celebrate'
import {Button,Card,CopyButton,Disclosure,RowList,Row,Sheet,SheetActions,StatusPill,focusFirstInvalid,toast} from '../../components/stage'
import {InlineError,SectionLoader,StageEmptyState} from '../../components/stage/states'
import type {WorkspaceContext} from '../auth/gateway'
import type {CatalogApi,CatalogEntry} from './catalog/api'
import type {FormsApi} from '../forms/api'
import {validDate,type FormOptions} from '../forms/validation'
import {FormRenderer} from '../forms/FormRenderer'
import {useFormDrafts} from '../forms/Drafts'
import type {FilesApi} from '../files/api'
import {Files} from '../files/Files'
import type {RequestsApi,RequestView,RequestList,RequestReceipt,RequestState} from './api'
import {useRequestMemory} from './Memory'
import {prefillAnswers,readAnswers,writeAnswers} from './prefillAnswers'
import {MigrationPreview} from './MigrationPreview'
import {MigrationTools} from './MigrationTools'
import {RequestPayload,requestDate} from './Payload'
import type {RoomBookingApi} from '../rooms/api'
import {RoomBookingPanel} from '../rooms/BookingPanel'
import './requests.css'
import {Pager} from '../shared/Pager'
import {useAutoRefresh} from '../shared/useAutoRefresh'
const subject=(c:WorkspaceContext)=>'memberId'in c?c.memberId:c.guestAccessId
const number=(v:string|null)=>v&&/^[1-9][0-9]{0,3}$/.test(v)?Number(v):1

/** Plain words for where a request stands (same words as the Help tab). */
const requestStatus:Record<RequestState,{label:string;tone:'ok'|'info'|'warn'|'neutral'}>={
 draft:{label:'Draft',tone:'neutral'},revision_draft:{label:'Draft',tone:'neutral'},paused:{label:'Paused',tone:'neutral'},
 in_review:{label:'Waiting',tone:'info'},needs_revision:{label:'Needs changes',tone:'warn'},approved:{label:'Accepted',tone:'ok'},
 rejected:{label:'Declined',tone:'neutral'},completed:{label:'Done',tone:'ok'},cancelled:{label:'Cancelled',tone:'neutral'},
}
// Every new request starts "paused" until the receiving committee assigns someone. The server's wording for that
// ("reviewer assignment ... not configured") reads like the service is broken, so say what is really happening.
const nextStep=(r:RequestView)=>r.state==='paused'&&/^Submitted and paused\./.test(r.nextAction)?`Sent to ${r.serviceLabel??'the committee'}. They'll pick someone to look at it, and you'll hear back here.`:r.nextAction
function RequestStatus({state,label}:{state:RequestState;label?:string}){const s=requestStatus[state];return <StatusPill state={state} label={label??s?.label} tone={s?.tone}/>}

/** The shell header already has the back button, so this only holds the extra links. */
function RequestNav({children}:{children?:ReactNode}){
 return <nav className="request-nav" aria-label="Request links">{children}</nav>
}

// Another page can start a request with details filled in (inventory "Borrow" sends item, quantity and dates):
// ?title=…&neededBy=YYYY-MM-DD&details=…&a.<field>=… Plain text only; the person still reviews and submits it.
// Answers (a.<field>) fill an empty draft of the service's own form, see prefillAnswers.
type Prefill={title:string;neededBy:string;details:string;answers:Record<string,string>}
// Control characters except line feed (built from a string, as elsewhere, so the linter accepts it).
const prefillControl=new RegExp('[\\x00-\\x09\\x0b-\\x1f\\x7f'+']','g')
function readPrefill(params:URLSearchParams):Prefill{
 const clean=(v:string|null,max:number)=>(v??'').replace(prefillControl,'').slice(0,max)
 const neededBy=params.get('neededBy')??''
 return {title:clean(params.get('title'),240).replace(/\n/g,' ').trim(),neededBy:/^\d{4}-\d{2}-\d{2}$/.test(neededBy)&&validDate(neededBy)?neededBy:'',details:clean(params.get('details'),1000).trim(),answers:readAnswers(params,v=>clean(v,1000))}
}
const prefillQuery=(p:Prefill)=>{const q=new URLSearchParams();if(p.neededBy)q.set('neededBy',p.neededBy);if(p.details)q.set('details',p.details);writeAnswers(q,p.answers);const t=q.toString();return t?'?'+t:''}
function PrefillNote({details}:{details:string}){
 return details?<div className="request-prefill" role="note"><p><b>Details to include</b></p><pre>{details}</pre><CopyButton value={details} ariaLabel="Copy these details"/></div>:null
}

export function NewRequestPage({api,catalog}:{api:RequestsApi;catalog:CatalogApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,{typeId=''}=useParams(),[params]=useSearchParams(),[prefill]=useState(()=>readPrefill(params)),[reload,setReload]=useState(0),key=refreshKey(c.termId+subject(c)+typeId,reload);
 const[state,setState]=useState<{key:string;entry:CatalogEntry|null;error:boolean}|null>(null);useAutoRefresh(()=>setReload(n=>n+1));
 useEffect(()=>{let live=true;void catalog.read(c.termId,typeId).then(rows=>{if(live)setState({key,entry:rows?.[0]??null,error:false})}).catch(()=>{if(live)setState({key,entry:null,error:true})});return()=>{live=false}},[catalog,c.termId,typeId,key]);
 const current=settled(state,key);
 return <div className="request-page"><PageHeading title="Start a request" description="Give it a title to save a private draft. Nothing is sent until you submit it."/>
  <nav className="request-nav" aria-label="Requests"><Link className="button button--quiet button--sm" to="/requests"><ArrowLeft size={16} strokeWidth={1.75} aria-hidden="true"/>All services</Link><Link className="button button--quiet button--sm" to="/requests/mine">My requests</Link></nav>
  {!current?<SectionLoader rows={2} label="Loading the service"/>:<NewDraft key={c.termId+subject(c)+typeId} api={api} termId={c.termId} typeId={typeId} entry={current.entry} unavailable={current.error} retry={()=>setReload(n=>n+1)} prefill={prefill}/>}</div>
}
function NewDraft({api,termId,typeId,entry,unavailable,retry,prefill}:{api:RequestsApi;termId:string;typeId:string;entry:CatalogEntry|null;unavailable:boolean;retry:()=>void;prefill:Prefill}){
 const navigate=useNavigate(),m=useRequestMemory(api,'new:'+termId+':'+typeId,{title:prefill.title}),[titleError,setTitleError]=useState(false),box=useRef<HTMLDivElement>(null);
 async function create(from?:HTMLElement){
  if(!m.pending&&entry&&!m.fields.title.trim()){setTitleError(true);requestAnimationFrame(()=>{if(box.current)focusFirstInvalid(box.current)});return false}
  const r=await m.run(entry?{kind:'create',termId,typeId,formVersionId:entry.formVersionId,workflowVersionId:entry.workflowVersionId,title:m.fields.title}:undefined);
  if(r){box.current?.dispatchEvent(new Event('workspace-edit-saved',{bubbles:true}));void celebrate(from,'save');void navigate('/requests/'+r.termId+'/'+r.requestId+prefillQuery(prefill));return true}return false
 }
 return <Card raised className="request-hero" aria-label="New request"><div ref={box} className="request-new" data-edit-form>
  {entry?<><h2 className="request-service__title">{entry.label}</h2><p className="request-service__need">{entry.need}</p><p className="muted">Next, you'll fill in the details and can attach files. Drafts stay private until you submit them.</p>
   <TextField placeholder="Example: Poster for the speaker reveal" id="request-title" label="Give it a title" hint="Use a few words, like &quot;Room 204 for orientation&quot;." required maxLength={240} value={m.fields.title} disabled={m.locked} error={titleError?'Add a title so you can find this later.':undefined} onChange={e=>{setTitleError(false);m.change({title:e.target.value})}}/><PrefillNote details={prefill.details}/></>
  :unavailable?<InlineError title="Couldn't load this service" description="Check your connection and try again. If you already started a draft, you can still finish creating it." onRetry={retry} noDeveloper/>
  :<p className="request-hero__line">This service isn't taking requests yet. If you already started a draft, you can still finish creating it. Otherwise, <Link to="/team/ask">find who to ask</Link>.</p>}
  {m.error?<p role="alert" className="request-alert">{m.error}</p>:null}{m.pending?<p role="status" className="muted">We couldn't confirm the draft was saved. Please try again to finish. You won't get a duplicate.</p>:null}
  {entry||m.pending?<div className="request-service__acts"><Button variant="primary" pending={m.busy} pendingLabel="Saving draft…" onClick={e=>create(e.currentTarget)}>{m.pending?'Try again':'Save draft and continue'}</Button></div>:null}
 </div></Card>
}

export function MyRequestsPage({api}:{api:RequestsApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,[params,setParams]=useSearchParams(),page=number(params.get('page')),[reload,setReload]=useState(0),key=refreshKey(c.termId+subject(c)+':'+page,reload);
 const[state,setState]=useState<{key:string;result:RequestList|null;error:boolean}|null>(null);useAutoRefresh(()=>setReload(n=>n+1));
 useEffect(()=>followRead('requests.mine',[c.termId,page],()=>api.list(c.termId,page),result=>setState({key,result,error:false}),()=>setState({key,result:null,error:true}),reload),[api,c.termId,page,key,reload]);const current=settled(state,key);
 const items=current?.result?.items??[]
 return <div className="request-page"><PageHeading title="My requests" description="This lists what you've asked other committees for and where each one stands. Drafts stay private until you submit them."/>
  {items.length?<nav className="request-nav" aria-label="Requests"><Link className="button button--secondary button--sm" to="/requests"><Send size={16} strokeWidth={1.75} aria-hidden="true"/>Request from another committee</Link></nav>:null}
  {!current?<SectionLoader rows={3} label="Loading your requests"/>
  :current.error?<InlineError title="Couldn't load your requests" description="Check your connection and try again." onRetry={()=>setReload(n=>n+1)}/>
  :!current.result?<StageEmptyState framed art="noAccess" title="Requests aren't open to you" description="Only organizers on this term's roster can send requests. Ask your committee head."/>
  :<>{!items.length?<StageEmptyState framed art="noRequests" title="No requests yet" description="When you need a room, a poster or a budget, ask the right committee one time and track it here." action={<Link className="button button--primary" to="/requests">Request from another committee</Link>}/>
   :<RowList title="Your requests" count={current.result.total}>{items.map(r=>{const s=requestStatus[r.state];return <Row key={r.id} to={'/requests/'+r.termId+'/'+r.id} icon={<FileText size={18} strokeWidth={1.75}/>} title={r.title} meta={[r.typeLabel,r.trackingId,r.acceptedOn?'Agreed for '+requestDate(r.acceptedOn):r.requestedOn?'Needed by '+requestDate(r.requestedOn):null].filter(Boolean).join(' · ')} value={<RequestStatus state={r.state}/>} label={`Open ${r.title}, ${s?.label??stateLabel(r.state)}`}/>})}</RowList>}
   <Pager label="My requests pages" page={page} total={current.result.total} onMove={p=>setParams({page:String(p)})}/></>}
 </div>
}

export function RequestDetailPage({api,forms,files,roomBookings}:{api:RequestsApi;forms:FormsApi;files?:FilesApi;roomBookings?:RoomBookingApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,{requestTermId='',requestId=''}=useParams(),[params,setParams]=useSearchParams(),[prefill]=useState(()=>readPrefill(params)),page=number(params.get('history')),revision=params.has('revision')?number(params.get('revision')):undefined,[reload,setReload]=useState(0),key=refreshKey(subject(c)+c.termId+requestTermId+requestId+':'+page+':'+revision,reload);
 const {observe,epoch:scopeEpoch}=useRecordAuthority(requestId);useAutoRefresh(()=>setReload(n=>n+1));
 const[state,setState]=useState<{key:string;record:RequestView|null;options:FormOptions|null;error:boolean}|null>(null);
 useEffect(()=>{let live=true;void(async()=>{const record=await api.read(requestTermId,requestId,revision,page),options=record?.canEdit?await forms.options(requestTermId,record.typeId,record.id):null;if(live){observe(record?recordAuthority(record.state,['request'],[record.canEdit,record.canSubmit,record.canRevise,record.canCancel]):null);setState({key,record,options,error:false})}})().catch(()=>{if(live)setState({key,record:null,options:null,error:true})});return()=>{live=false}},[api,forms,requestTermId,requestId,revision,page,key,observe]);const current=settled(state,key);
 if(current?.record?.governedKind==='mcd')return <Navigate replace to={'/publicity/'+requestTermId+'/'+requestId}/>;
 if(current?.record?.governedKind==='fin')return <Navigate replace to={'/finance/'+requestTermId+'/'+requestId}/>;
 const room=roomBookings&&'memberId'in c&&c.termId===requestTermId?<RoomBookingPanel key={subject(c)+requestTermId+requestId} api={roomBookings} term={requestTermId} request={requestId} refreshToken={reload}/>:null
 const nav=<RequestNav><Link className="button button--quiet button--sm" to={"/reviews/"+requestTermId+"/"+requestId}><History size={16} strokeWidth={1.75} aria-hidden="true"/>Review history</Link></RequestNav>
 return <div className="request-page">{nav}
  {!current?<><h1 className="visually-hidden">Request</h1><SectionLoader rows={4} label="Loading this request"/>{room}</>
  :current.error?<><PageHeading title="Request"/><InlineError title="Couldn't load this request" description="Check your connection and try again. What you typed is still here." onRetry={()=>setReload(n=>n+1)}/>{room}</>
  :!current.record?<><PageHeading title="Request"/><StageEmptyState framed art="noMatches" title="Request not found" description="It may have been deleted, or it isn't shared with you." action={<Link className="button button--secondary" to="/requests/mine">My requests</Link>}/></>
  :<RequestBody key={subject(c)+c.termId+current.record.id+current.record.version+page+revision+scopeEpoch} r={current.record} api={api} options={current.options} files={files} room={room} prefill={prefill} refresh={()=>setReload(n=>n+1)} selectRevision={n=>setParams(p=>{p.set('revision',String(n));return p})} historyPage={n=>setParams(p=>{p.set('history',String(n));return p})}/>}
 </div>
}
function RequestBody({r,api,options,files,room,prefill,refresh,selectRevision,historyPage}:{r:RequestView;api:RequestsApi;options:FormOptions|null;files?:FilesApi;room:ReactNode;prefill?:Prefill;refresh:()=>void;selectRevision:(n:number)=>void;historyPage:(n:number)=>void}){
 const m=useRequestMemory(api,r.id,{title:r.title,requestedOn:r.draft?.requestedOn||(r.state==='draft'?prefill?.neededBy:'')||'',reason:'',confirmCancel:''}),formDrafts=useFormDrafts(),draftKey='request:'+r.id+':'+r.formVersionId,[metadataError,setMetadataError]=useState<'title'|'date'|''>(''),[downloadError,setDownloadError]=useState(''),[downloadBusy,setDownloadBusy]=useState(false),draftForm=useRef<HTMLDivElement>(null);
 const[cancelOpen,setCancelOpen]=useState(false),[reasonError,setReasonError]=useState(false),[actionFailed,setActionFailed]=useState(false);
 function confirmed(receipt:RequestReceipt){if(receipt.formChanged)forgetRecordDrafts(r.id);else if(receipt.state!=='draft'&&receipt.state!=='revision_draft')formDrafts?.delete(draftKey);refresh()}
 async function retry(){const receipt=await m.run();if(receipt){toast('Your last change went through.');confirmed(receipt);return true}return false}
 async function action(kind:'begin'|'cancel'){setActionFailed(false);const receipt=await m.run({kind,id:r.id,version:r.version,reason:m.fields.reason});if(receipt){setCancelOpen(false);toast(kind==='cancel'?'Request cancelled, but its history stays here.':'Your draft is open. Make your changes, then submit it again.');confirmed(receipt);return true}setActionFailed(true);return false}
 async function download(id:string){if(!files||downloadBusy)return;setDownloadBusy(true);setDownloadError('');try{const blob=await files.download(r.id,id),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=r.selected?.files.find(f=>f.id===id)?.name??'submitted-file';a.click();setTimeout(()=>URL.revokeObjectURL(url),0)}catch{setDownloadError('Couldn\'t download this file. Check your connection and try again.')}finally{setDownloadBusy(false)}}
 const metaDirty=!!r.draft&&(m.fields.title!==r.title||(m.fields.requestedOn??'')!==(r.draft.requestedOn??''))
 const editing=r.canEdit&&!!r.draft
 return <div className="request-detail" data-pending-command={m.locked}>
  <Card raised className="request-title-card">
   <div className="request-title-card__top"><RequestStatus state={r.state} label={r.state==='paused'?'Sent · on hold':undefined}/>{r.trackingId?<span className="request-title-card__id">{r.trackingId}</span>:null}</div>
   <h1 className="request-title-card__h">{r.title}</h1>
   <p className="request-next" role="status"><b>What happens next</b>{nextStep(r)}</p>
   <dl className="request-facts"><div><dt>Service</dt><dd>{r.serviceLabel&&r.serviceLabel!==r.typeLabel?r.serviceLabel+' · '+r.typeLabel:r.typeLabel}</dd></div><div><dt>Needed by (first asked)</dt><dd>{requestDate(r.originalRequestedOn)}</dd></div><div><dt>Agreed date</dt><dd>{r.acceptedOn?requestDate(r.acceptedOn):'Not agreed yet'}</dd></div></dl>
  </Card>
  {room}
  {m.pending?<Card className="request-section" aria-label="Finish your last change"><h2>Finish your last change</h2><p>We couldn't confirm it went through. Please try again. It won't be applied twice.</p>{m.error?<p role="alert" className="request-alert">{m.error}</p>:null}<Button variant="primary" pending={m.busy} pendingLabel="Trying again…" onClick={()=>retry()}>Try again</Button></Card>:null}
  {editing&&r.draft?<div data-edit-form ref={draftForm}><Card className="request-section" aria-labelledby="request-draft-h"><h2 id="request-draft-h">{r.state==='revision_draft'?'Your changes':'Your draft'}</h2>
   <p className="muted">You can save any time. Fill in what's needed, then submit.</p>
   {r.state==='draft'&&prefill?.details?<PrefillNote details={prefill.details}/>:null}
   <div className="configured-form">
   <TextField placeholder="Example: Poster for the speaker reveal" id="saved-request-title" label="Request title" required error={metadataError==='title'?'Add a title.':undefined} value={m.fields.title} maxLength={240} disabled={m.locked} onChange={e=>{setMetadataError('');m.change({...m.fields,title:e.target.value})}}/>
   <TextField id="request-requested-on" type="date" min="0001-01-01" max="9999-12-31" error={metadataError==='date'?'Pick a real date, or leave it empty.':undefined} label="Needed by" hint="The committee confirms the date after they look at it." value={m.fields.requestedOn} disabled={m.locked} onChange={e=>{setMetadataError('');m.change({...m.fields,requestedOn:e.target.value})}}/>
   </div>
   {!options?<InlineError title="Couldn't load the form choices" description="Reload the page to try again. Your draft is already saved." noDeveloper/>:<FormRenderer draftKey={draftKey} definition={r.form} restricted={r.classification==='restricted'} options={options} initial={{values:r.state==='draft'&&prefill&&Object.keys(r.draft.values).length===0?prefillAnswers(r.form,prefill.answers):r.draft.values,money:r.draft.requestedCentavos===null?'':(r.draft.requestedCentavos/100).toFixed(2)}} mode="request" locked={m.locked} submitDisabled={!r.canSubmit} submitLabel={r.state==='revision_draft'?'Submit the changes':'Submit request'}
    extraDirty={metaDirty} onDiscardExtra={()=>{setMetadataError('');m.change({...m.fields,title:r.title,requestedOn:r.draft?.requestedOn??''})}}
    validate={async(values,centavos,intent)=>{
     const invalid=(which:'title'|'date',msg:string)=>{setMetadataError(which);requestAnimationFrame(()=>{if(draftForm.current)focusFirstInvalid(draftForm.current)});throw Error(msg)}
     if(!m.fields.title.trim())invalid('title','Add a title, then try again.')
     if(m.fields.requestedOn&&!validDate(m.fields.requestedOn))invalid('date','Pick a real "Needed by" date, then try again.')
     setMetadataError('');const kind=intent==='save'?'save':r.state==='revision_draft'?'revise':'submit',receipt=await m.run({kind,input:{id:r.id,values,centavos,requestedOn:m.fields.requestedOn||null,title:m.fields.title,version:r.version}});
     if(!receipt)throw Error('We couldn\'t confirm that saved. Your answers are kept. Try again.');
     void celebrate(draftForm.current?.querySelector('button[type=submit][value='+(intent==='save'?'save':'submit')+']'),kind==='save'?'save':'send');
     toast(kind==='save'?'Draft saved':'Sent. We\'ll let you know when they reply.');confirmed(receipt);return{valid:true,errors:{},values,snapshots:{},requestedCentavos:centavos}}}/>}
   {!r.canSubmit?<p className="muted">You can't submit yet because this service isn't fully set up, but your draft is saved. <Link to="/team/ask">Find who to ask</Link>.</p>:null}
  </Card></div>:r.draft&&!r.selected?<Card className="request-section" aria-labelledby="request-saved-h"><h2 id="request-saved-h">Saved draft</h2><p>Needed by {requestDate(r.draft.requestedOn)}</p><RequestPayload form={r.form} values={r.draft.values} snapshots={r.draft.snapshots} centavos={r.draft.requestedCentavos}/></Card>:null}
  {r.canEdit&&r.state==='draft'&&r.revision===0&&api.previewMigration?<MigrationPreview read={api.previewMigration} id={r.id} version={r.version} locked={m.locked}>{api.prepareMigration&&api.reviewMigration&&api.reviewMigrationUndo&&options?<MigrationTools api={api} id={r.id} version={r.version} options={options} locked={m.locked} reason={m.fields.migrationReason??''} changeReason={value=>m.change({...m.fields,migrationReason:value})} send={async command=>{const receipt=await m.run(command);if(receipt)confirmed(receipt)}}/>:null}</MigrationPreview>:null}
  {r.canEdit&&files?<Files api={files} workId={r.id}/>:null}
  {r.selected?<Card className="request-section" aria-labelledby="request-sent-h"><h2 id="request-sent-h">What you sent{r.revisionHeaders.length>1?` (version ${r.selected.revision})`:''}</h2>
   {r.revisionHeaders.length>1?<div className="form-field"><label htmlFor="request-revision">Earlier versions</label><select id="request-revision" value={r.selected.revision} onChange={e=>selectRevision(Number(e.target.value))}>{r.revisionHeaders.map(h=><option key={h.revision} value={h.revision}>Version {h.revision} · {h.title}</option>)}</select></div>:null}
   <p><b>{r.selected.title}</b><br/><span className="muted">Needed by {requestDate(r.selected.requestedOn)} · Sent {requestDate(r.selected.submittedAt)}</span></p>
   <RequestPayload form={r.form} values={r.selected.values} snapshots={r.selected.snapshots} centavos={r.selected.requestedCentavos}/>
   {downloadError?<p role="alert" className="request-alert">{downloadError}</p>:null}
   {r.selected.files.length?<ul className="request-files">{r.selected.files.map(f=><li key={f.id}><span>{f.name} <span className="muted">· {Math.max(1,Math.round(f.size/1024))} KB</span></span><Button variant="secondary" size="sm" disabled={!files||downloadBusy} onClick={()=>download(f.id)}>Download</Button></li>)}</ul>:null}
   <details className="request-tech"><summary>Technical details</summary><p className="record-text muted">File checksum: <code>{r.selected.manifestHash}</code></p></details>
  </Card>:null}
  {r.canRevise||r.canCancel?<Card className="request-section" aria-labelledby="request-actions-h"><h2 id="request-actions-h">Change this request</h2>
   {actionFailed&&m.error&&!cancelOpen?<p role="alert" className="request-alert">{m.error}</p>:null}
   <div className="request-service__acts">{r.canRevise?<Button variant={editing?'secondary':'primary'} disabled={m.locked&&!m.busy} pending={m.busy&&!cancelOpen} pendingLabel="Opening…" onClick={()=>action('begin')}>Edit and resubmit</Button>:null}
    {r.canCancel?<Button variant="danger" disabled={m.locked} onClick={()=>{setReasonError(false);setCancelOpen(true)}}>Cancel request</Button>:null}</div>
  </Card>:null}
  <Sheet open={cancelOpen} onClose={()=>{if(!m.busy)setCancelOpen(false)}} title="Cancel this request?" description="The committee stops working on it, but its history stays visible."
   footer={<SheetActions><Button block variant="primary" pending={m.busy} pendingLabel="Cancelling…" onClick={()=>{if(!m.fields.reason.trim()){setReasonError(true);requestAnimationFrame(()=>focusFirstInvalid(document.querySelector('.st-sheet')??document));return false}return action('cancel')}}>Cancel request</Button><Button block variant="quiet" disabled={m.busy} onClick={()=>setCancelOpen(false)}>Keep it</Button></SheetActions>}>
   <TextAreaField placeholder="Example: We no longer need this" id="request-cancel-reason" label="Why are you cancelling?" hint="The committee sees this." value={m.fields.reason} maxLength={2000} disabled={m.locked} error={reasonError?'Say why in a few words.':undefined} onChange={e=>{setReasonError(false);m.change({...m.fields,reason:e.target.value})}}/>
   {actionFailed&&m.error?<p role="alert" className="request-alert">{m.error}</p>:null}
  </Sheet>
  <Disclosure title="History" icon={<History size={18} strokeWidth={1.75}/>} meta={r.history.total||undefined}>
   <ol className="request-history">{r.history.items.map((h,i)=><li key={h.at+h.action+i}><p>{stateLabel(h.action)}</p><p className="muted">{h.actor} · {requestDate(h.at)} · version {h.revision}</p>{h.reason?<p className="record-text">{h.reason}</p>:null}</li>)}</ol>
   {r.history.total>25||r.history.page>1?<nav className="request-pager" aria-label="History pages"><Button variant="secondary" size="sm" disabled={r.history.page===1} onClick={()=>historyPage(r.history.page-1)}>Previous</Button><span className="muted">Page {r.history.page}</span><Button variant="secondary" size="sm" disabled={r.history.page*25>=r.history.total} onClick={()=>historyPage(r.history.page+1)}>Next</Button></nav>:null}
  </Disclosure>
 </div>
}
