import {useEffect,useState} from 'react'
import{followRead}from '../../lib/readCache'
import {useRouteLoaderData} from 'react-router'
// Inside a view page (src/app/views) this page's own ?view= is read and written as ?tab=.
import { useScopedSearchParams as useSearchParams } from '../../app/views/ViewPage'
import {PageHeading} from '../../components/Page'
import {EmptyState} from '../../components/FeedbackState'
import {RowList,Row,StatusPill} from '../../components/stage'
import {InlineError,SectionLoader} from '../../components/stage/states'
import {Inbox} from 'lucide-react'
import {EmptyResults,ListToolbar} from '../../components/list'
import type {WorkspaceContext} from '../auth/gateway'
import {requestDate} from '../requests/Payload'
import '../requests/requests.css'
import {refreshKey,settled} from '../shared/settled'
import {MY_COMMITTEE,committeeChips,resolveUnits,toolbarState,useMyUnits,useServerFilters,type ServerFilters} from '../shared/serverList'
import {ViewTabs} from '../shared/ViewTabs'
import {Pager} from '../shared/Pager'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import type {InboxApi,InboxLane,InboxResult} from './inbox-api'
import { EmptyInbox, EmptySearch, NoAccess } from '../../components/illustrations'

const identity=(c:WorkspaceContext)=>c.termId+('memberId'in c?c.memberId:c.guestAccessId)
const inboxLanes=[['all','All'],['unassigned','Needs a reviewer'],['assigned','Assigned'],['aging','Reminder due'],['revision','Waiting on requester']] as const
const filterKeys=['unit'] as const

/** Requests waiting on the viewer, searchable on the server. Committee heads start on their own committee's requests. */
export function ReviewInbox({api}:{api:InboxApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,[params,setParams]=useSearchParams(),raw=params.get('view'),view:InboxLane=['unassigned','assigned','aging','revision'].includes(raw??'')?raw as InboxLane:'all',page=Math.min(10000,Math.max(1,Number(params.get('page'))||1)),[reload,setReload]=useState(0)
 const myUnits=useMyUnits(api.myUnits,c.termId)
 const filter=useServerFilters({storageKey:'inbox:'+c.termId,keys:filterKeys,ready:myUnits.ready,defaults:myUnits.units.some(u=>u.head)?{unit:MY_COMMITTEE}:{}})
 const filters:ServerFilters={q:filter.query,units:resolveUnits(filter.values.unit,myUnits.units)}
 const signature=JSON.stringify(filters)
 const key=refreshKey(identity(c)+view+':'+page+':'+signature,reload)
 const waiting=filter.pending||filter.values.unit===MY_COMMITTEE&&!myUnits.ready
 const[state,setState]=useState<{key:string;result:InboxResult|null;error:boolean}|null>(null)
 const[counts,setCounts]=useState<InboxResult['counts']|null>(null)
 useAutoRefresh(()=>setReload(n=>n+1))
 useEffect(()=>{if(waiting)return;return followRead('inbox.list',[c.termId,view,page,signature],()=>api.list(c.termId,view,page,JSON.parse(signature) as ServerFilters),result=>{setState({key,result,error:false});if(result)setCounts(result.counts)},()=>setState({key,result:null,error:true}),reload)},[api,c.termId,view,page,key,signature,waiting,reload])
 const current=settled(state,key)
 const result=current?.result??null
 const showLane=(v:InboxLane)=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('view',v);next.delete('page');return next})
 const move=(p:number)=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('view',view);next.set('page',String(p));return next})
 const toolbar=toolbarState(filter,[committeeChips(result?.facets?.units,myUnits.units,filter.values.unit)])
 return <><PageHeading title="Requests to review" description="Requests from other committees waiting for your review."/>
 <ViewTabs label="Request views" value={view} onChange={showLane} tabs={inboxLanes.map(([value,label])=>({value,label,count:counts?counts[value]:null}))}/>
 {current&&!current.error&&!current.result?null:<ListToolbar filter={toolbar} label="Search requests" placeholder="Search by title, tracking ID, service or requester" noun={['request','requests']} count={result?{shown:result.total,total:result.unfilteredTotal??result.total}:undefined}/>}
 {!current?<SectionLoader rows={4} label="Loading your requests"/>:current.error?<InlineError title="Couldn't load your requests" description="Check your connection, then try again." onRetry={()=>setReload(n=>n+1)}/>:!current.result?<EmptyState illustration={<NoAccess />} title="These requests are not available to you" description="Only core members on this term's roster have an inbox."/>:<>
 {!current.result.items.length?current.result.total?<EmptyState illustration={<EmptySearch />} title="Nothing on this page" description="The list changed while you were browsing." action={<button className="button button--secondary" onClick={()=>move(1)}>Go to the first page</button>}/>:filter.active?<EmptyResults query={filter.query} noun="requests" onClear={()=>filter.clear()}/>:<EmptyState illustration={<EmptyInbox />} title={view==='all'?'Nothing to review right now':'Nothing here'} description={view==='all'?'There are no requests for you or your committee to review.':'Try another tab.'}/>:<RowList label="Requests to review">{current.result.items.map(r=><Row key={r.id} icon={<Inbox size={18} strokeWidth={1.75}/>} to={'/reviews/'+r.termId+'/'+r.id} title={r.title} meta={<>{r.trackingId} · Next: {r.nextAction}<br/>{r.acceptedOn?'Agreed for '+requestDate(r.acceptedOn):'Needed by '+requestDate(r.requestedOn)}{r.aging?' · Reminder due':''}</>} value={<StatusPill state={r.state}/>} label={`Review ${r.trackingId}, ${r.title}`}/>)}</RowList>}
 <Pager label="Request pages" page={page} total={current.result.total} onMove={move}/></>}
 </>
}
