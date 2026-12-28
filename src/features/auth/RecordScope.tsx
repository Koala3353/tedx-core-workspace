import {useEffect,useRef,useState,type ReactNode} from 'react'
import{peekRead}from'../../lib/readCache'
import{useDelayedFlag}from'../../lib/useDelayedFlag'
import{LoadingState}from'../../components/FeedbackState'
import {recordAuthority,useRecordAuthority,type RecordAuthority} from './draftScope'
import {Link,useLocation,useRouteLoaderData} from 'react-router'
import type {AuthGateway,WorkspaceContext} from './gateway'
import {isGuest} from './gateway'
import{WorkView}from'../reports/WorkView'
import{onPageReturn}from'../../lib/pageReturn'
import{pollDelay}from'../shared/useAutoRefresh'

export function CurrentRecordScope({gateway,children}:{gateway:AuthGateway;children:ReactNode}){
 const {pathname}=useLocation(),workspace=useRouteLoaderData('workspace') as WorkspaceContext|undefined
 const parts=pathname.split('/').filter(Boolean),id=parts.at(-1)??''
 const requestScope=async(term:string,record:string)=>{const r=await gateway.requests!.read(term,record);return r?recordAuthority(r.state,['request'],[r.canEdit,r.canSubmit,r.canRevise,r.canCancel]):null}
 let read:(()=>Promise<RecordAuthority|null>)|undefined
 if(parts.length===2&&parts[0]==='tasks'&&gateway.tasks?.detail)read=async()=>{const r=await gateway.tasks!.detail!(id);return r?recordAuthority(r.state??'',['task',r.canManage],[r.canEdit]):null}
 if(parts.length===2&&parts[0]==='deliverables'&&gateway.deliverables&&workspace)read=async()=>{
  const r=await gateway.deliverables!.read(id);if(!r)return null
  const edit=!isGuest(workspace)&&gateway.deliverableCommands?await gateway.deliverableCommands.read(workspace.termId,id):null
  return recordAuthority(edit?.state??r.workflowState??'',['deliverable',r.details!==null,edit?.manager??false],[edit?.editable??false])
 }
 if(parts.length===3&&parts[0]==='requests'&&parts[1]!=='services'&&gateway.requests)read=()=>requestScope(parts[1],id)
 if(parts.length===3&&parts[0]==='finance'&&parts[1]!=='reviews'&&gateway.finance)read=async()=>{const r=await gateway.finance!.read(parts[1],id);return r?recordAuthority(r.request.state,['finance-case'],[r.request.canEdit,r.request.canSubmit,r.request.canRevise,r.request.canCancel]):null}
 if(parts.length===4&&parts[0]==='finance'&&parts[1]==='reviews'&&gateway.finAuthority)read=async()=>{const r=await gateway.finAuthority!.read(parts[2],id);return r?recordAuthority(r.state,['finance-review',r.isOwner],[r.canAssign,r.canDecide,r.canChangeAuthorization]):null}
 if(parts.length===3&&parts[0]==='publicity'&&gateway.publicity)read=async()=>{const r=await gateway.publicity!.read(parts[1],id);if(!r)return null;const request=gateway.requests?await gateway.requests.read(parts[1],id):null;return recordAuthority(r.state,['publicity',r.isOwner],[r.canAssign,r.canDecide,r.canRevoke,request?.canEdit??false,request?.canSubmit??false])}
 if(parts.length===3&&parts[0]==='reviews'&&gateway.inbox)read=async()=>{const r=await gateway.inbox!.read(parts[1],id);return r?recordAuthority(r.state,['review',r.package!==null],[r.canAssign,r.canNote,r.canTriage,r.canComplete,r.actions]):null}
 const task=parts[0]==='tasks',deliverable=parts[0]==='deliverables',guest=workspace&&isGuest(workspace)
 const denied=task||deliverable?<><Link className="button button--secondary" to={guest?'/shared':task?'/tasks':'/deliverables'}>{task?'Back to my tasks':guest?'Back to shared with me':'Back to deliverables'}</Link><h1>{task?'Task cannot be shown':'Deliverable unavailable'}</h1></>:<h1>Record unavailable</h1>
 return read?<RecordScope key={pathname} id={id} read={read} denied={denied} onView={(task||deliverable)&&gateway.reports&&!guest?()=>gateway.reports!.recordView(id):undefined}>{children}</RecordScope>:children
}

export function RecordScope({id,read,children,denied,onView}:{id:string;read:()=>Promise<RecordAuthority|null>;children:ReactNode;denied?:ReactNode;onView?:()=>Promise<void>}){
 const latest=useRef(read);latest.current=read
 const {observe,epoch}=useRecordAuthority(id)
 const [state,setState]=useState<'checking'|'allowed'|'denied'|'error'>('checking')
 // A record opened a moment ago shows again at once; it stays paused (inert) until this check passes.
 const [opened,setOpened]=useState(()=>!!peekRead('task.detail',[id])||!!peekRead('deliverables.detail',[id])),slow=useDelayedFlag(state==='checking',600)
 const [reload,setReload]=useState(0)
 useEffect(()=>{
  let live=true,sequence=0,timer:number|undefined
  // The first check pauses the record; background re-checks keep it usable (the server still
  // enforces access on every action) and only change the state when the answer changes.
  async function check(background:boolean){
   const attempt=++sequence;if(!background)setState('checking')
   try{const signature=await latest.current();if(live&&attempt===sequence){observe(signature);setOpened(signature!==null);setState(signature===null?'denied':'allowed')}}
   catch{if(live&&attempt===sequence&&!background)setState('error')}
  }
  // Re-check on return to the tab (focus and visibility deduped) and every ~2 min while visible,
  // slower when idle and jittered so many open records don't re-check in lockstep.
  const stopReturn=onPageReturn(()=>void check(true),{minGapMs:5_000})
  const tick=()=>{if(document.visibilityState==='visible'&&navigator.onLine!==false)void check(true);timer=window.setTimeout(tick,pollDelay(120_000))}
  void check(false);timer=window.setTimeout(tick,pollDelay(120_000))
  return()=>{live=false;window.clearTimeout(timer);stopReturn()}
 },[id,observe,reload])
 return <><WorkView allowed={state==='allowed'} record={onView}/>{state==='checking'?opened?slow?<p role="status">Checking your access to this record. Your edits stay here while actions are paused.</p>:null:<LoadingState title="Opening this page"/>:null}{state==='denied'?<>{denied}<p role="alert">Your current account can't open this record. Its private drafts have been cleared.</p></>:null}{state==='error'?<p role="alert">Record access could not be checked, but your inputs are kept. Reconnect and then check again.</p>:null}{state==='error'||state==='denied'?<button className="button button--secondary" onClick={()=>setReload(n=>n+1)}>Check record access again</button>:null}{opened?<div key={epoch} inert={state!=='allowed'} hidden={state==='error'}>{children}</div>:null}</>
}
