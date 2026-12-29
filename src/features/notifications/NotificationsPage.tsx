import { lazyExport } from '../../lib/appUpdate'
import {formatDateTime,formatDay,formatDue} from '../shared/dates'
import {useListEnter} from '../../components/useListEnter'
const failureState:Record<string,string>={failed:'failed',pending:'waiting to retry',claimed:'sending now'}
const failureCode:Record<string,string>={dispatch_failed:'the update could not be created',lease_expired:'a run stopped before finishing'}
import{Suspense,useContext,useEffect,useRef,useState}from 'react'
import{Link,useRouteLoaderData}from 'react-router'
import{AtSign,Bug,CalendarClock,CheckCheck,CircleCheckBig,Clock,Code2,FileCheck2,Flag,Handshake,Inbox as Inbox_,ListChecks,Mail,MailOpen,Megaphone,MessageSquareText,SlidersHorizontal,TriangleAlert}from 'lucide-react'
import{Button,Disclosure,InlineError,Row,RowList,SectionLoader,StageEmptyState,TextField,announce,toast}from '../../components/stage'
import type{WorkspaceContext}from '../auth/gateway'
import{useFinDecision}from '../finance/DecisionMemory'
import type{NotificationPage,NotificationCommand,NotificationRow,Failure}from './api'
import {ProposalEditor} from '../admin/notifications/ProposalEditor'
import {DeliveryHealth} from './DeliveryHealth'
import '../overview/overview.css'
import './notifications.css'
import {Context,type Center} from './Notifications'
// Admin-made alert rules load only where they are shown.
const SavedNotificationRules = lazyExport(() => import('../admin/notifications/SavedRules'), 'SavedNotificationRules', { reload: true })
export function Notifications(){
 const c=useContext(Context),workspace=useRouteLoaderData('workspace') as WorkspaceContext|undefined
 // The notification center above already refreshes on return to the tab and on a timer.
 return <div className="notif-page">
  <header className="notif-page__head"><h1>Notifications</h1>
   {c?.value?<div className="notif-page__tools"><p role="status">{c.value.unread?`${c.value.unread} unread`:'All read'}</p>{c.api.markAll?<MarkAllRead center={c}/>:null}</div>:null}
  </header>
  {c?<>
    {c.error?<InlineError title="Couldn't load notifications" description="Check your connection and try again." onRetry={c.refresh}/>:
      !c.value?<SectionLoader rows={5} label="Loading notifications"/>:
      <Inbox key={c.term} center={c} value={c.value}/>}
  </>:<StageEmptyState art="offline" title="Notifications aren't available" description="Couldn't connect. Try again later."/>}
  <RowList label="Alert settings">
   <Row icon={<SlidersHorizontal/>} title="Alert settings" meta="Email, this device, Telegram and timing" to="/account#alerts"/>
  </RowList>
  {c?.api.rules&&workspace&&c.term===workspace.termId?<Suspense fallback={null}><SavedNotificationRules api={c.api.rules} context={workspace}/></Suspense>:null}
 </div>
}
/**
 * "Mark all as read": only while something is unread. The badge and list update at once
 * (optimistic); the server confirms, a toast offers Undo, and a failure puts everything back.
 * The button stays a moment after success so its "Done" state is seen, then leaves.
 */
