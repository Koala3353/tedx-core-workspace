import {useEffect,useState} from 'react'
import{followRead}from '../../lib/readCache'
import {refreshKey,settled} from '../shared/settled'
import {Link,useRouteLoaderData} from 'react-router'
// Inside a view page (src/app/views) this page's own ?view= is read and written as ?tab=.
import { useScopedSearchParams as useSearchParams } from '../../app/views/ViewPage'
import {ArrowRightLeft,CalendarRange,Handshake,PackageCheck} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {Button,RowList,Row,SegmentedTabs,StatusPill} from '../../components/stage'
import {InlineError,SectionLoader,StageEmptyState} from '../../components/stage/states'
import type {WorkspaceContext} from '../auth/gateway'
import {formatDay} from '../shared/dates'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {agreementStateLabel,type AgreementView,type SynergiesApi,type SynergyList} from './api'
import './synergies.css'

const agreementTone=(state:string)=>state==='accepted'?'ok' as const:state==='countered'?'warn' as const:state==='proposed'?'info' as const:'neutral' as const
const waitingOn=(a:AgreementView)=>a.interface?.pendingWith?`Waiting on the ${a.interface.pendingWith==='requester'?a.interface.requesterUnitName:a.interface.receiverUnitName} head`:null

/** Requests between committees (stored as agreements) and the work you agreed to do for others. */
export function CommitteeWork({api,termId,view,parentId,headingLevel=2}:{api:SynergiesApi;termId:string;view:string;parentId?:string;headingLevel?:2|3}){
 const [params,setParams]=useSearchParams(),[reload,setReload]=useState(0)
 const n=Number(params.get('page')??1),page=Number.isInteger(n)&&n>=1&&n<=10000?n:1,key=refreshKey(termId+view+parentId+':'+page,reload)
 const [state,setState]=useState<{key:string;result:SynergyList|null;error:boolean}|null>(null)
 useEffect(()=>followRead('synergies.list',[termId,view,parentId??null,page],()=>api.list(termId,view,parentId,page),result=>setState({key,result,error:false}),()=>setState({key,result:null,error:true}),reload),[api,termId,view,parentId,page,key,reload])
 const current=settled(state,key)
 useAutoRefresh(()=>setReload(n=>n+1))
 if(!current)return <SectionLoader rows={2} label="Loading requests"/>
 if(current.error)return <InlineError title="Couldn't load requests" description="Check your connection and try again." onRetry={()=>setReload(n=>n+1)}/>
 if(!current.result)return <StageEmptyState level={headingLevel===2?2:3} compact art="noAccess" title="You can't see these requests" description="Ask your committee head or a project manager if that seems wrong."/>
 const {agreements,contributions}=current.result
 const empty=!agreements.length&&!contributions.length
 return <>
  {empty?(view==='parent'?<p className="muted synergy-empty">No requests to other committees for this deliverable yet.</p>
   :<StageEmptyState level={headingLevel===2?2:3} compact art="noRequests" title={view==='contributions'?'Nothing agreed yet':view==='incoming'?'No one has asked you yet':'No requests yet'}
    description={view==='contributions'?'Your committee hasn\'t agreed to do any work for others yet.':view==='incoming'?'No other committee is waiting for help from yours. When one asks, your head answers it here.':'To ask another committee for help, open the deliverable it\'s for and choose "Request from another committee".'}
    action={view==='outgoing'?<Link className="button button--secondary" to="/deliverables">Choose a deliverable</Link>:undefined}/>):null}
  {agreements.length?<RowList title={view==='parent'?'Requests for this deliverable':'Requests'} count={agreements.length} headingLevel={headingLevel}>{agreements.map(a=>{
   const agreed=a.activeRevision?a.revisions.find(r=>r.revision===a.activeRevision):null
   const meta=[`${a.interface?.requesterUnitName??'A committee'} to ${a.interface?.receiverUnitName??'another committee'}`,agreed?'Agreed for '+formatDay(agreed.dueOn):'Due '+formatDay(a.terms.dueOn),waitingOn(a)].filter(Boolean).join(' · ')
   return <Row key={a.id} to={'/working-together/'+a.id} icon={<ArrowRightLeft size={18} strokeWidth={1.75}/>} title={a.terms.output} meta={meta} value={<StatusPill state={a.state} label={a.state==='proposed'?'Waiting':a.state==='countered'?'Changes':agreementStateLabel(a.state)} tone={agreementTone(a.state)}/>}/>})}</RowList>:null}
  {contributions.length?<RowList title="Work I agreed to do" count={contributions.length} headingLevel={headingLevel}>{contributions.map(c=><Row key={c.id} to={'/tasks/'+c.id} icon={<Handshake size={18} strokeWidth={1.75}/>} title={c.output}
   meta={['Due '+formatDay(c.dueOn),c.ownerName,c.task.dependencyBlocked?'Needs another task first':null].filter(Boolean).join(' · ')} value={<StatusPill state={c.task.state}/>}/>)}</RowList>:null}
  {page>1||current.result.hasMore?<nav className="synergy-pager" aria-label="Request pages"><Button variant="secondary" size="sm" disabled={page===1} onClick={()=>setParams(p=>{p.set('page',String(page-1));return p})}>Previous</Button><span className="muted">Page {page}</span><Button variant="secondary" size="sm" disabled={!current.result.hasMore} onClick={()=>setParams(p=>{p.set('page',String(page+1));return p})}>Next</Button></nav>:null}
 </>
}
type View='outgoing'|'incoming'|'contributions'
export function WorkingTogetherPage({api}:{api:SynergiesApi}){
 const context=useRouteLoaderData('workspace') as WorkspaceContext,[params,setParams]=useSearchParams(),raw=params.get('view'),view:View=raw==='incoming'||raw==='contributions'?raw:'outgoing'
 return <div className="synergy-page"><PageHeading title="Requests between committees" description="Ask another committee to do part of a deliverable, and keep track of what your committee agreed to do for others."/>
  <SegmentedTabs label="Show" idPrefix="synergy" value={view} onChange={v=>setParams({view:v})} options={[{value:'outgoing',label:'We asked'},{value:'incoming',label:'Asked of us'},{value:'contributions',label:'My part'}]}/>
  <div className="synergy-list" role="tabpanel" id={'synergy-panel-'+view} aria-labelledby={'synergy-tab-'+view}><CommitteeWork key={context.termId+('memberId'in context?context.memberId:context.guestAccessId)+view} api={api} termId={context.termId} view={view}/></div>
  <RowList title="Also here" headingLevel={2}>
   <Row to="/approve?view=handovers" icon={<PackageCheck size={18} strokeWidth={1.75}/>} title="Handover requests" meta="Finished work passed from one committee to another"/>
   <Row to="/working-together/timeline" icon={<CalendarRange size={18} strokeWidth={1.75}/>} title="Committee timeline" meta="Who needs what from whom, by date"/>
   <Row to="/requests" icon={<ArrowRightLeft size={18} strokeWidth={1.75}/>} title="Need a room, a poster or a budget?" meta="Request from another committee"/>
  </RowList>
 </div>
}
