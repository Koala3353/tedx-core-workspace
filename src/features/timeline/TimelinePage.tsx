import {useEffect,useState,useSyncExternalStore,type ReactNode} from 'react'
import{followRead}from '../../lib/readCache'
import {Link,useRouteLoaderData,useSearchParams} from 'react-router'
import {CalendarRange,ChevronDown,Handshake,Info,ListChecks,Package,SlidersHorizontal} from 'lucide-react'
import {PersonPicker} from '../../components/list'
import {refreshKey,settled} from '../shared/settled'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {PageHeading} from '../../components/Page'
import {EmptyState,ErrorState,LoadingState} from '../../components/FeedbackState'
import {Button,Checkbox,RadioGroup,Row,RowList,SegmentedTabs,Sheet,SheetActions,StatusPill,SwitchRow} from '../../components/stage'
import {useShellServices} from '../../app/shellServices'
import {isGuest,type WorkspaceContext} from '../auth/gateway'
import type {MyUnit} from '../shared/serverList'
import {addDays,eventDay,manilaDay,schedule,windowFor} from './dates'
import {listWindow,parseTimelineQuery,timelineSearch,type TimelineQuery,type TimelineRange} from './filters'
import type {TimelineApi,TimelineItem,TimelineResult} from './api'
import {formatDay,formatRange} from '../shared/dates'
import {Pager} from '../shared/Pager'
import {Calendar} from './Calendar'
import {Gantt} from './Gantt'
import {PlanGantt,PlanList} from './PlanGantt'
import type {PlanRow} from './planOps'
import type {PlanRead} from './api'
import {longDay,monthLabel,shortDay,viewWindow} from './views'
import {EmptyCalendar,NoAccess} from '../../components/illustrations'
import './timeline.css'

const maxPages=10

/** True at 600px and wider: the chart views only make sense with room to draw them. */
const wideQuery='(min-width: 37.5rem)'
function subscribeWide(change:()=>void){const m=window.matchMedia(wideQuery);m.addEventListener('change',change);return()=>m.removeEventListener('change',change)}
const useWide=()=>useSyncExternalStore(subscribeWide,()=>window.matchMedia(wideQuery).matches,()=>true)

function when(item:TimelineItem){const s=schedule(item.plannedStartOn,item.dueOn,item.dueAt);return s.kind==='range'?(s.start===s.end?'Due '+shortDay(s.end):shortDay(s.start)+' to '+shortDay(s.end)):s.kind==='deadline'?'Due '+shortDay(s.end):s.start?'Starts '+shortDay(s.start)+', no due date':'No dates set'}
const typeIcon=(item:TimelineItem)=>item.type==='deliverable'?<Package/>:item.type==='contribution'?<Handshake/>:<ListChecks/>
const typeName=(item:TimelineItem)=>item.type==='deliverable'?'Deliverable':item.type==='contribution'?'Work for another committee':'Task'
const pill=(item:TimelineItem)=>item.overdue?<StatusPill state="overdue" label="Overdue"/>:item.blocked?<StatusPill state="blocked"/>:<StatusPill state={item.status}/>

function rangeLabel(q:TimelineQuery,start:string,end:string,today:string){
 if(q.view==='calendar')return monthLabel(q.anchor)
 if(q.view==='gantt')return '13 weeks from '+shortDay(start)
 const fromToday=q.anchor===today
 switch(q.range){
 case 'next30':return fromToday?'Next 30 days':'30 days from '+shortDay(start)
 case 'week':return start<=today&&today<=end?'This week':'Week of '+shortDay(start)
 case 'event':return fromToday?'To event day':shortDay(start)+' to event day'
 case 'month':return monthLabel(start)
 default:return shortDay(start)+' to '+shortDay(end)
 }
}