function MarkAllRead({center:c}:{center:Center}){
 const[holding,setHolding]=useState(false),timer=useRef(0)
 useEffect(()=>()=>window.clearTimeout(timer.current),[])
 const markAll=c.api.markAll
 if(!markAll||!c.value||(!c.value.unread&&!holding))return null
 async function run(){
  if(!markAll||!c.value)return false
  const before=c.value
  window.clearTimeout(timer.current);setHolding(true)
  c.patch(v=>({...v,unread:0,items:v.items.map(n=>({...n,read:true}))}))
  const result=await markAll(c.term,true,null,crypto.randomUUID())
  if(!result.ok){
   c.patch(()=>before);setHolding(false)
   toast(result.error.kind==='unavailable'?"Couldn't mark them as read. Check your connection and try again.":result.error.message,{tone:'error'})
   return false
  }
  announce('All notifications marked as read')
  window.dispatchEvent(new Event('notifications-changed'))
  const ids=result.value.ids
  if(ids.length)toast(ids.length===1?'Marked 1 update as read.':`Marked ${ids.length} updates as read.`,{action:{label:'Undo',run:async()=>{
   const back=await markAll(c.term,false,ids,crypto.randomUUID())
   if(back.ok){toast('Back to unread.');announce('Notifications marked unread again')}else toast("Couldn't undo that. Try again.",{tone:'error'})
   window.dispatchEvent(new Event('notifications-changed'))
  }}})
  timer.current=window.setTimeout(()=>setHolding(false),1300)
 }
 return <Button size="sm" variant="secondary" icon={<CheckCheck/>} pendingLabel="Marking…" successLabel="All read" onClick={run}>Mark all as read</Button>
}
function Inbox({center:c,value:v}:{center:Center;value:NotificationPage}){const m=useFinDecision(c.api,'notifications:'+c.term,{mode:v.preference.mode,reason:''}),[failures,setFailures]=useState<Failure[]|null>(null),[failureError,setFailureError]=useState(false),[retrying,setRetrying]=useState(''),[checks,setChecks]=useState(0);
 async function run(command?:NotificationCommand){const result=await m.run(command);if(result||!m.pending)c.refresh()}
 // The list stays up while it is re-checked; the pressed button carries the spinner.
 async function checkFailures(){setChecks(n=>n+1);setFailureError(false);try{setFailures(await c.api.failures(c.term))}catch{setFailureError(true)}}
 async function retry(j:Failure){setRetrying(j.id);try{await run({kind:'retry',term:c.term,id:j.id,version:j.version,reason:m.fields.reason})}finally{setRetrying('')}void checkFailures()}
 return <>
  {m.error?<p className="notif-alert" role="alert">{m.error}</p>:null}
  {m.pending?<div className="notif-alert" role="alert"><p>We couldn't confirm that change.</p><Button size="sm" variant="secondary" pending={m.busy} onClick={()=>run()}>Try again</Button></div>:null}
  {v.items.length?<GroupedUpdates items={v.items} locked={m.locked} read={n=>void run({kind:'read',id:n.id,read:!n.read,version:n.version,snapshot:n.snapshot})}/>
   :<StageEmptyState art="allDone" title="You're all caught up" description="We'll tell you here about your tasks, requests, reviews, handovers and announcements."/>}
  {c.page>1||v.hasMore?<div className="notif-pager"><Button size="sm" variant="secondary" disabled={m.locked||c.page===1} onClick={()=>c.setPage(c.page-1)}>Newer</Button><span className="notif-pager__n">Page {c.page}</span><Button size="sm" variant="secondary" disabled={m.locked||!v.hasMore} onClick={()=>c.setPage(c.page+1)}>Older</Button></div>:null}
  {v.canManage?<ProposalEditor/>:null}
  {v.canManage?<Disclosure title="Delivery problems" icon={<TriangleAlert/>} meta="Admins">
   <div className="delivery">
    <p className="delivery__lead">This lists in-app updates that are waiting or failed, plus email, Telegram and device alerts that had problems in the last 7 days. No message content is shown.</p>
    <div><Button variant="secondary" size="sm" pendingLabel="Checking…" onClick={()=>checkFailures()}>{checks?'Check again':'Check delivery problems'}</Button></div>
    {failureError?<p className="notif-alert" role="alert">Couldn't load delivery problems. Try again.</p>:null}
    {failures?<>
     {failures.some(j=>j.state==='failed')?<TextField placeholder="Example: The email address is fixed now" id="notification-retry-reason" label="Why are you retrying?" hint="You need this before you retry, and it's kept in the record." value={m.fields.reason} maxLength={1000} disabled={m.locked} onChange={e=>m.change({...m.fields,reason:e.target.value})}/>:null}
     {failures.length?<ul className="delivery__jobs">{failures.map(j=><li key={j.id}><span><strong>In-app update</strong> {failureState[j.state]??j.state}, {j.attempts} {j.attempts===1?'try':'tries'}{j.code?`, ${failureCode[j.code]??j.code}`:''}</span>
      {j.state==='failed'?<Button size="sm" variant="secondary" disabled={m.locked||!!retrying||!m.fields.reason.trim()} pending={retrying===j.id} pendingLabel="Retrying…" onClick={()=>retry(j)}>Retry</Button>:null}</li>)}</ul>
      :<p className="delivery__lead">No in-app updates are waiting or failed.</p>}
    </>:null}
    <DeliveryHealth api={c.api} term={c.term} check={checks}/>
   </div>
  </Disclosure>:null}
 </>
}

const relTime=new Intl.RelativeTimeFormat('en',{numeric:'auto'})
// One format per list: relative for the last 7 days ("5 hours ago", "yesterday", "3 days ago"), then the date.
function when(at:string){const minutes=Math.round((Date.parse(at)-Date.now())/60000);if(Math.abs(minutes)<1)return 'Just now';if(Math.abs(minutes)<60)return relTime.format(minutes,'minute');const hours=Math.round(minutes/60);if(Math.abs(hours)<24)return relTime.format(hours,'hour');const days=Math.round(hours/24);if(Math.abs(days)<7)return relTime.format(days,'day');return formatDay(at)}
/** Icons for updates with a kind (requests, the developer portal, announcements, reviews, handovers, shared tasks). */
const kindIcon=(kind:string)=>kind==='developer.error'?TriangleAlert:kind.startsWith('developer.')?Code2:kind==='feature.reply'?MessageSquareText:kind.startsWith('feature.')?Bug
 :kind==='task.stuck'?Flag:kind==='task.more_time'||kind.startsWith('task.time_')?CalendarClock:kind==='announcement'?Megaphone:kind.startsWith('review.')?CircleCheckBig:kind.startsWith('handoff.')?Handshake:kind==='request'?Inbox_:ListChecks
const isTaskNote=(n:NotificationRow)=>n.reference?n.reference.startsWith('TASK-'):n.href.includes('/tasks/')
function GroupedUpdates({items,locked,read}:{items:NotificationRow[];locked:boolean;read:(n:NotificationRow)=>void}){
 const enter=useListEnter(items.length>0)
 const groups:[string,NotificationRow[]][]=[['New',items.filter(n=>!n.read)],['Earlier',items.filter(n=>n.read)]]
 return <>{groups.filter(([,rows])=>rows.length).map(([title,rows])=><section key={title} className="notif-group" aria-labelledby={'notif-'+title}>
  <h2 id={'notif-'+title}>{title}<span className="notif-group__n">{rows.length}</span></h2>
  <ul className={('notif-list '+enter).trim()}>{rows.map(n=>{const Icon=n.kind?kindIcon(n.kind):n.label.includes('review')||n.label.includes('Deliverable')?FileCheck2:n.label.includes('reminder')?Clock:n.label.includes('mentioned')?AtSign:n.label.includes('Handoff')||n.label.includes('agreement')?Handshake:n.label.includes('request')?Inbox_:ListChecks
   const reason=[n.kind&&n.subject?n.label:'',n.owner?(isTaskNote(n)?`From ${n.owner}`:`Owner ${n.owner}`):'',n.dueOn?formatDue(n.dueOn):'',(n.count??1)>1?`${n.count} updates`:'',n.digestDay?`Digest ${formatDay(n.digestDay)}`:''].filter(Boolean).join(' · ')||n.label
   return <li key={n.id} className="notif-row" data-unread={!n.read||undefined}>
    <Link className="notif-row__main press press--row" to={n.href} onClick={()=>{/* Item pages mark their own updates read when they open (Notifications.tsx). */if(!n.read&&!locked&&n.href.includes('?'))read(n)}} aria-label={`${n.read?'':'Unread. '}${n.subject??n.label}${n.reference?' '+n.reference:''}. ${n.action??'Open'}`}>
     <span className="notif-row__ic" aria-hidden="true"><Icon/></span>
     <span className="notif-row__txt"><span className="notif-row__title">{n.subject??n.label}</span>
      <span className="notif-row__meta">{reason}{n.actionable&&!n.read?<span className="notif-row__act"> · Needs you</span>:null}{n.reference?<span className="notif-row__ref"> · {n.reference}</span>:null}</span></span>
     <time className="notif-row__time" dateTime={n.at} title={formatDateTime(n.at)}>{when(n.at)}</time>
     {!n.read?<span className="notif-row__dot" aria-hidden="true"/>:null}
    </Link>
    <button type="button" className="notif-row__mark" disabled={locked} onClick={()=>read(n)} aria-label={n.read?`Mark ${n.subject??n.label} unread`:`Mark ${n.subject??n.label} read`} title={n.read?'Mark unread':'Mark read'}>
     {n.read?<Mail aria-hidden="true"/>:<MailOpen aria-hidden="true"/>}
    </button>
   </li>})}</ul>
 </section>)}</>
}
