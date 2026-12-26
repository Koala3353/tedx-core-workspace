import {useCallback,useEffect,useState} from 'react'
import{useAutoRefresh}from'../../shared/useAutoRefresh'
import {useParams,useRouteLoaderData} from 'react-router'
import {Check,FileText,LifeBuoy,Mail,ShieldCheck,SlidersHorizontal} from 'lucide-react'
import {Button,Card,Disclosure,InlineError,Row,RowList,Skeleton,StageEmptyState,SelectField,TextAreaField,toast} from '../../../components/stage'
import {isGuest,type WorkspaceContext} from '../../auth/gateway'
import {forgetRecordDrafts} from '../../auth/draftScope'
import {useFinDecision} from '../../finance/DecisionMemory'
import {kindNames,noticeFields,type Notice,type PrivacyApi,type PrivacyHub,type RequestDetail,type RequestKind,type PrivacyCommand} from './api'
import {FulfillmentPanel} from './FulfillmentPanel'
import {formatDateTime} from '../../shared/dates'
import {Pager,PrivacyHead,PvAlert,PvOk,RequestStatus,settle} from './privacy-ui'
import './privacy.css'
export const privacyIdentity=(c:WorkspaceContext)=>c.termId+':'+(isGuest(c)?c.guestAccessId:c.termMembershipId)

