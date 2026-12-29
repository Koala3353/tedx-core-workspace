import {ReviewGate,type ReviewApplicability} from '../../components/ReviewGate'
import {refreshKey,settled} from '../shared/settled'
import {StatusPill,RowList,Row} from '../../components/stage'
import {InlineError,SectionLoader} from '../../components/stage/states'
import {Wallet} from 'lucide-react'
import './finance.css'
import {useEffect,useState,type ReactNode} from 'react'
import {Link,useRouteLoaderData,useSearchParams} from 'react-router'
import {PageHeading} from '../../components/Page'
import {EmptyState} from '../../components/FeedbackState'
import type {WorkspaceContext} from '../auth/gateway'
import type {FinanceApi,FinanceList} from './api'
import {HowThisWorks} from '../shared/HowThisWorks'
import {Pager} from '../shared/Pager'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {EmptyResults,ListToolbar} from '../../components/list'
import {stateChips,toolbarState,useServerFilters,type ServerFilters} from '../shared/serverList'
import { EmptyFiles, EmptySearch } from '../../components/illustrations'
const planStates=[['draft','Draft'],['revision_draft','Revision draft'],['paused','Waiting for a reviewer'],['in_review','In review'],['needs_revision','Needs changes'],['approved','Approved'],['completed','Completed'],['rejected','Declined'],['cancelled','Cancelled']] as const
const filterKeys=['state'] as const
/** `lead`: shown right under the page title (the Finance reviewer's queue leads for reviewers). */
export function FinanceDesk({api,lead}:{api:FinanceApi;lead?:ReactNode}){const c=useRouteLoaderData('workspace')as WorkspaceContext,[params,setParams]=useSearchParams(),page=/^[1-9][0-9]{0,3}$/.test(params.get('page')??'')?Number(params.get('page')):1,[reload,setReload]=useState(0),filter=useServerFilters({storageKey:'finance-plans',keys:filterKeys}),filters:ServerFilters={q:filter.query,states:filter.values.state?[filter.values.state]:undefined},signature=JSON.stringify(filters),key=refreshKey(c.termId+('memberId'in c?c.memberId:c.guestAccessId)+':'+page+':'+signature,reload),[state,setState]=useState<{key:string;list:FinanceList|null;error:boolean}|null>(null);
 useEffect(()=>{let live=true;void api.list(c.termId,page,JSON.parse(signature) as ServerFilters).then(list=>{if(live)setState({key,list,error:false})}).catch(()=>{if(live)setState({key,list:null,error:true})});return()=>{live=false}},[api,c.termId,page,key,signature]);const current=settled(state,key);useAutoRefresh(()=>setReload(n=>n+1));
 const list=current?.list??null,toolbar=toolbarState(filter,[stateChips(list?.facets?.states,planStates,filter.values.state)]),move=(n:number)=>setParams(prev=>{const next=new URLSearchParams(prev);next.set('page',String(n));return next});
 return <div className="fin-page"><PageHeading title="Budget" description="Your budget plans and where each one is with Finance (FIN). Spending needs Finance approval first, even when it costs nothing."/>{lead}
 <nav className="page-actions" aria-label="Budget"><Link className="button button--secondary" to="/requests">Request from Finance (FIN)</Link></nav>
 {list&&((list.unfilteredTotal??list.total)>0||filter.active)?<ListToolbar filter={toolbar} label="Search your budget plans" placeholder="Search by title or FIN-012" noun={['plan','plans']} count={{shown:list.total,total:list.unfilteredTotal??list.total}}/>:null}
 {!current?<SectionLoader rows={3} label="Loading your budget plans"/>:current.error?<InlineError title="Couldn't load your budget plans" description="Check your connection, then try again." onRetry={()=>setReload(n=>n+1)}/>:!current.list?.items.length?current.list?.total?<EmptyState illustration={<EmptySearch />} title="Nothing on this page" description="The list changed while you were browsing." action={<button className="button button--secondary" onClick={()=>move(1)}>Go to the first page</button>}/>:filter.active?<EmptyResults query={filter.query} noun="plans" onClear={()=>filter.clear()}/>:<EmptyState illustration={<EmptyFiles />} title="No budget plans yet" description="Start one with Request from another committee, then pick Finance (FIN). Even fundraising that costs nothing needs a Finance check."/>:<><RowList title="My budget plans" count={current.list.total}>{current.list.items.map(r=><Row key={r.id} icon={<Wallet size={18} strokeWidth={1.75}/>} to={'/finance/'+c.termId+'/'+r.id} title={r.title} meta={(r.trackingId??'Private draft')+' · Version '+r.revision} value={<StatusPill state={r.state}/>}/>)}</RowList><Pager label="Budget pages" page={page} total={current.list.total} onMove={move}/></>}
 <HowThisWorks><p>You only see your own plans here. If you review for Finance, look under Finance reviews for the plans waiting for you.</p><p>A Finance reviewer has to be assigned before a decision can be recorded.</p></HowThisWorks>
 </div>
}
export function FinanceGate({api,term,id,applicability}:{api:FinanceApi;term:string;id:string;applicability?:ReviewApplicability}){const c=useRouteLoaderData('workspace')as WorkspaceContext,key=term+id+('memberId'in c?c.memberId:c.guestAccessId),[state,setState]=useState<{key:string;status:string|null}|null>(null);
 useEffect(()=>{let live=true;void api.gate(term,id).then(v=>{if(live)setState({key,status:v?.state??null})}).catch(()=>{if(live)setState({key,status:null})});return()=>{live=false}},[api,term,id,key]);return <ReviewGate title="Finance review (FIN)" status={state?.key===key?state.status:null} applicability={applicability} loading={state?.key!==key}/>}
