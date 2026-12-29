import {useEffect,useRef,useState} from 'react'
import {useParams,useRouteLoaderData} from 'react-router'
import {FileText,History} from 'lucide-react'
import {PageHeading,Panel} from '../../components/Page'
import {celebrate} from '../../components/celebrate'
import {EmptyState} from '../../components/FeedbackState'
import {Button,Card,Checkbox,Disclosure,Sheet,SheetActions,StatusPill,TextAreaField,TextField,stateLabel,toast,dismissToast} from '../../components/stage'
import {InlineError,SectionLoader} from '../../components/stage/states'
import {NoAccess} from '../../components/illustrations'
import type {WorkspaceContext} from '../auth/gateway'
import type {FilesApi} from '../files/api'
import type {ApprovalsApi} from '../approvals/api'
import type {InboxApi,TriageView} from '../approvals/inbox-api'
import {useReviewMemory,type ReviewCommand} from '../approvals/Memory'
import type {RoomBookingApi} from '../rooms/api'
import {RoomBookingPanel} from '../rooms/BookingPanel'
import {RefreshButton} from '../shared/RefreshButton'
import {HowThisWorks} from '../shared/HowThisWorks'
import {RequestPayload,requestDate} from './Payload'
import './requests.css'

/*
 * The head's review of a request (route /reviews/:term/:id). One summary, what was sent, then one
 * decision area with Approve as the only red button. Ask for changes, Decline and Add a note each
 * open a sheet with their own note; Approve's note is optional. Assigning reviewers, the agreed
 * date and room booking sit under "More options" unless they are the only thing to do.
 * Replaces approvals/ReviewScreens ReviewPage on this route (round 10 UX review #1); the data,
 * commands and retry memory are the same.
 */

type Kind='activate'|'approve'|'reject'|'request_revision'|'note'|'accepted_date'|'completed'
type Ask='reject'|'request_revision'|'note'
const asks:Record<Ask,{title:string;label:string;sample:string;hint:string;confirm:string;done:string}>={
 request_revision:{title:'Ask for changes',label:'What needs to change?',sample:'Example: Please add the event date and the size you need',hint:'The requester sees this and can send a new version.',confirm:'Send back for changes',done:'Sent back'},
 reject:{title:'Decline this request',label:'Why are you declining it?',sample:'Example: We are fully booked that week',hint:'The requester sees this, and declining ends this request.',confirm:'Decline request',done:'Declined'},
 note:{title:'Add a note',label:'Note',sample:'Example: Waiting for the file from the requester',hint:'The requester, reviewers and the service head can read this. Keep personal or money details out of it.',confirm:'Add note',done:'Added'},
}
const identity=(c:WorkspaceContext)=>c.termId+('memberId'in c?c.memberId:c.guestAccessId)