/** The privacy notice as labelled sections. Also used by the notice editor's before/after review. */
export function NoticeText({notice,level=2}:{notice:Notice;level?:2|3}){
 const H=level===3?'h3':'h2',H2=level===3?'h4':'h3'
 return <section className="pv-notice"><H className="pv-notice__title">{notice.title}</H><div className="pv-notice__fields">{noticeFields.filter(([k])=>k!=='title'&&k!=='contactRoute').map(([key,label])=><div key={key} className="pv-notice__field"><H2>{label}</H2><p>{notice[key]}</p></div>)}</div>
  <a className="button button--secondary pv-notice__contact" href={notice.contactRoute} target="_blank" rel="noopener noreferrer"><Mail size={18} aria-hidden="true"/>Contact {notice.contactName}</a></section>
}
export function PrivacyPage({api}:{api:PrivacyApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return <PrivacyHubPage key={privacyIdentity(c)} api={api} context={c}/>}
function PrivacyHubPage({api,context}:{api:PrivacyApi;context:WorkspaceContext}){
 const term=context.termId,record='privacy-'+term,[data,setData]=useState<PrivacyHub|null>(null),[state,setState]=useState('loading'),[epoch,setEpoch]=useState(0),[page,setPage]=useState(1),[revision,setRevision]=useState(0),[notice,setNotice]=useState('')
 useEffect(()=>{let live=true;setState('loading');void api.read(term,page).then(v=>{if(live){setData(v);setState('ready')}}).catch(e=>{if(!live)return;if(e?.denied){forgetRecordDrafts(record);setData(null)}setState('error')});return()=>{live=false}},[api,term,page,epoch,context,record])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 useEffect(()=>()=>{forgetRecordDrafts(record);forgetRecordDrafts('privacy-notice-'+term)},[record,term])
 const showRequests=!!data&&(data.intakeAvailable||data.requests.length>0||page>1)
 return <section className="privacy-page pv">
  <PrivacyHead title="Privacy and your data" description="See how your information is used and how to ask for a copy or a correction."/>
  {notice?<PvOk>{notice}</PvOk>:null}
  {state==='loading'&&!data?<Skeleton rows={4} label="Loading privacy information"/>:state==='error'&&!data?<InlineError title="Couldn't load privacy information" description="Check your connection, then try again." onRetry={()=>setEpoch(n=>n+1)}/>:<>
   {state==='error'?<InlineError title="Couldn't refresh" description="What you see may be out of date." onRetry={()=>setEpoch(n=>n+1)}/>:null}
   {data?.intakeAvailable?<PrivacyIntake key={revision} api={api} term={term} record={record} disabled={state!=='ready'} saved={reference=>{const text=reference+' sent. You\'ll see the reply here once it\'s reviewed.';setNotice(text);toast(reference+' sent');setRevision(n=>n+1);setEpoch(n=>n+1)}}/>:null}
   {data&&!data.intakeAvailable?<Card className="pv-card"><h2 className="pv-h2">Requests aren't open yet</h2><p className="pv-muted">Privacy requests aren't set up yet. For questions about your information, contact an admin through People.</p></Card>:null}
   {showRequests&&data?<RowList title="My privacy requests" count={data.requests.length||undefined}>
     {data.requests.length?data.requests.map(r=><Row key={r.id} icon={<FileText/>} title={kindNames[r.kind]} meta={<span className="pv-rowmeta">{r.reference}<RequestStatus state={r.state}/></span>} to={'/privacy/requests/'+r.id} label={`Open ${r.reference}, ${kindNames[r.kind]}`}/>)
      :<li className="pv-empty-row"><StageEmptyState compact title="No requests yet" description="When you ask for something, you'll find it here with its reply."/></li>}
    </RowList>:null}
   {showRequests&&data?<Pager label="Privacy request pages" page={page} hasMore={data.hasMore} onPage={setPage}/>:null}
   {data?.notice?<Card className="pv-card">
     <NoticeText notice={data.notice.definition}/>
     {!data.notice.approved?<PvAlert>Privacy requests are paused while this notice is being reviewed.</PvAlert>:<NoticeAck api={api} term={term} noticeId={data.notice.revisionId} acknowledged={data.notice.acknowledged} refresh={()=>setEpoch(n=>n+1)}/>}
    </Card>:null}
   <RowList title="Related">
    <Row icon={<SlidersHorizontal/>} title="My sharing settings" meta="What other members can see about you" to="/account"/>
    <Row icon={<LifeBuoy/>} title="Help contacts" meta="Who to ask when something is unclear" to="/resources"/>
    {data&&!data.intakeAvailable?<Row icon={<Mail/>} title="Contact an admin" meta="Find them in People" to="/people"/>:null}
    {data?.canAdmin?<Row icon={<ShieldCheck/>} title="Privacy admin tools" meta="Requests, the notice and retention" to="/admin/privacy"/>:null}
   </RowList>
  </>}
 </section>
}
function NoticeAck({api,term,noticeId,acknowledged,refresh}:{api:PrivacyApi;term:string;noticeId:string;acknowledged:boolean;refresh:()=>void}){const m=useFinDecision(api,'privacy-notice-'+term,{});return <div className="pv-ack">
 {acknowledged?<p className="pv-done"><Check size={18} aria-hidden="true"/>You've marked this notice as read.</p>:<><p className="pv-muted">Optional: let the team know you've read this notice.</p><Button variant="secondary" disabled={m.busy} pendingLabel="Saving…" successLabel="Marked as read" onClick={()=>settle(m.run({action:'ack',term,noticeId}).then(r=>{if(r)refresh();return r}))}>{m.pending?'Try again':'Mark as read'}</Button></>}
 {m.error?<PvAlert>{m.error}</PvAlert>:null}</div>}
function PrivacyIntake({api,term,record,disabled,saved}:{api:PrivacyApi;term:string;record:string;disabled:boolean;saved:(reference:string)=>void}){
 const m=useFinDecision(api,record,{kind:'correction',message:''})
 async function run(c?:PrivacyCommand){const r=await m.run(c);if(r?.reference)saved(r.reference);return !!r}
 const needsText=['correction','question'].includes(m.fields.kind)&&!m.fields.message.trim()
 return <Card raised className="pv-card pv-intake" data-unsaved-changes={!!m.fields.message} data-pending-command={m.locked}>
  <h2 className="pv-h2">Ask about your information</h2>
  <p className="pv-muted">We'll confirm it's you before sharing anything.</p>
  <Button block disabled={disabled||m.locked||!!m.fields.message.trim()} pendingLabel="Sending…" successLabel="Request sent" onClick={()=>run({action:'create',term,kind:'access',message:''})}>Request a copy of my information</Button>
  <Disclosure title="Ask for something else">
   <div className="pv-form">
    <p className="pv-muted">A correction, an export, deletion or a privacy question.</p>
    <SelectField id="privacy-request-kind" label="What do you need?" disabled={disabled||m.locked} value={m.fields.kind} onChange={e=>m.change({...m.fields,kind:e.target.value})}>{(['correction','export','deletion','question']as RequestKind[]).map(k=><option key={k} value={k}>{kindNames[k]}</option>)}</SelectField>
    <TextAreaField id="privacy-request-message" label="Details" hint="Keep it short, and don't include passwords, bank details, medical records or other people's private information." maxLength={2000} rows={4} disabled={disabled||m.locked} value={m.fields.message} onChange={e=>m.change({...m.fields,message:e.target.value})}/>
    <Button variant="secondary" disabled={disabled||m.locked||needsText} pendingLabel="Sending…" successLabel="Request sent" onClick={()=>run({action:'create',term,kind:m.fields.kind as RequestKind,message:m.fields.message})}>Send request</Button>
    {needsText&&!m.locked?<p className="pv-muted pv-small">Add a few words about what needs changing to send this.</p>:null}
   </div>
  </Disclosure>
  {m.pending?<Button variant="secondary" disabled={disabled||m.busy} pendingLabel="Sending…" onClick={()=>run()}>Try again</Button>:null}
  {m.error?<PvAlert>{m.error} Your message is kept.</PvAlert>:null}
 </Card>
}
export function PrivacyRequestPage({api}:{api:PrivacyApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext,{privacyRequestId=''}=useParams();return <PrivacyRequestBody key={privacyIdentity(c)+privacyRequestId} api={api} context={c} id={privacyRequestId}/>}
function PrivacyRequestBody({api,context,id}:{api:PrivacyApi;context:WorkspaceContext;id:string}){
 const[request,setRequest]=useState<RequestDetail|null>(null),[state,setState]=useState('loading'),[epoch,setEpoch]=useState(0),[revision,setRevision]=useState(0)
 const refresh=useCallback(()=>setEpoch(n=>n+1),[])
 useEffect(()=>{let live=true;setState('loading');void api.detail(context.termId,id).then(v=>{if(!live)return;setRequest(v);setState(v?'ready':'missing');if(!v)forgetRecordDrafts(id)}).catch(e=>{if(!live)return;if(e?.denied){forgetRecordDrafts(id);setRequest(null)}setState('error')});return()=>{live=false}},[api,context,id,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 useEffect(()=>()=>forgetRecordDrafts(id),[id])
 const back={to:'/privacy',label:'Privacy and your data'}
 return <section className="privacy-page pv">
  {state==='loading'&&!request?<><PrivacyHead back={back} title="Privacy request"/><Skeleton rows={3} label="Loading this request"/></>
  :state==='missing'?<><PrivacyHead back={back} title="Privacy request"/><StageEmptyState art="noAccess" title="This request isn't available" description="It doesn't exist or isn't shared with you."/></>
  :state==='error'&&!request?<><PrivacyHead back={back} title="Privacy request"/><InlineError title="Couldn't load this request" description="Check your connection, then try again." onRetry={refresh}/></>
  :request?<>
   <PrivacyHead back={back} title={kindNames[request.kind]} description={`${request.reference} · Sent ${formatDateTime(request.createdAt)}`}><div className="pv-head__pills"><RequestStatus state={request.state}/></div></PrivacyHead>
   <Card className="pv-card">
    <h2 className="pv-h2">The request</h2>
    {request.accountName?<p className="pv-muted">From {request.accountName}</p>:null}
    <p className="privacy-text">{request.message||'No extra details.'}</p>
   </Card>
   <section className="pv-section" aria-labelledby="pv-replies"><h2 className="pv-h2" id="pv-replies">Replies</h2>
    {request.replies.length?<ol className="pv-replies">{request.replies.map(r=><li key={r.version} className="card pv-reply"><div className="pv-reply__meta"><RequestStatus state={r.state}/><span className="pv-muted pv-small">{formatDateTime(r.at)}</span></div><p className="privacy-text">{r.reply}</p></li>)}</ol>
     :<StageEmptyState compact title="No reply yet" description="You'll see the reply here after someone reviews it."/>}
   </section>
  </>:null}
  {api.fulfillment&&state==='ready'&&request&&['access','export','correction'].includes(request.kind)&&['in_review','fulfilled'].includes(request.state)?<FulfillmentPanel api={api.fulfillment} term={context.termId} request={request} refresh={refresh}/>:null}
  {request?.canReview&&request.state!=='referred'&&request.state!=='fulfilled'?<RequestReview key={revision} api={api} term={context.termId} request={request} disabled={state!=='ready'} refresh={()=>setEpoch(n=>n+1)} saved={()=>{setRequest(null);setRevision(n=>n+1);setEpoch(n=>n+1)}}/>:null}
 </section>
}
function RequestReview({api,term,request,disabled,refresh,saved}:{api:PrivacyApi;term:string;request:RequestDetail;disabled:boolean;refresh:()=>void;saved:()=>void}){const m=useFinDecision(api,'privacy-review:'+request.id,{state:'identity_check',reply:'',base:String(request.version)}),stale=Number(m.fields.base)!==request.version;async function run(c?:PrivacyCommand){const r=await m.run(c);if(r){toast('Reply sent');saved()}else refresh();return !!r}
 return <Card raised className="pv-card" data-unsaved-changes={!!m.fields.reply} data-pending-command={m.locked}>
  <h2 className="pv-h2">Handle this request</h2>
  <p className="pv-muted">Record the next step and send the requester a short reply. Prepare their data in the profile review above, and keep case details out of this reply.</p>
  <div className="pv-form">
   <SelectField id="privacy-review-state" label="Next step" disabled={disabled||m.locked} value={m.fields.state} onChange={e=>m.change({...m.fields,state:e.target.value})}><option value="identity_check">Identity check needed</option><option value="in_review">Under review</option><option value="referred">Referred to the official privacy channel</option></SelectField>
   <TextAreaField id="privacy-reply" label="Reply to the requester" rows={4} maxLength={2000} disabled={disabled||m.locked} value={m.fields.reply} onChange={e=>m.change({...m.fields,reply:e.target.value})}/>
  </div>
  {stale?<div className="pv-warnbox" role="alert"><p>This request changed while you were writing. Your reply is kept. Check the latest replies above first.</p><Button variant="secondary" size="sm" disabled={disabled||m.locked} onClick={()=>m.change({...m.fields,base:String(request.version)})}>Keep my reply</Button></div>:null}
  <div className="pv-actions">
   <Button disabled={disabled||m.locked||stale||!m.fields.reply.trim()} pendingLabel="Sending…" successLabel="Reply sent" onClick={()=>run({action:'review',term,id:request.id,state:m.fields.state as 'identity_check'|'in_review'|'referred',reply:m.fields.reply,version:Number(m.fields.base)})}>Send reply</Button>
   {m.pending?<Button variant="secondary" disabled={disabled||m.busy} pendingLabel="Sending…" onClick={()=>run()}>Try again</Button>:null}
  </div>
  {m.error?<PvAlert>{m.error}</PvAlert>:null}
 </Card>}