/** Dated rows grouped by the week they are due in; undated rows last. */
function WorkList({items,allItems,edges,today}:{items:TimelineItem[];allItems:TimelineItem[];edges:TimelineResult['dependencies'];today:string}){
 const weeks=new Map<string,TimelineItem[]>(),undated:TimelineItem[]=[]
 for(const i of [...items].sort((a,b)=>(a.endOn??'9999').localeCompare(b.endOn??'9999')||a.title.localeCompare(b.title))){
  if(!i.endOn){undated.push(i);continue}
  const w=windowFor(i.endOn,'week').start;weeks.set(w,[...(weeks.get(w)??[]),i])
 }
 const thisWeek=windowFor(today,'week').start
 const row=(i:TimelineItem)=>{
  const needs=edges.filter(e=>e.successorId===i.id).map(e=>allItems.find(x=>x.id===e.predecessorId)).filter((x):x is TimelineItem=>!!x)
  const meta=[i.primaryUnit?.name??'No committee',when(i),needs.length?'After '+needs.map(n=>n.title).join(', '):''].filter(Boolean).join(' · ')
  return <Row key={i.id} to={i.href} icon={typeIcon(i)} title={i.title} meta={meta} value={pill(i)} chevron={false} label={`${i.title}. ${typeName(i)}, ${meta}${i.overdue?', overdue':i.blocked?', stuck':''}`}/>
 }
 return <div className="tl-groups">
  {[...weeks].map(([w,list])=><RowList key={w} title={w===thisWeek?'This week':w<thisWeek?'Week of '+shortDay(w)+' (earlier)':'Week of '+shortDay(w)} count={list.length}>{list.map(row)}</RowList>)}
  {undated.length?<RowList title="No dates yet" count={undated.length}>{undated.map(row)}</RowList>:null}
 </div>
}

function Chip({children,onClick,label,active}:{children:ReactNode;onClick:()=>void;label?:string;active?:boolean}){
 return <button type="button" className={'tl-chip press'+(active?' tl-chip--on':'')} aria-haspopup="dialog" aria-label={label} onClick={onClick}>{children}<ChevronDown className="tl-chip__chev" aria-hidden="true"/></button>
}

/** The term the planning chart spans when the server has not said: August 1 before event day to May 31 after it. */
function fallbackTerm(){const y=Number(eventDay.slice(0,4))-(Number(eventDay.slice(5,7))<8?1:0);return{start:y+'-08-01',end:(y+1)+'-05-31'}}
/** Locked by the Schedule page: it owns the view switcher and the ?view= value (agenda or gantt). */
export type LockedView={timeline:'list'|'gantt';param:'agenda'|'gantt'}

