import {useEffect,useRef,useState} from 'react'
import {useRouteLoaderData} from 'react-router'
import {Clock,Database,Eye,FileText,HardDrive,KeyRound,Pencil} from 'lucide-react'
import {Button,Card,Checkbox,Disclosure,InlineError,NoAccessState,Row,RowList,Skeleton,StageEmptyState,TextField,toast} from '../../../components/stage'
import {Pager,PrivacyHead,PvAlert,PvOk,RequestStatus} from './privacy-ui'
import {isGuest,type WorkspaceContext} from '../../auth/gateway'
import {forgetRecordDrafts} from '../../auth/draftScope'
import {useFinDecision} from '../../finance/DecisionMemory'
import {kindNames,noticeFields,validNotice,type Notice,type NoticeConfiguration,type NoticeReview,type PrivacyApi,type PrivacyCommand,type RequestSummary} from './api'
import {NoticeText,privacyIdentity} from './Privacy'
import {HowThisWorks} from '../../shared/HowThisWorks'
import {useAutoRefresh} from '../../shared/useAutoRefresh'
import {formatDateTime} from '../../shared/dates'
const blank=()=>Object.fromEntries([['version',1],...noticeFields.map(([k])=>[k,k==='title'?'Privacy notice':''])])as Notice
export function PrivacyAdministration({api}:{api:PrivacyApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return isGuest(c)?<section className="pv"><PrivacyHead title="Privacy tools"/><NoAccessState description="Guests can't use privacy admin tools."/></section>:<Administration key={privacyIdentity(c)} api={api} context={c}/>}
function Administration({api,context}:{api:PrivacyApi;context:WorkspaceContext}){
 const term=context.termId,record='privacy-notice-editor-'+term,[allowed,setAllowed]=useState(false),[queue,setQueue]=useState<{items:RequestSummary[];page:number;hasMore:boolean}|null>(null),[data,setData]=useState<NoticeConfiguration|null>(null),[state,setState]=useState('loading'),[epoch,setEpoch]=useState(0),[revision,setRevision]=useState(0),[page,setPage]=useState(1),[open,setOpen]=useState(false),[locked,setLocked]=useState(false),[notice,setNotice]=useState('')
 useEffect(()=>{let live=true;setState('loading');void api.read(term).then(async h=>{if(!live)return;if(!h.canAdmin){forgetRecordDrafts(record);setAllowed(false);setData(null);setQueue(null);setState('denied');return}const[q,n]=await Promise.all([api.inbox(term,page),open?api.notice(term):Promise.resolve(null)]);if(live){setAllowed(true);setQueue(q);if(n)setData(n);setState('ready')}}).catch(e=>{if(!live)return;if(e?.denied){forgetRecordDrafts(record);setAllowed(false);setData(null);setQueue(null);setLocked(false);setState('denied')}else setState('error')});return()=>{live=false}},[api,term,page,open,epoch,context,record])
 useAutoRefresh(()=>setEpoch(n=>n+1),{paused:locked})
 useEffect(()=>()=>forgetRecordDrafts(record),[record])
 const head={back:{to:'/admin',label:'Setup'},title:'Privacy tools',description:"Handle members' privacy requests and publish the privacy notice."}
 return <section className="privacy-editor pv">
  <PrivacyHead {...head}/>
  <HowThisWorks><p>The privacy person in charge is the person assigned to handle privacy requests. Only they can open requests here. Being an admin doesn't give access to request contents, Budget or Check-ins records.</p></HowThisWorks>
  {notice?<PvOk>{notice}</PvOk>:null}
  {state==='loading'&&!queue?<Skeleton rows={3} label="Loading privacy tools"/>
  :state==='denied'?<NoAccessState title="No privacy person in charge yet" description="Only the assigned person can open requests here. Assign one in Roles and access." contact={{name:'Roles and access',href:'/admin/access'}}/>
  :state==='error'&&!queue?<InlineError title="Couldn't load privacy tools" description="What you typed is still here. Check your connection, then try again." onRetry={()=>setEpoch(n=>n+1)}/>
  :allowed&&queue?<>
   {state==='error'?<InlineError title="Couldn't refresh" description="What you typed is still here." onRetry={()=>setEpoch(n=>n+1)}/>:null}
   <RowList title="Requests to handle" count={queue.items.length}>
    {queue.items.length?queue.items.map(r=><Row key={r.id} icon={<FileText/>} title={`${r.reference}: ${kindNames[r.kind]}`} meta={<span className="pv-rowmeta">{r.accountName??'Member'}, requested {formatDateTime(r.createdAt)}<RequestStatus state={r.state}/></span>} to={'/privacy/requests/'+r.id} label={`Open ${r.reference}, ${kindNames[r.kind]}`}/>)
     :<li className="pv-empty-row"><StageEmptyState compact title="No privacy requests this term" description="There are no new requests right now."/></li>}
   </RowList>
   <p className="pv-muted pv-small">Opening a request and replying to it are logged.</p>
   <Pager label="Request pages" page={page} hasMore={queue.hasMore} disabled={locked} onPage={setPage}/>
  </>:null}
  {allowed?<>
   <RowList title="More privacy tools">
    {api.backupHealth?<Row icon={<HardDrive/>} title="Backup and recovery health" meta="Whether backups are recent and a restore has been tested" to="/admin/privacy/recovery"/>:null}
    <Row icon={<Clock/>} title="How long we keep things" meta="How long each kind of record is kept, and holds" to="/admin/privacy/retention"/>
    <Row icon={<Database/>} title="Data sources and recovery log" meta="Where information is stored, and erased records" to="/admin/privacy/disposition"/>
    <Row icon={<KeyRound/>} title="Temporary Budget access" meta="One Budget plan for a short time, with a second approval" to="/admin/privacy/emergency"/>
    <Row icon={<Eye/>} title="Privacy and your data" meta="The member view of this page" to="/privacy"/>
   </RowList>
   <Card className="pv-card">
    <h2 className="pv-h2">Privacy notice</h2>
    <p className="pv-muted">What members read on Privacy and your data. Changes need outside approval before publishing.</p>
    <div className="pv-actions">{!open?<Button variant="secondary" icon={<Pencil size={18} aria-hidden="true"/>} onClick={()=>setOpen(true)}>Edit privacy notice</Button>:<Button variant="quiet" disabled={locked} data-discard-edits onClick={()=>{forgetRecordDrafts(record);setOpen(false);setData(null);setNotice('')}}>Close notice editor</Button>}</div>
    {open&&!data&&state==='loading'?<Skeleton rows={2} variant="lines" label="Loading the notice"/>:null}
   </Card>
   {open&&data&&state!=='denied'?<NoticeEditor key={revision} api={api} data={data} term={term} record={record} disabled={state!=='ready'} onLock={setLocked} refresh={()=>setEpoch(n=>n+1)} denied={()=>{forgetRecordDrafts(record);setData(null);setQueue(null);setAllowed(false);setState('denied');setLocked(false)}} saved={published=>{const t=published?'Privacy notice published.':'Draft notice saved. Members still see the published version.';setNotice(t);toast(t);setData(null);setRevision(n=>n+1);setEpoch(n=>n+1)}}/>:null}
  </>:null}
 </section>
}
function NoticeEditor({api,data,term,record,disabled,onLock,refresh,denied,saved}:{api:PrivacyApi;data:NoticeConfiguration;term:string;record:string;disabled:boolean;onLock:(v:boolean)=>void;refresh:()=>void;denied:()=>void;saved:(v:boolean)=>void}){
 const draft=data.drafts[0],privateDraft=draft&&!draft.publishedVersionId?draft:null,initial=JSON.stringify(privateDraft?.definition??data.definition??blank()),alive=useRef(true)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 const runner={run:async(c:PrivacyCommand,key:string)=>{const r=await api.run(c,key);if(alive.current&&!r.ok){if(r.error.kind==='permission_denied')denied();else if(r.error.kind==='stale_version')refresh()}return r}},m=useFinDecision(runner,record,{definition:initial,baseline:initial,base:String(privateDraft?.baseVersion??data.version),version:String(draft?.version??0),baselineBase:String(privateDraft?.baseVersion??data.version),baselineVersion:String(draft?.version??0),rollback:privateDraft?.rollbackVersionId??'',baselineRollback:privateDraft?.rollbackVersionId??'',reason:''}),value=JSON.parse(m.fields.definition)as Notice
 const[review,setReview]=useState<{value:NoticeReview;signature:string}|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[history,setHistory]=useState(data.history),[before,setBefore]=useState(data.nextBefore)
 const dirty=m.fields.definition!==m.fields.baseline||m.fields.base!==m.fields.baselineBase||m.fields.version!==m.fields.baselineVersion||m.fields.rollback!==m.fields.baselineRollback,stale=Number(m.fields.base)!==data.version||Number(m.fields.version)!==(draft?.version??0),signature=JSON.stringify([m.fields.definition,m.fields.base,m.fields.version,m.fields.rollback,draft?.draftId,data.version]),current=review?.signature===signature?review.value:null,valid=validNotice(value),locked=disabled||m.locked||busy
 useEffect(()=>onLock(m.locked||busy),[m.locked,busy,onLock])
 function replace(v:Notice,rollback=''){m.change({...m.fields,definition:JSON.stringify(v),rollback});setReview(null);setConfirmed(false)}
 async function execute(c?:PrivacyCommand){const action=m.pending?.command.action??c?.action,r=await m.run(c);if(r&&alive.current)saved(action==='publishNotice');return !!r}
 async function inspect(){if(!privateDraft||dirty||stale)return false;setBusy(true);setError('');setReview(null);setConfirmed(false);try{const r=await api.preview(privateDraft.draftId);if(alive.current)setReview({value:r,signature})}catch(e){if(alive.current){setError('Couldn\'t load the review. What you typed is still here.');if((e as{denied?:boolean}).denied)denied()}}finally{if(alive.current)setBusy(false)}}
 return <Card raised className="pv-card" data-unsaved-changes={dirty||!!m.fields.reason} data-pending-command={m.locked||busy}>
  <h2 className="pv-h2">Privacy notice draft</h2>
  <p className="pv-muted">Use the wording your school or org has approved. Leave a field blank if it hasn't been decided. The notice also needs approval recorded outside this app before it can be published.</p>
  <div className="pv-form"><fieldset disabled={locked}><legend className="visually-hidden">Notice content</legend>{noticeFields.map(([key,label])=><TextField key={key} id={'privacy-notice-'+key} label={label} value={value[key]} maxLength={key==='title'?200:2000} onChange={e=>replace({...value,[key]:e.target.value})}/>)}</fieldset></div>
  {!valid?<p className="pv-muted">Fill in every field with plain text. The contact must be an https:// or email link.</p>:null}
  {stale?<div className="pv-warnbox" role="alert"><p>Someone changed the notice while you were editing. Your text is kept. Compare the versions before continuing.</p><div className="pv-compare"><div><p className="pv-compare__label">Published</p>{data.definition?<NoticeText notice={data.definition} level={3}/>:<p className="pv-muted">No published notice.</p>}</div>{draft?<div><p className="pv-compare__label">Latest draft</p><NoticeText notice={draft.definition} level={3}/></div>:null}</div><Button variant="secondary" size="sm" disabled={locked} onClick={()=>{m.change({...m.fields,base:String(data.version),version:String(draft?.version??0),rollback:''});setReview(null);setConfirmed(false)}}>Keep my version</Button></div>:null}
  <div className="pv-actions">
   <Button variant="secondary" pendingLabel="Saving…" successLabel="Draft saved" disabled={locked||stale||!valid} onClick={()=>execute({action:'saveNotice',term,definition:value,baseVersion:Number(m.fields.base),version:Number(m.fields.version),rollbackVersionId:m.fields.rollback||null})}>Save draft</Button>
   <Button variant="secondary" pendingLabel="Loading…" disabled={locked||stale||dirty||!privateDraft||!valid} onClick={()=>inspect().then(()=>false)}>Review before publishing</Button>
  </div>
  {current?<Card className="pv-card"><h3 className="pv-h3">Review and publish</h3>
   <div className="pv-compare"><div><p className="pv-compare__label">Before</p>{current.previous?<NoticeText notice={current.previous} level={3}/>:<p className="pv-muted">No published notice.</p>}</div><div><p className="pv-compare__label">After</p><NoticeText notice={current.proposed} level={3}/></div></div>
   <p className="pv-muted">You can't publish until the outside approval for this exact wording is recorded.</p>
   <TextField id="privacy-publication-reason" label="Reason for publishing" disabled={locked} maxLength={2000} value={m.fields.reason} onChange={e=>m.change({...m.fields,reason:e.target.value})}/>
   <Checkbox disabled={locked} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} label="I've checked this notice"/>
   <div className="pv-actions"><Button pendingLabel="Publishing…" successLabel="Published" disabled={locked||dirty||stale||current.stale||!confirmed||!m.fields.reason.trim()} onClick={()=>privateDraft?execute({action:'publishNotice',draftId:privateDraft.draftId,version:privateDraft.version,reviewHash:current.reviewHash,reason:m.fields.reason}):false}>Publish notice</Button></div>
  </Card>:null}
  {m.pending?<div className="pv-actions"><Button variant="secondary" disabled={disabled||m.busy} pendingLabel="Trying again…" onClick={()=>execute()}>Try again</Button></div>:null}
  {m.error||error?<PvAlert>{m.error||error} What you typed is still here.</PvAlert>:null}
  <Disclosure title="Past versions" meta={history.length}><div className="pv-form">{history.length?history.map(h=><div key={h.id} className="pv-version"><h3 className="pv-h3">Version {h.version}</h3>{h.reason?<p className="pv-muted">{h.reason}</p>:null}{h.supported?<NoticeText notice={h.definition} level={3}/>:<p className="pv-muted">This version is too old to restore.</p>}<div className="pv-actions"><Button variant="quiet" size="sm" disabled={locked||!h.supported} onClick={()=>replace(h.definition,h.id)}>Restore version {h.version}</Button></div></div>):<p className="pv-muted">No past versions.</p>}
   {before?<Button variant="secondary" size="sm" disabled={locked} pendingLabel="Loading…" onClick={()=>{setBusy(true);return api.notice(term,before).then(v=>{if(alive.current){setHistory([...history,...v.history]);setBefore(v.nextBefore)}return false}).catch(()=>{setError('Couldn\'t load older versions. Try again.');return false}).finally(()=>{if(alive.current)setBusy(false)})}}>Show older versions</Button>:null}</div></Disclosure>
 </Card>
}