export function RequestReviewPage({api,inbox,files,roomBookings}:{api:ApprovalsApi;inbox:InboxApi;files?:FilesApi;roomBookings?:RoomBookingApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,{reviewTermId='',reviewId=''}=useParams()
 return <ReviewBody key={identity(c)+reviewTermId+reviewId} term={reviewTermId} id={reviewId} api={api} inbox={inbox} files={files} roomBookings={'memberId'in c&&c.termId===reviewTermId?roomBookings:undefined}/>
}

function ReviewBody({term,id,api,inbox,files,roomBookings}:{term:string;id:string;api:ApprovalsApi;inbox:InboxApi;files?:FilesApi;roomBookings?:RoomBookingApi}){
 const[r,setRecord]=useState<TriageView|null>(null),[loading,setLoading]=useState(true),[error,setError]=useState(false),[reload,setReload]=useState(0)
 const[reviewed,setReviewed]=useState(false),[confirmError,setConfirmError]=useState(''),[downloading,setDownloading]=useState<string|null>(null),[settling,setSettling]=useState(false),[refreshFailed,setRefreshFailed]=useState(false)
 const[ask,setAsk]=useState<Ask|null>(null),[askNote,setAskNote]=useState(''),[askError,setAskError]=useState(''),[hasRoom,setHasRoom]=useState(false)
 const m=useReviewMemory(term+id,api,inbox),seen=useRef<string|null>(null),hadRecord=useRef(false),askField=useRef<HTMLTextAreaElement>(null)
 const refresh=(afterAction=false)=>{if(afterAction)setSettling(true);setReload(n=>n+1)}
 // Stale-while-refresh: keep the request on screen while it reloads; after an action the controls stay locked until the fresh copy lands.
 useEffect(()=>{let live=true;void inbox.read(term,id).then(value=>{if(live){const version=value?value.revision+':'+value.version:null;if(version!==seen.current)setReviewed(false);seen.current=version;hadRecord.current=!!value;setRecord(value);setError(false);setRefreshFailed(false);setLoading(false);setSettling(false)}}).catch(()=>{if(live){
  if(hadRecord.current)setRefreshFailed(true);else{setRecord(null);setError(true)}setLoading(false);setSettling(false)}});return()=>{live=false}},[inbox,term,id,reload])
 useEffect(()=>{const focus=()=>setReload(n=>n+1);window.addEventListener('focus',focus);return()=>window.removeEventListener('focus',focus)},[])
 useEffect(()=>{if(!refreshFailed)return;const t=toast('We couldn\'t refresh this. You\'re looking at what you last saw.',{tone:'error',action:{label:'Try again',run:()=>setReload(n=>n+1)}});return()=>dismissToast(t)},[refreshFailed])
 useEffect(()=>{if(m.error)toast(m.error,{tone:'error'})},[m.error])
 // Only room-booking requests have a booking workspace (the server returns null for the rest).
 useEffect(()=>{if(!roomBookings)return;let live=true;void roomBookings.workspace(term,id).then(w=>{if(live)setHasRoom(!!w)}).catch(()=>{if(live)setHasRoom(false)});return()=>{live=false}},[roomBookings,term,id,reload])
 const locked=m.locked||settling

 /** Runs one command. The server needs a note on every command, so an empty optional note becomes a plain record line. */
 async function command(kind:Kind,note:string,from?:HTMLElement|null):Promise<boolean>{
  if(!r||locked)return false
  const base={requestId:id,revision:r.revision,version:r.version,key:crypto.randomUUID()},assignment=r.assignments.find(a=>a.isMe)
  const reason=note.trim()||(kind==='approve'?approveLabel(r)+'.':kind==='activate'?'Reviewers assigned.':kind==='accepted_date'?'Agreed date set to '+requestDate(m.fields.acceptedOn)+'.':kind==='completed'?'Marked done.':'')
  let attempt:ReviewCommand
  if(kind==='activate'){const reviewers=m.fields.reviewers?m.fields.reviewers.split(','):null;attempt={kind:'activate',input:{...base,stageKey:r.stageKey,reviewers,reason}}}
  else if(kind==='approve'||kind==='reject'||kind==='request_revision'){if(!assignment){toast('You\'re not an assigned reviewer on this version. Refresh, or ask the service head to assign you.',{tone:'error'});return false}attempt={kind:'transition',input:{...base,assignmentId:assignment.id,stageKey:r.stageKey,action:kind,reason,evidenceManifestId:r.externalEvidenceRequired&&m.fields.evidence==='yes'?r.manifestId:null}}}
  else attempt={kind:'triage',input:{...base,action:kind,note:reason,acceptedOn:kind==='accepted_date'?m.fields.acceptedOn||null:null}}
  const win=kind==='completed'||kind==='approve'&&r.stageOutcome!=='revision'&&r.stageOutcome!=='rejected'
  const done=await m.run(attempt)
  if(done){void celebrate(from??undefined,win?'complete':'save');if(kind==='approve')m.change({...m.fields,reason:''})}
  refresh(true)
  return !!done
 }
 /** A decision needs the "I reviewed this version" tick first; the reminder shows next to the box. */
 function needsConfirm(){if(reviewed)return false;setConfirmError('Tick this box first to confirm you checked this version.');const box=document.getElementById('review-confirm');box?.focus({preventScroll:true});box?.scrollIntoView({block:'center'});return true}
 function openAsk(kind:Ask){if(kind!=='note'&&needsConfirm())return;setAsk(kind);setAskNote('');setAskError('')}
 async function sendAsk(from:HTMLElement|null){if(!ask)return false;if(!askNote.trim()){setAskError(ask==='note'?'Write the note first.':'Add a short reason, since the requester sees it.');askField.current?.focus();return false}
  const ok=await command(ask,askNote,from);if(ok){setAsk(null);toast(ask==='note'?'Note added.':ask==='reject'?'Request declined.':'Sent back for changes.')}return ok}
 async function download(asset:string){if(!files||!r?.package||downloading)return;setDownloading(asset);try{const blob=await files.download(r.package.downloadContext,asset),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=r.package.files.find(f=>f.id===asset)?.name??'review-evidence';a.click();setTimeout(()=>URL.revokeObjectURL(url),0)}catch{toast('Couldn\'t download this file. Try again in a moment.',{tone:'error'})}finally{setDownloading(null)}}

 if(loading&&!r)return <div className="request-detail"><PageHeading title="Review request"/><SectionLoader rows={4} label="Loading request"/></div>
 if(error)return <div className="request-detail"><PageHeading title="Review request"/><InlineError title="Couldn't load this request" description="Check your connection, then try again. What you typed is still here." onRetry={()=>{setLoading(true);refresh()}}/></div>
 if(!r)return <div className="request-detail"><PageHeading title="Review request"/><EmptyState illustration={<NoAccess/>} title="You can't open this review" description="It may have been reassigned to someone else. Check your Inbox."/></div>

 const decide=r.canAct&&r.actions.length>0
 // The main action: the decision when there is one, else assigning reviewers, else finishing the request.
 const primary:'decide'|'assign'|'complete'|null=decide?'decide':r.canAssign?'assign':r.canComplete?'complete':null
 const assignBlock=<fieldset disabled={locked} className="rq-review__fieldset"><legend>Choose reviewers · {r.requiredSlots} needed</legend><p className="muted">Leave everyone unticked to use the service's default reviewers.</p>
  {r.reviewerChoices.map(choice=><Checkbox key={choice.id} label={choice.name} checked={m.fields.reviewers.split(',').includes(choice.id)} onChange={e=>{const selected=m.fields.reviewers?m.fields.reviewers.split(','):[];m.change({...m.fields,reviewers:(e.target.checked?[...selected,choice.id]:selected.filter(x=>x!==choice.id)).join(',')})}}/>)}
  <Button variant={primary==='assign'?'primary':'secondary'} pendingLabel="Assigning…" successLabel="Assigned" onClick={e=>command('activate','',e.currentTarget)}>Assign reviewers</Button></fieldset>
 const dateBlock=<fieldset disabled={locked} className="rq-review__fieldset"><legend>Agreed date</legend><p className="muted">The requester asked for {requestDate(r.requestedOn)}. Their date stays on record.</p>
  <div className="rq-review__inline"><TextField id="review-date" label="New agreed date" type="date" value={m.fields.acceptedOn} onChange={e=>m.change({...m.fields,acceptedOn:e.target.value})}/>
  <Button variant="secondary" disabled={!m.fields.acceptedOn} pendingLabel="Saving…" successLabel="Saved" onClick={e=>command('accepted_date','',e.currentTarget)}>Save agreed date</Button></div></fieldset>
 const completeButton=<Button variant={primary==='complete'?'primary':'secondary'} disabled={locked} successLabel="Done" onClick={e=>command('completed','',e.currentTarget)}>Mark request done</Button>
 const more=[r.canAssign&&primary!=='assign',r.canTriage,r.canNote,r.canComplete&&primary!=='complete',hasRoom&&!!roomBookings].some(Boolean)
 const historyCount=r.decisions.length+r.triageHistory.length

 return <div className="request-detail rq-review">
  <PageHeading title="Review request" description="Check what was sent, then make your decision."/>
  <HowThisWorks><p>Approving here covers this request only. Spending still needs Finance (FIN) approval, and posts still need Publicity (MCD) sign-off.</p></HowThisWorks>
  {m.pending?<Card raised className="rq-review__retry" role="alert"><p><strong>We couldn't confirm your last action.</strong> Please try again, and it won't be recorded twice.</p><Button variant="secondary" pending={m.busy} pendingLabel="Trying again…" onClick={()=>m.run().then(()=>refresh(true))}>Try again</Button></Card>:null}

  <Card className="review-summary rq-review__summary" aria-labelledby="review-title">
   <div className="review-summary__head"><h2 id="review-title">{r.package?.title||r.typeLabel}</h2><StatusPill state={r.state}/><RefreshButton onRefresh={()=>refresh()} disabled={m.busy||settling}/></div>
   <p className="muted">{r.trackingId} · {r.serviceLabel} · {r.stageLabel}{r.revision>1?' · Version '+r.revision:''}</p>
   <dl className="rq-review__facts">
    <div><dt>Needed by</dt><dd>{requestDate(r.requestedOn)}{r.originalRequestedOn&&r.originalRequestedOn!==r.requestedOn?' (first asked for '+requestDate(r.originalRequestedOn)+')':''}</dd></div>
    <div><dt>Agreed date</dt><dd>{r.acceptedOn?requestDate(r.acceptedOn):'Not agreed yet'}</dd></div>
    {r.assignments.length?<div><dt>Reviewers</dt><dd>{r.assignments.filter(a=>a.current).map(a=>a.name+(a.isMe?' (you)':'')).join(', ')||'None right now'}</dd></div>:null}
   </dl>
   {r.effectivePaused?<p role="status" className="rq-review__hold">On hold: {stateLabel(r.effectivePauseReason??'needs a reviewer')}</p>:null}
  </Card>

  {r.package?<Panel title="What they sent"><RequestPayload form={r.package.form} values={r.package.values} snapshots={r.package.snapshots} centavos={r.package.requestedCentavos}/>
   {r.package.files.length?<ul className="rq-review__files">{r.package.files.map(f=><li key={f.id} className="review-file"><FileText size={16} aria-hidden="true"/><span>{f.name} · {Math.max(1,Math.round(f.size/1024))} KB</span><Button variant="quiet" size="sm" disabled={!files||!!downloading} pending={downloading===f.id} pendingLabel="Downloading…" aria-label={'Download '+f.name} onClick={()=>download(f.id)}>Download</Button></li>)}</ul>:null}
   <Disclosure title="Technical details"><p className="record-text">Files fingerprint (SHA-256): <code>{r.package.manifestHash}</code></p></Disclosure></Panel>
   :<p className="muted">Only the requester and assigned reviewers can see what was sent.</p>}

  {primary?<Card raised as="section" className="rq-review__decision" aria-labelledby="review-decision">
   <h2 id="review-decision">{primary==='decide'?'Your decision':primary==='assign'?'Choose who reviews this':'Finish this request'}</h2>
   {primary==='decide'?<fieldset disabled={locked} className="rq-review__fieldset">
    <legend className="visually-hidden">Decision on this version</legend>
    <Checkbox id="review-confirm" label="I checked this version and its files" checked={reviewed} aria-describedby={confirmError?'review-confirm-error':undefined} onChange={e=>{setReviewed(e.target.checked);if(e.target.checked)setConfirmError('')}}/>
    {confirmError?<p id="review-confirm-error" className="field-error" role="alert">{confirmError}</p>:null}
    {r.externalEvidenceRequired?<Checkbox label="Attach these files to the decision record" checked={m.fields.evidence==='yes'} onChange={e=>m.change({...m.fields,evidence:e.target.checked?'yes':''})}/>:null}
    {r.actions.includes('approve')?<TextAreaField placeholder="Example: Approved. We will send the files on Friday." id="review-reason" label="Note for the requester (optional)" rows={2} maxLength={2000} value={m.fields.reason} onChange={e=>m.change({...m.fields,reason:e.target.value})} hint="This is sent with your approval. Keep personal or money details out of it."/>:null}
    <div className="rq-review__actions">
     {r.actions.includes('approve')?<Button pendingLabel="Saving…" successLabel="Done" onClick={e=>{if(needsConfirm())return Promise.resolve(false);return command('approve',m.fields.reason,e.currentTarget)}}>{approveLabel(r)}</Button>:null}
     {r.actions.includes('request_revision')?<Button variant="secondary" onClick={()=>openAsk('request_revision')}>Ask for changes</Button>:null}
     {r.actions.includes('reject')?<Button variant="quiet" onClick={()=>openAsk('reject')}>Decline</Button>:null}
    </div>
   </fieldset>:primary==='assign'?assignBlock:<><p className="muted">This version is approved. Mark it done when the work is handed over.</p>{completeButton}</>}
  </Card>:null}

  {more?<Disclosure title="More options" meta={[r.canAssign&&primary!=='assign'?'Reviewers':null,r.canTriage?'Agreed date':null,hasRoom?'Room booking':null,r.canNote?'Notes':null].filter(Boolean).join(' · ')}>
   <div className="rq-review__more">
    {r.canAssign&&primary!=='assign'?<section aria-label="Reviewers">{assignBlock}</section>:null}
    {r.canTriage?<section aria-label="Agreed date">{dateBlock}</section>:null}
    {r.canComplete&&primary!=='complete'?<section aria-label="Finish"><p className="muted">You can mark the request done after this version is approved.</p>{completeButton}</section>:null}
    {r.canNote?<section aria-label="Notes"><Button variant="secondary" disabled={locked} onClick={()=>openAsk('note')}>Add a note</Button></section>:null}
    {hasRoom&&roomBookings?<section aria-label="Room booking"><RoomBookingPanel api={roomBookings} term={term} request={id} files={files} refreshToken={reload} autoOpen={false}/></section>:null}
   </div>
  </Disclosure>:null}

  <Disclosure title="Decisions and notes" icon={<History size={18} aria-hidden="true"/>} meta={historyCount?String(historyCount):'None yet'}>
   {historyCount?<ol className="rq-review__history">
    {r.decisions.map(d=><li key={'d'+d.id}><strong>{stateLabel(d.action)}</strong> · {d.name} · {requestDate(d.at)}{d.reason?<p className="record-text">{d.reason}</p>:null}</li>)}
    {r.triageHistory.map(t=><li key={'t'+t.id}><strong>{stateLabel(t.kind)}</strong> · {t.name} · {requestDate(t.at)}{t.acceptedOn?' · '+requestDate(t.acceptedOn):''}<p className="record-text">{t.note}</p></li>)}
   </ol>:<p className="muted">There are no decisions or notes yet. Check a note before you add it, because it can't be edited afterwards.</p>}
  </Disclosure>

  <Sheet open={!!ask} onClose={()=>setAsk(null)} title={ask?asks[ask].title:''} initialFocus={askField}
   footer={ask?<SheetActions><Button block variant={ask==='reject'?'danger':'primary'} pendingLabel="Sending…" successLabel={asks[ask].done} onClick={e=>sendAsk(e.currentTarget)}>{asks[ask].confirm}</Button><Button block variant="quiet" onClick={()=>setAsk(null)}>Cancel</Button></SheetActions>:null}>
   {ask?<TextAreaField placeholder={asks[ask].sample} ref={askField} id="review-ask-note" label={asks[ask].label} required rows={4} maxLength={2000} value={askNote} error={askError||undefined} hint={asks[ask].hint} onChange={e=>{setAskNote(e.target.value);if(e.target.value.trim())setAskError('')}}/>:null}
  </Sheet>
 </div>
}

function approveLabel(r:TriageView){return r.stageOutcome==='completed'?'Mark this step done':r.stageOutcome==='revision'?'Send back for changes':r.stageOutcome==='rejected'?'Decline':'Approve'}