function TimelineBody({api,termId,head,memberId,canPlan,lockedView}:{api:TimelineApi;termId:string;head:boolean;memberId:string;canPlan:boolean;lockedView?:LockedView}){
 const[params,setParams]=useSearchParams(),today=manilaDay(new Date().toISOString()),parsed=parseTimelineQuery(params.toString(),today),q=lockedView?{...parsed,view:lockedView.timeline}:parsed,query=timelineSearch(q)
 const plan=q.view==='gantt'
 const wide=useWide()
 const{gateway}=useShellServices(),myUnitsApi=gateway?.tasks?.myUnits
 // Heads open the timeline on their own committee; "All committees" is remembered in the URL (units=all).
 // The planning chart opens on the viewer's own committee ("Committee chart"), like the planning sheet.
 const needsDefault=(head||plan)&&!q.units.length&&!q.allUnits&&!params.has('unit')
 const[mine,setMine]=useState<MyUnit[]|null>(null)
 useEffect(()=>{if(!myUnitsApi||(!head&&!plan)){setMine([]);return}return followRead('units.mine',[termId],()=>myUnitsApi(termId),setMine,()=>setMine([]))},[myUnitsApi,termId,head,plan])
 const headOf=mine?.filter(u=>u.head).map(u=>u.id)??[]
 const ownUnits=plan?(headOf.length?headOf.slice(0,1):(mine??[]).slice(0,1).map(u=>u.id)):headOf
 useEffect(()=>{if(needsDefault&&ownUnits.length)setParams(withView(timelineSearch({...q,units:[...ownUnits].sort()})).slice(1),{replace:true})})
 const waitingForDefault=needsDefault&&(mine===null||ownUnits.length>0)
 // The chart spans the whole term: its real dates from the server, or August to May around event day.
 const[term,setTerm]=useState<{start:string;end:string}|null>(null),[planOn,setPlanOn]=useState(true)
 useEffect(()=>{if(!plan||term)return;let live=true;const fallback=()=>{if(live)setTerm(fallbackTerm())};const planRead=api.planRead??api.plan?.read?.bind(api.plan);if(!planRead){fallback();return}
  void planRead(termId,[]).then((r:PlanRead|null)=>{if(!live)return;if(!r){setPlanOn(false);fallback();return}setTerm(r.term&&r.term.startsOn<r.term.closesOn?{start:r.term.startsOn,end:r.term.closesOn}:fallbackTerm())},fallback);return()=>{live=false}},[api,termId,plan,term])
 const window=plan?term??fallbackTerm():q.view==='list'?listWindow(q):viewWindow(q.anchor,q.view)
 const[epoch,setEpoch]=useState(0),[state,setState]=useState<{key:string;result:TimelineResult|null;error:boolean}|null>(null),key=refreshKey(query,epoch)
 const[sheet,setSheet]=useState<'range'|'filters'|'info'|null>(null)
 const[custom,setCustom]=useState({from:q.anchor,to:q.to||addDays(q.anchor,29)}),[picking,setPicking]=useState(false)
 const refresh=()=>setEpoch(n=>n+1)
 useEffect(()=>{if(waitingForDefault||(plan&&!term))return;const f={units:q.units,...(!q.overdue?{from:window.start}:{}),to:q.overdue?today:window.end,includeUnscheduled:plan||q.includeUnscheduled,blocked:q.blocked,overdue:q.overdue,...(q.owner?{owner:q.owner}:{}),...(q.phase?{phase:q.phase}:{}),...(q.type?{type:q.type}:{})};const all=q.view!=='list'
 // Calendar and gantt draw everything in range at once, so they read every page (up to maxPages) instead of paging.
 const load=async()=>{const first=await api.read(termId,f,all?1:q.page);if(!first||!all)return first;const items=[...first.items],dependencies=[...first.dependencies];for(let page=2;page<=maxPages&&items.length<first.total;page++){const next=await api.read(termId,f,page);if(!next||next.items.length===0)break;for(const i of next.items)if(!items.some(x=>x.id===i.id))items.push(i);for(const d of next.dependencies)if(!dependencies.some(x=>x.id===d.id))dependencies.push(d)}return{...first,items,dependencies}}
 return followRead('timeline.read',[termId,query,window.start,window.end],load,result=>setState({key,result,error:false}),()=>setState({key,result:null,error:true}),epoch)
 // The canonical URL is the dependency for every validated filter and calendar field.
 },[api,termId,key,waitingForDefault,plan&&!term])
 // Teammates' changes show up on return to the tab and about once a minute while visible (slower
 // when idle, jittered so 70 open charts don't reload together). Each reload reads every page.
 useAutoRefresh(refresh,{intervalMs:60_000})
 const current=waitingForDefault?null:settled(state,key),result=hideCancelled(current?.result),options=result?.options
 // Planning fields (Notes, Progress) and who may plan each row, for the rows on screen.
 const[planFields,setPlanFields]=useState<{key:string;read:PlanRead|null}|null>(null)
 const ids=plan&&result?result.items.map(i=>i.id).join(','):''
 useEffect(()=>{const planRead=api.planRead??api.plan?.read?.bind(api.plan);if(!ids||!planRead){return}let live=true;void planRead(termId,ids.split(',')).then(read=>{if(live){setPlanFields({key:ids,read});if(!read)setPlanOn(false)}},()=>{if(live)setPlanFields({key:ids,read:null})});return()=>{live=false}},[api,termId,ids,epoch])
 const planRows:PlanRow[]=plan&&result?result.items.map(i=>{const f=planFields?.read?.items.find(x=>x.id===i.id);return{...i,version:f&&f.version>i.version?f.version:i.version,notes:f?.notes??null,progress:f?.progress??null,canPlan:canPlan&&(f?f.canPlan:!planFields?.read)}}):[]
 const deps={termId,timeline:api,tasks:gateway?.tasks,deliverables:gateway?.deliverableCommands}
 // Inside Schedule the page keeps Schedule's own ?view= (agenda or gantt) whenever it writes the address.
 function withView(search:string){if(!lockedView)return search;const p=new URLSearchParams(search);p.set('view',lockedView.param);return '?'+p.toString()}
 function change(patch:Partial<TimelineQuery>,paging=false){setParams(withView(timelineSearch({...q,...patch,...(paging?{}:{page:1})})).slice(1))}
 function pickRange(range:TimelineRange){if(range==='custom'){setPicking(true);requestAnimationFrame(()=>document.getElementById('tl-from')?.focus());return}setPicking(false);change({range,anchor:today,to:''});setSheet(null)}
 // Earlier / Later move by the length of the current window.
 function shift(direction:number){try{if(q.view!=='list'){const d=new Date(q.anchor.slice(0,7)+'-01T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+direction);change({anchor:d.toISOString().slice(0,10)});return}
  const length=Math.round((Date.parse(window.end)-Date.parse(window.start))/86400000)+1
  const anchor=addDays(window.start,direction*length)
  change(q.range==='event'||q.range==='custom'?{anchor,range:'custom',to:addDays(anchor,length-1)}:{anchor})}catch{/* The supported calendar boundary stops navigation. */}}
 const only=q.units.length===1?{id:q.units[0],name:options?.units.find(u=>u.id===q.units[0])?.name??mine?.find(u=>u.id===q.units[0])?.name??'Selected committee'}:null
 const committeeText=only?only.name:q.units.length>1?q.units.length+' committees':'All committees'
 const extraFilters=[q.owner,q.phase,q.type,q.blocked,q.overdue,!q.includeUnscheduled].filter(Boolean).length
 const dated=result?.items.filter(i=>i.endOn!==null)??[],unscheduled=result?.items.filter(i=>i.endOn===null)??[]
 const views=[{value:'list' as const,label:'List'},{value:'calendar' as const,label:'Calendar'},...(wide||q.view==='gantt'?[{value:'gantt' as const,label:'Gantt'}]:[])]
 const label=rangeLabel(q,window.start,window.end,today)
 const toggleUnit=(id:string,on:boolean)=>{const units=on?[...q.units,id]:q.units.filter(u=>u!==id);change({units,allUnits:units.length===0})}
 const emptyTitle=q.view==='list'&&q.range==='next30'&&q.anchor===today?'Nothing due in the next 30 days':'Nothing due '+(q.view==='list'?label.charAt(0).toLowerCase()+label.slice(1):'in '+label)

 const scope:'committee'|'all'=q.units.length===1?'committee':'all'
 const unitChoices=options?.units??[]
 const pickCommittee=(id:string)=>change({units:id?[id]:[],allUnits:!id})
 return <div className={'tl'+(lockedView?' tl--embedded':'')}>
 {lockedView?null:<PageHeading title="Timeline" description={'Event day '+longDay(eventDay)}/>}
 <div className="tl-bar" role="group" aria-label="Timeline controls">
  {lockedView?null:<SegmentedTabs size="sm" label="Timeline view" value={q.view} onChange={view=>change({view})} options={views}/>}
  {plan?<>
   <SegmentedTabs as="radio" size="sm" label="Which chart" value={scope} onChange={v=>v==='all'?change({units:[],allUnits:true}):pickCommittee(ownUnits[0]??unitChoices[0]?.id??'')} options={[{value:'committee',label:'Committee chart'},{value:'all',label:'All committees'}]}/>
   {scope==='committee'?<label className="tl-select"><span className="visually-hidden">Committee</span><select value={q.units[0]} onChange={e=>pickCommittee(e.target.value)}>{unitChoices.some(u=>u.id===q.units[0])?null:<option value={q.units[0]}>{only?.name??'Your committee'}</option>}{unitChoices.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>:null}
  </>:<Chip label={'Dates: '+label+'. Change dates'} onClick={()=>setSheet('range')}><CalendarRange className="tl-chip__ic" aria-hidden="true"/><span className="tl-chip__t">{label}</span></Chip>}
  {plan?<Chip label={'Filters'+(extraFilters?`, ${extraFilters} on`:'')+'. Change filters'} active={!!extraFilters} onClick={()=>setSheet('filters')}><SlidersHorizontal className="tl-chip__ic" aria-hidden="true"/><span className="tl-chip__t">Filters</span>{extraFilters?<span className="tl-chip__n">+{extraFilters}</span>:null}</Chip>:<Chip label={'Committee: '+committeeText+(extraFilters?`, ${extraFilters} more ${extraFilters===1?'filter':'filters'}`:'')+'. Change filters'} active={!!q.units.length||!!extraFilters} onClick={()=>setSheet('filters')}><SlidersHorizontal className="tl-chip__ic" aria-hidden="true"/><span className="tl-chip__t">{committeeText}</span>{extraFilters?<span className="tl-chip__n">+{extraFilters}</span>:null}</Chip>}
  <button type="button" className="tl-info icon-button press" aria-label="How the timeline works" onClick={()=>setSheet('info')}><Info aria-hidden="true"/></button>
 </div>

 {!current?<LoadingState title="Loading the timeline" rows={5}/>:current.error?<ErrorState title="Couldn't load the timeline" description="Check your connection and try again." action={<Button variant="secondary" onClick={refresh}>Try again</Button>}/>:!result?<EmptyState illustration={<NoAccess />} title="You can't see the timeline" description="The timeline is only for organizers on this term's roster."/>:<>
 {plan?null:<p role="status" className="tl-count">{result.total} {result.total===1?'item':'items'}{q.view!=='list'&&result.items.length<result.total?`. Showing the first ${result.items.length}; narrow the filters to see the rest.`:''}{q.view!=='list'&&unscheduled.length?` · ${unscheduled.length} without a due date ${unscheduled.length===1?'is':'are'} only in List`:''}</p>}
 {plan?(wide?<PlanGantt rows={planRows} term={window} today={today} canEdit={canPlan} deps={deps} units={unitChoices} scope={scope} committee={only} planReady={planOn&&!!api.plan} onRefresh={refresh}/>:<PlanList rows={planRows} units={unitChoices} canEdit={canPlan} deps={deps} onRefresh={refresh}/>)
 :result.items.length===0||(q.view!=='list'&&!dated.length)?<EmptyState illustration={<EmptyCalendar />} title={emptyTitle} description="Add due dates to deliverables to see them here." action={<span className="tl-empty-acts"><Link className="button button--secondary" to="/deliverables">Open deliverables</Link>{q.units.length||extraFilters?<button type="button" className="button button--quiet" onClick={()=>change({units:[],allUnits:true,owner:'',phase:'',type:'',blocked:false,overdue:false,includeUnscheduled:true})}>Show all committees</button>:null}</span>}/>:<>
 {q.view==='calendar'?<Calendar items={dated} start={window.start} end={window.end} month={q.anchor.slice(0,7)} today={today}/>
  :q.view==='gantt'?<Gantt items={dated} start={window.start} today={today} only={only} several={q.units.length>1} units={options?.units??[]} onCommittee={id=>change({units:id?[id]:[],allUnits:!id})}/>
  :<WorkList items={result.items} allItems={result.items} edges={result.dependencies} today={today}/>}
 </>}
 {q.view==='list'?<Pager label="Timeline pages" page={q.page} total={Math.min(result.total,result.pageSize*10000)} pageSize={result.pageSize} onMove={page=>change({page},true)}/>:null}
 </>}

 <Sheet open={sheet==='range'} onClose={()=>{setSheet(null);setPicking(false)}} title={q.view==='list'?'Which dates?':'Which month?'} description={q.view==='list'?'Due dates in this window show in the list.':'The chart starts at the beginning of this month.'}
  footer={<SheetActions row><Button variant="secondary" onClick={()=>shift(-1)}>{q.view==='list'?'Earlier':'Previous month'}</Button><Button variant="secondary" onClick={()=>shift(1)}>{q.view==='list'?'Later':'Next month'}</Button></SheetActions>}>
  {q.view==='list'?<>
   <RadioGroup label="Show" value={picking||q.range==='custom'?'custom':q.anchor===today&&q.range!=='month'?q.range??'next30':null} onChange={pickRange} options={[{value:'week',label:'This week'},{value:'next30',label:'Next 30 days'},{value:'event',label:'To event day',hint:formatDay(eventDay)},{value:'custom',label:'Pick dates'}]}/>
   {picking||q.range==='custom'?<form className="tl-custom" onSubmit={e=>{e.preventDefault();if(custom.from&&custom.to&&custom.to>=custom.from){change({range:'custom',anchor:custom.from,to:custom.to});setSheet(null);setPicking(false)}}}>
    <label className="tl-field"><span>From</span><input id="tl-from" type="date" min="0001-01-01" max="9999-12-31" value={custom.from} onChange={e=>setCustom(c=>({...c,from:e.target.value}))}/></label>
    <label className="tl-field"><span>To</span><input type="date" min={custom.from||'0001-01-01'} max="9999-12-31" value={custom.to} onChange={e=>setCustom(c=>({...c,to:e.target.value}))}/></label>
    <button type="submit" className="button button--secondary" disabled={!custom.from||!custom.to||custom.to<custom.from}>Show these dates</button>
   </form>:null}
  </>:<>
   <label className="tl-field"><span>Month</span><input type="month" value={q.anchor.slice(0,7)} onChange={e=>{if(/^\d{4}-\d{2}$/.test(e.target.value))change({anchor:e.target.value+'-01'})}}/></label>
   <button type="button" className="button button--quiet tl-today" onClick={()=>{change({anchor:today});setSheet(null)}}>This month</button>
  </>}
  {q.view==='list'&&q.anchor!==today?<button type="button" className="button button--quiet tl-today" onClick={()=>{change({anchor:today,range:'next30',to:''});setSheet(null)}}>Back to today</button>:null}
 </Sheet>

 <Sheet open={sheet==='filters'} onClose={()=>setSheet(null)} title="Filters" description="Changes show right away."
  footer={<SheetActions><Button block variant="secondary" onClick={()=>setSheet(null)}>Done</Button><Button block variant="quiet" onClick={()=>change({units:[],allUnits:true,owner:'',phase:'',type:'',blocked:false,overdue:false,includeUnscheduled:true})}>Clear filters</Button></SheetActions>}>
  <fieldset className="tl-fieldset"><legend>Committees</legend>
   <Checkbox label="All committees" checked={!q.units.length} onChange={()=>change({units:[],allUnits:true})}/>
   {q.units.filter(id=>!options?.units.some(u=>u.id===id)).map(id=><Checkbox key={id} label={mine?.find(u=>u.id===id)?.name??'Selected committee'} checked onChange={e=>toggleUnit(id,e.target.checked)}/>)}
   {options?.units.map(u=><Checkbox key={u.id} label={u.name} hint={headOf.includes(u.id)?'Your committee':undefined} checked={q.units.includes(u.id)} onChange={e=>toggleUnit(u.id,e.target.checked)}/>)}
  </fieldset>
  <div className="tl-field"><span>Owner</span><PersonPicker aria-label="Owner" value={q.owner} onChange={value=>change({owner:value})} options={[{value:'',label:'All owners'},...(q.owner&&!options?.owners.some(o=>o.id===q.owner)?[{value:q.owner,label:'Selected owner'}]:[]),...(options?.owners??[]).map(o=>({value:o.id,label:o.name}))]}/></div>
  <label className="tl-field"><span>Phase</span><select value={q.phase} onChange={e=>change({phase:e.target.value})}><option value="">All phases</option>{q.phase&&!options?.phases.includes(q.phase)?<option value={q.phase}>Selected phase</option>:null}{options?.phases.map(p=><option key={p} value={p}>{p}</option>)}</select></label>
  <label className="tl-field"><span>Work type</span><select value={q.type} onChange={e=>change({type:e.target.value as TimelineQuery['type']})}><option value="">All work</option><option value="deliverable">Deliverables</option><option value="contribution">Work for other committees</option><option value="task">Tasks</option></select></label>
  <div className="tl-switches">
   <SwitchRow title="Only mine" checked={q.owner===memberId} onChange={on=>change({owner:on?memberId:''})}/>
  <SwitchRow title="Stuck only" checked={q.blocked} onChange={blocked=>change({blocked})}/>
   <SwitchRow title="Overdue only, any date" checked={q.overdue} onChange={overdue=>change({overdue})}/>
   <SwitchRow title="Include work with no dates" checked={q.includeUnscheduled} onChange={includeUnscheduled=>change({includeUnscheduled})}/>
  </div>
 </Sheet>

 <Sheet open={sheet==='info'} onClose={()=>setSheet(null)} title="How the timeline works" footer={<SheetActions><Button block variant="secondary" onClick={()=>setSheet(null)}>Got it</Button></SheetActions>}>
  <div className="tl-info-body">
   <p>The timeline lists tasks and deliverables by the week they are due, starting today. Event day is {formatDay(eventDay)}.</p>
   <p>Some links between tasks may be missing, because you only see work you have access to.</p>
   <p>Calendar and Gantt draw work from its planned start to its due date. Work that overlaps isn't a sign anyone is overloaded or that anything is approved.</p>
   <p>Deadlines end at 11:59 PM Manila time. Today is {formatRange(today,today)}.</p>
   <p className="tl-info-links"><Link to="/working-together">Requests between committees</Link><Link to="/deliverables">Deliverables</Link></p>
  </div>
 </Sheet>
 </div>
}
export function TimelinePage({api,lockedView}:{api:TimelineApi;lockedView?:LockedView}){const context=useRouteLoaderData('workspace') as WorkspaceContext;if(isGuest(context))return <EmptyState illustration={<NoAccess />} title="Only organizers can see the timeline" description="Use the links that were shared with you."/>
 // Heads, PMs and admins get "Edit plan"; the server still decides row by row (read_work_plan canPlan).
 const canPlan=['committee.manage','admin.configure','roles.manage'].some(c=>context.capabilities.includes(c))
 return <TimelineBody key={context.termId+context.memberId} api={api} termId={context.termId} memberId={context.memberId} head={context.capabilities.includes('committee.manage')} canPlan={canPlan} lockedView={lockedView}/>}

/** Deleting a task or deliverable cancels it; it then leaves the timeline, Gantt and calendar too. */
function hideCancelled<R extends {items:{id:string;status:string}[];dependencies:{predecessorId:string;successorId:string}[];total:number}>(r:R|null|undefined):R|null|undefined{
 if(!r)return r
 const items=r.items.filter(i=>i.status!=='cancelled')
 if(items.length===r.items.length)return r
 const ids=new Set(items.map(i=>i.id))
 return{...r,items,dependencies:r.dependencies.filter(e=>ids.has(e.predecessorId)&&ids.has(e.successorId)),total:Math.max(items.length,r.total-(r.items.length-items.length))}
}
