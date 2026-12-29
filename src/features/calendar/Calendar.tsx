import { ViewActions } from '../../app/views/ViewPage'
import {formatDateTime,formatDay,formatRange} from '../shared/dates'
import{useAutoRefresh}from'../shared/useAutoRefresh'
import {refreshKey,settled} from '../shared/settled'
import{useEffect,useId,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type ReactNode}from 'react'
import{followRead}from '../../lib/readCache'
import{Check,CalendarDays,CalendarRange,ChevronLeft,ChevronRight,LayoutGrid,ListOrdered,MapPin,Plus,Radio,SlidersHorizontal,Trophy}from 'lucide-react'
import{Link,useLocation,useRouteLoaderData,useSearchParams}from 'react-router'
import{ErrorState}from '../../components/FeedbackState'
import{TextField}from '../../components/TextField'
import{celebrate}from '../../components/celebrate'
import{Button,Sheet,SheetActions,RowList,Row,SectionLoader,StageEmptyState,confirmSheet,prefersReducedMotion,toast}from '../../components/stage'
import{formatDayLabel,formatTime}from '../../lib/format'
import{isGuest,type WorkspaceContext}from '../auth/gateway'
import{useFinDecision}from '../finance/DecisionMemory'
import{addDays,calendarDay,manilaDay,windowFor}from '../timeline/dates'
import{eventIcs,googleCopyUrl}from './ics'
import{CalendarSyncEvent,CalendarSyncSettings}from '../integrations/calendar/CalendarSync'
import{TeamCalendarLink}from '../reach/TeamCalendarLink'
import type{CalendarApi,CalendarResult,CalendarEvent,CalendarCommand}from './api'
import{HiddenField}from '../admin/visibility/HiddenField'
import{Facts,IconButton}from '../speaker-portal/event-ui'
import './calendar.css'

const today=()=>{const p=new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date());return ['year','month','day'].map(k=>p.find(x=>x.type===k)!.value).join('-')}
const datetime=(v:string|null)=>v?new Date(Date.parse(v)+8*3600000).toISOString().slice(0,16):''
const formatMonth=(month:string,year=true)=>{const[y,m]=month.split('-').map(Number);return new Intl.DateTimeFormat('en-GB',{month:'long',...(year?{year:'numeric'as const}:{}),timeZone:'UTC'}).format(new Date(Date.UTC(y,m-1,1)))}
const shortDay=(day:string)=>new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',timeZone:'UTC'}).format(new Date(day+'T00:00:00Z'))
function eventDay(e:CalendarEvent){return e.allDay?e.startOn!:manilaDay(e.startsAt!)}
/** The last calendar day the event covers (all-day ends are exclusive). */
function lastDay(e:CalendarEvent){return e.allDay?addDays(e.endOn!,-1):manilaDay(new Date(Date.parse(e.endsAt!)-1).toISOString())}
function eventDates(e:CalendarEvent){return e.allDay?(addDays(e.endOn!,-1)===e.startOn?`${formatDay(e.startOn)}, all day`:`${formatRange(e.startOn,addDays(e.endOn!,-1))}, all day`):manilaDay(e.startsAt!)===lastDay(e)?`${formatDayLabel(e.startsAt!)}, ${formatTime(e.startsAt!)} to ${formatTime(e.endsAt!)}`:`${formatDateTime(e.startsAt!)} to ${formatDateTime(e.endsAt!)}`}
const MAX_CHIPS=3
const anchor=(e:CalendarEvent)=>'calendar-'+e.key.replace(':','-')
const sourceLabel=(e:CalendarEvent)=>e.source==='booking'?'Room booking, confirmed by Logistics':e.source==='local'?'Event':e.source==='deadline'?'Deadline':'Planned start'
/** Work shows only to the people on it, their committee's heads, PMs and admins (migration 20261229110000). */
const visibilityLabel=(e:CalendarEvent)=>e.source==='deadline'||e.source==='start'?'People on it, their heads and PMs':e.visibility==='core'?'All core members':e.visibility==='unit'?'Committee':'People with access to the linked work'
/** True when the server left this detail out for the viewer (visibility settings). */
const hides=(e:CalendarEvent,f:'title'|'location'|'description')=>!!e.redacted?.includes(f)
function onDay(e:CalendarEvent,date:string){return eventDay(e)<=date&&lastDay(e)>=date}
const startOf=(e:CalendarEvent)=>e.allDay?Date.parse(e.startOn+'T00:00:00+08:00'):Date.parse(e.startsAt!)
const byStart=(a:CalendarEvent,b:CalendarEvent)=>startOf(a)-startOf(b)||a.title.localeCompare(b.title)
function monthDays(month:string){const end=windowFor(month+'-01','month').end,count=Number(end.slice(8));return Array.from({length:count},(_,i)=>month+'-'+String(i+1).padStart(2,'0'))}
function dayHeading(day:string,todayKey:string){return day===todayKey?'Today':formatDayLabel(day)}
/** "Happening now, ends 5 Dec" for an event that started before the shown day. */
function continuing(e:CalendarEvent,day:string,todayKey:string){if(eventDay(e)>=day)return null;const end=lastDay(e),ends=end===day?(e.allDay?'ends today':'ends '+formatTime(e.endsAt!)):'ends '+shortDay(end);return day===todayKey?'Happening now, '+ends:'Continues, '+ends}

export function CalendarPage({api}:{api:CalendarApi}){
  const c=useRouteLoaderData('workspace')as WorkspaceContext,[search]=useSearchParams(),booking=search.get('booking')
  return 'memberId'in c&&booking&&/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(booking)?
    <BookingEvent key={c.termId+':'+c.memberId+':'+booking} api={api} term={c.termId} booking={booking} browse={search.has('term')?'/calendar?term='+c.termId:'/calendar'}/>:<CalendarBrowse api={api}/>
}

function BookingEvent({api,term,booking,browse}:{api:CalendarApi;term:string;booking:string;browse:string}){
  const [version,refresh]=useState(0),[state,setState]=useState<{version:number;event:CalendarEvent|null;failed:boolean}>()
  useEffect(()=>{
    let active=true
    void api.one(term,'booking:'+booking)
      .then(event=>{if(active)setState({version,event,failed:false})})
      .catch(()=>{if(active)setState({version,event:null,failed:true})})
    return()=>{active=false}
  },[api,term,booking,version])
  useAutoRefresh(()=>refresh(v=>v+1),{intervalMs:60_000})
  const current=state?.version===version?state:null
  return <div className="mcal">
    <header className="mcal-head"><div><h1>Room booking</h1><p className="mcal-sub">Manila time.</p></div><Link className="button button--secondary" to={browse}>Open calendar</Link></header>
    {!current?<SectionLoader label="Loading booking" rows={1}/>:current.failed?
      <ErrorState title="Couldn't load this booking" description="Check your connection and try again." action={<Button variant="secondary" onClick={()=>refresh(v=>v+1)}>Try again</Button>}/>:current.event?
      <section className="mcal-booking"><h2>{current.event.title}</h2><p>{eventDates(current.event)}</p><p className="mcal-where"><MapPin aria-hidden="true"/>{current.event.location}</p></section>:
      <p role="status" className="mcal-muted">No confirmed booking yet.</p>}
  </div>
}

type Open={kind:'event';key:string}|null

function CalendarBrowse({api}:{api:CalendarApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,[search,setSearch]=useSearchParams(),todayKey=today(),month=search.get('month')??todayKey.slice(0,7),unit=search.get('unit')??''
 const[page,setPage]=useState(1),[epoch,setEpoch]=useState(0),[selected,setSelected]=useState<string|null>(null),[draftDay,setDraftDay]=useState<string|null>(null),[draftTime,setDraftTime]=useState<DraftTime|null>(null),[open,setOpen]=useState<Open>(null),[filters,setFilters]=useState(false),[picked,setPicked]=useState<{month:string;day:string}|null>(null),[notice,setNotice]=useState('')
 let from='',to='',inputError=''
 try{calendarDay(month+'-01');const r=windowFor(month+'-01','month');from=r.start;to=addDays(r.end,1)}catch{inputError='Choose a valid month.'}
 const identity='memberId'in c?c.memberId:c.guestAccessId,member='memberId'in c,scope=JSON.stringify([c.termId,identity,month,unit,page]),key=refreshKey(scope,epoch)
 const[state,setState]=useState<{key:string;scope:string;value:CalendarResult|null;error:boolean}|null>(null),[good,setGood]=useState<{scope:string;value:CalendarResult}|null>(null)
 useEffect(()=>{if(inputError)return;return followRead('calendar.read',[c.termId,from,to,unit||null,page],()=>api.read(c.termId,from,to,unit||null,page),value=>{setState({key,scope,value,error:false});setGood({scope,value})},()=>setState({key,scope,value:null,error:true}),epoch)},[api,c.termId,from,to,unit,page,key,scope,inputError,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1),{intervalMs:60_000})
 const current=settled(state,key),v=current?.value,{hash}=useLocation()
 const days=useMemo(()=>inputError?[]:monthDays(month),[month,inputError])
 const defaultDay=todayKey.startsWith(month)?todayKey:month+'-01'
 const day=picked?.month===month&&days.includes(picked.day)?picked.day:defaultDay
 const pick=(d:string)=>setPicked({month,day:d})

 // Links from Today and the Event hub point at one event: select its day, open it once it has loaded.
 const handled=useRef('')
 useEffect(()=>{
  if(!v||!hash.startsWith('#calendar-')||handled.current===hash)return
  const target=v.items.find(e=>anchor(e)===decodeURIComponent(hash.slice(1)))
  if(!target)return
  handled.current=hash
  const start=eventDay(target),shown=start<from?from:start
  // Deferred a frame so the agenda for the chosen day renders before the sheet opens.
  const frame=requestAnimationFrame(()=>{setPicked({month,day:shown});setOpen({kind:'event',key:target.key})})
  return()=>cancelAnimationFrame(frame)
 },[v,hash,from,month])

 function filter(name:string,value:string){const next=new URLSearchParams(search);if(value)next.set(name,value);else next.delete(name);setSearch(next);setPage(1)}
 function shift(n:number){try{const date=new Date(month+'-01T00:00:00Z');date.setUTCMonth(date.getUTCMonth()+n);filter('month',calendarDay(date.toISOString().slice(0,10)).slice(0,7))}catch{setNotice('Pick a month between year 1 and 9999.')}}
 function goToday(){setPicked({month:todayKey.slice(0,7),day:todayKey});if(month!==todayKey.slice(0,7))filter('month',todayKey.slice(0,7))}
 // The last good read for this scope keeps open sheets steady through background refreshes.
 const draftBase=!inputError&&good?.scope===scope?good.value:null,selectedItem=draftBase?.items.find(e=>e.key===selected),sync=member?api.sync:undefined
 const openItem=open&&draftBase?draftBase.items.find(e=>e.key===open.key)??null:null
 function openNew(date:string|null){setOpen(null);setDraftTime(null);setDraftDay(date);setSelected('new')}
 // "Add" in the header opens the form here with ?compose=1. The server says who may add events.
 const compose=search.get('compose')==='1',canAdd=!!draftBase?.canCreate
 useEffect(()=>{
  if(!compose||!draftBase)return
  // Deferred a frame, like the event links above.
  const frame=requestAnimationFrame(()=>{
   if(canAdd){
    // Free time sends the day, start and end it found: &on=2027-01-06&at=16:00&until=17:00&unit=<id>.
    const on=search.get('on')??'',at=search.get('at')??'',until=search.get('until')??'',ok=/^\d{4}-\d{2}-\d{2}$/.test(on)&&/^\d{2}:\d{2}$/.test(at)&&/^\d{2}:\d{2}$/.test(until)
    setOpen(null);setDraftDay(ok?on:todayKey);setDraftTime(ok?{at,until,unit:search.get('unit')??''}:null);setSelected('new')}else setNotice('Only committee heads and PMs can add events. Ask your head to put this one on the schedule.')
   setSearch(p=>{const next=new URLSearchParams(p);for(const k of ['compose','on','at','until'])next.delete(k);return next},{replace:true})
  })
  return()=>cancelAnimationFrame(frame)
 },[compose,draftBase,canAdd,todayKey,search,setSearch])
 function openEdit(k:string){setOpen(null);setDraftDay(null);setSelected(k)}
 function closeEditor(){setSelected(null);setDraftDay(null);setDraftTime(null)}
 const unitName=unit?v?.units.find(u=>u.id===unit)?.name??'One committee':''
 const agendaId=useId()
 // Only what touches this month (the server pages by window; this also guards against stray rows).
 // Cancelled items are left off the calendar entirely (owner request, 2026-12-10).
 const monthItems=useMemo(()=>v?v.items.filter(e=>e.state!=='cancelled'&&eventDay(e)<to&&lastDay(e)>=from):[],[v,from,to])
 const counts=useMemo(()=>{const m=new Map<string,number>();for(const d of days)m.set(d,monthItems.filter(e=>e.state!=='cancelled'&&onDay(e,d)).length);return m},[days,monthItems])
 const canCreate=!!v?.canCreate
 const total=v?(v.hasMore||page>1?v.total:monthItems.length):0
 const editorOpen=!!(draftBase&&selected&&(selected==='new'?draftBase.canCreate:selectedItem?.canEdit))

 return <div className="mcal">
  <header className="mcal-head">
   <div><h1>Calendar</h1><p className="mcal-sub">Manila time.</p></div>
   <ViewActions><div className="mcal-head__actions">
    {!isGuest(c)?<TeamCalendarLink term={c.termId} compact/>:null}
    {canCreate?<Button variant="primary" className="covered-by-add" icon={<Plus aria-hidden="true"/>} onClick={()=>openNew(day)}>Add event</Button>:null}
   </div></ViewActions>
  </header>
  <div className="mcal-bar">
   <div className="mcal-nav">
    <IconButton className="mcal-nav__btn" label="Previous month" icon={<ChevronLeft/>} onClick={()=>shift(-1)}/>
    <h2 className="mcal-month" aria-live="polite">{inputError?'Calendar':formatMonth(month)}</h2>
    <IconButton className="mcal-nav__btn" label="Next month" icon={<ChevronRight/>} onClick={()=>shift(1)}/>
   </div>
   <div className="mcal-chips">
    {day!==todayKey?<button type="button" className="mcal-chip" onClick={goToday}>Today</button>:null}
    <button type="button" className="mcal-chip" aria-haspopup="dialog" onClick={()=>setFilters(true)}><SlidersHorizontal aria-hidden="true"/>{unit?unitName:'Filters'}{unit?<span className="visually-hidden">, filter on</span>:null}</button>
   </div>
  </div>
  {notice?<p role="status" className="mcal-muted">{notice}</p>:null}
  {inputError?<p role="alert" className="field-error">{inputError}</p>
   :!current?<SectionLoader label="Loading the calendar" rows={4}/>
   :current.error?<ErrorState title="Couldn't load the calendar" description="Check your connection and try again." action={<Button variant="secondary" onClick={()=>setEpoch(n=>n+1)}>Try again</Button>}/>
   :v?<>
    <p className="mcal-count">{total?`${total} ${total===1?'event':'events'} in ${formatMonth(month,false)}`:`Nothing on the calendar in ${formatMonth(month,false)} yet`}{unit?` for ${unitName}`:''}</p>
    <div className="mcal-layout">
     <div className="mcal-main">
      <DayStrip days={days} selected={day} todayKey={todayKey} counts={counts} onSelect={pick} controls={agendaId}/>
      <MonthGrid month={month} items={monthItems} selected={day} canCreate={canCreate} onCreate={openNew} onSelect={pick} onOpen={k=>setOpen({kind:'event',key:k})}/>
     </div>
     <div className="mcal-side">
      <Agenda id={agendaId} items={monthItems} days={days} day={day} todayKey={todayKey} canCreate={canCreate} unit={!!unit} onCreate={openNew} onOpen={k=>setOpen({kind:'event',key:k})}/>
      {v.hasMore||page>1?<div className="mcal-pager"><p className="mcal-muted">There are more events this month. Page {page}.</p><div><Button variant="secondary" size="sm" disabled={page===1} onClick={()=>setPage(n=>n-1)}>Previous</Button><Button variant="secondary" size="sm" disabled={!v.hasMore} onClick={()=>setPage(n=>n+1)}>Next</Button></div></div>:null}
      {member?<div className="mcal-more"><RowList title="More on the event" label="More on the event">
       <Row icon={<CalendarRange/>} title="Timeline" meta="Deadlines by committee, next 30 days" to="/working-together/timeline"/>
       <Row icon={<LayoutGrid/>} title="TEDify board" meta="What goes on TEDify" to="/event/tedify"/>
       <Row icon={<Trophy/>} title="Online contest board" to="/event/online-contest"/>
       <Row icon={<ListOrdered/>} title="Run of show" meta="Event day, minute by minute" to="/event/run-of-show"/>
       <Row icon={<Radio/>} title="War room" meta="Live updates on event day" to="/event/war-room"/>
      </RowList></div>:null}
     </div>
    </div>
    {/* Admin settings sit below the month and the day's agenda, so on a phone the day's events come first. */}
    {sync&&v.canPublishCore?<div className="mcal-sync"><CalendarSyncSettings key={c.termId+identity} api={sync} term={c.termId}/></div>:null}
   </>:null}
  <EventSheet api={api} term={c.termId} event={openItem} sync={sync} identity={identity} onEdit={openEdit} onClose={()=>setOpen(null)} onDeleted={()=>{setOpen(null);setEpoch(n=>n+1)}}/>
  <FilterSheet open={filters} onClose={()=>setFilters(false)} month={month} unit={unit} units={v?.units??good?.value.units??[]} onMonth={m=>filter('month',m)} onUnit={u=>filter('unit',u)}/>
  {editorOpen&&draftBase?<CalendarEditor key={c.termId+identity+selected+(draftDay??'')} api={api} term={c.termId} result={draftBase} event={selectedItem} month={month} day={draftDay} time={draftTime} onClose={closeEditor} onSaved={()=>{const edited=selected!=='new';closeEditor();setNotice('');setEpoch(n=>n+1);toast(edited?'Event updated':'Event added')}}/>:v&&selected&&selected!=='new'&&!selectedItem?<p className="mcal-muted" role="status">That event isn't on this page. Go to its month to edit it.</p>:null}
 </div>
}

/** Phones and tablets: the month as a strip of days you can swipe. The selected day wears a pill that slides. */
function DayStrip({days,selected,todayKey,counts,onSelect,controls}:{days:string[];selected:string;todayKey:string;counts:Map<string,number>;onSelect:(d:string)=>void;controls:string}){
 const wrap=useRef<HTMLDivElement>(null),pill=useRef<HTMLSpanElement>(null),first=useRef(true)
 useLayoutEffect(()=>{
  const w=wrap.current,p=pill.current,b=w?.querySelector<HTMLElement>(`[data-day="${selected}"]`)
  if(!w||!p||!b)return
  const instant=first.current||prefersReducedMotion()
  if(instant)p.style.transition='none'
  p.style.transform=`translateX(${b.offsetLeft}px)`
  p.style.width=b.offsetWidth+'px'
  if(instant){void p.offsetWidth;p.style.transition=''}
  const left=b.offsetLeft-(w.clientWidth-b.offsetWidth)/2
  w.scrollTo({left:Math.max(0,left),behavior:instant?'auto':'smooth'})
  first.current=false
 },[selected,days])
 function keys(event:KeyboardEvent<HTMLDivElement>){
  const i=days.indexOf(selected),next=event.key==='ArrowRight'?i+1:event.key==='ArrowLeft'?i-1:event.key==='Home'?0:event.key==='End'?days.length-1:-2
  if(next===-2)return
  event.preventDefault()
  const d=days[Math.max(0,Math.min(days.length-1,next))]
  onSelect(d)
  requestAnimationFrame(()=>wrap.current?.querySelector<HTMLElement>(`[data-day="${d}"]`)?.focus())
 }
 return <div className="mcal-strip" ref={wrap} role="tablist" aria-label="Days this month" onKeyDown={keys}>
  <span className="mcal-strip__pill" ref={pill} aria-hidden="true"/>
  {days.map(d=>{const n=counts.get(d)??0,isToday=d===todayKey,on=d===selected,name=new Intl.DateTimeFormat('en-GB',{weekday:'short',timeZone:'UTC'}).format(new Date(d+'T00:00:00Z'))
   return <button key={d} type="button" role="tab" data-day={d} className={'mcal-day'+(isToday?' mcal-day--today':'')} aria-selected={on} aria-controls={controls} tabIndex={on?0:-1}
    aria-label={`${formatDayLabel(d)}${isToday?', today':''}, ${n?n+(n===1?' event':' events'):'nothing on'}`} onClick={()=>onSelect(d)}>
    <small>{isToday?'Today':name}</small><b className="tnum">{Number(d.slice(8))}</b><span className="mcal-day__dots" aria-hidden="true">{Array.from({length:Math.min(n,3)},(_,k)=><i key={k}/>)}</span>
   </button>})}
 </div>
}

/** Desktop: the real month. A day click picks it for the agenda; chips open the event. */
function MonthGrid({month,items,selected,canCreate,onCreate,onSelect,onOpen}:{month:string;items:CalendarEvent[];selected:string;canCreate:boolean;onCreate:(day:string)=>void;onSelect:(day:string)=>void;onOpen:(key:string)=>void}){
 const start=month+'-01',end=windowFor(start,'month').end,offset=(new Date(start+'T00:00:00Z').getUTCDay()+6)%7,count=Number(end.slice(8)),cells=Array.from({length:Math.ceil((offset+count)/7)*7},(_,i)=>i-offset+1),todayKey=today()
 return <div className="mcal-grid"><table><caption className="visually-hidden">{formatMonth(month)}</caption><thead><tr>{['Mon','Tue','Wed','Thu','Fri','Sat','Sun'].map(d=><th scope="col" key={d}>{d}</th>)}</tr></thead><tbody>{Array.from({length:cells.length/7},(_,week)=><tr key={week}>{cells.slice(week*7,week*7+7).map((n,index)=>{
  const date=month+'-'+String(n).padStart(2,'0'),isToday=date===todayKey,inMonth=n>0&&n<=count,list=inMonth?items.filter(e=>onDay(e,date)).sort(byStart):[],shown=list.slice(0,MAX_CHIPS),more=list.length-shown.length,on=inMonth&&date===selected
  return <td key={index} className={[isToday?'is-today':'',on?'is-selected':'',inMonth?'':'is-out'].filter(Boolean).join(' ')||undefined} aria-current={isToday?'date':undefined}
   onClick={inMonth?ev=>{if(!(ev.target as Element).closest('a,button'))onSelect(date)}:undefined}>
   {inMonth?<><div className="mcal-cell__head">
     <button type="button" className="mcal-cell__day" aria-pressed={on} aria-label={`${formatDayLabel(date)}${isToday?', today':''}, ${list.length?list.length+(list.length===1?' event':' events'):'nothing on'}`} onClick={()=>onSelect(date)}><span className="tnum">{n}</span></button>
     {canCreate?<button type="button" className="mcal-cell__add" aria-label={'Add event on '+formatDayLabel(date)} onClick={()=>onCreate(date)}><Plus aria-hidden="true"/></button>:null}
    </div>
    {shown.length?<ul className="mcal-cell__chips">{shown.map(e=><li key={e.key}><a className={'mcal-ev-chip'+(e.state==='cancelled'?' is-cancelled':'')+(e.done?' is-done':e.source==='deadline'?' is-deadline':'')} href={'#'+anchor(e)} title={(e.state==='cancelled'?'Cancelled: ':e.done?'Done: ':'')+e.title} onClick={ev=>{ev.preventDefault();onSelect(date);onOpen(e.key)}}>{!e.allDay&&eventDay(e)===date?<span className="mcal-ev-chip__time tnum">{formatTime(e.startsAt!)}</span>:null}{e.state==='cancelled'?<span className="visually-hidden">Cancelled: </span>:e.done?<><Check className="mcal-ev-chip__check" aria-hidden="true"/><span className="visually-hidden">Done: </span></>:null}{e.done?plainTitle(e):e.title}</a></li>)}</ul>:null}
    {more?<button type="button" className="mcal-cell__more" aria-label={`Show all ${list.length} events on ${formatDayLabel(date)}`} onClick={()=>onSelect(date)}>{more} more</button>:null}
   </>:null}
  </td>})}</tr>)}</tbody></table></div>
}

/** The chosen day's events, then the rest of the month by day. */
function Agenda({id,items,days,day,todayKey,canCreate,unit,onCreate,onOpen}:{id:string;items:CalendarEvent[];days:string[];day:string;todayKey:string;canCreate:boolean;unit:boolean;onCreate:(day:string|null)=>void;onOpen:(key:string)=>void}){
 const headingId=useId()
 const list=items.filter(e=>onDay(e,day)).sort(byStart)
 const later=days.filter(d=>d>day).map(d=>({d,items:items.filter(e=>eventDay(e)===d).sort(byStart)})).filter(g=>g.items.length)
 // Later this month starts short: the next few days, then a button for the rest.
 const [all,setAll]=useState(false)
 useEffect(()=>setAll(false),[day])
 const shownLater=all?later:later.slice(0,LATER_DAYS),hiddenDays=later.length-shownLater.length
 if(!items.length)return <section className="mcal-agenda" id={id} aria-label="Agenda"><StageEmptyState art="nothingOnDay" framed title={unit?'Nothing for this committee this month':'Nothing this month yet'}
  description={canCreate?'Nothing is on the calendar for these dates. Use Add to put a meeting, deadline or event date on it.':'Nothing is on the calendar for these dates. Try another month, or ask your committee head what is planned.'}/></section>
 return <section className="mcal-agenda" id={id} aria-labelledby={headingId}>
  <div className="mcal-group">
   <h2 className="mcal-group__h" id={headingId}>{dayHeading(day,todayKey)}{list.length?<span className="mcal-group__n">{list.length}</span>:null}</h2>
   {list.length?<ul className="mcal-evs">{list.map(e=><EventCard key={e.key} event={e} day={day} todayKey={todayKey} onOpen={onOpen}/>)}</ul>
    :<StageEmptyState level={3} compact framed icon={<CalendarDays strokeWidth={1.75}/>} title="Nothing on this day" description={later.length?'The rest of the month is below.':'Nothing else is planned this month.'}
     action={canCreate?<button type="button" className="button button--secondary button--sm" onClick={()=>onCreate(day)}>Add event on this day</button>:undefined}/>}
  </div>
  {later.length?<div className="mcal-later"><p className="mcal-later__h">Later this month</p>{shownLater.map(g=><div className="mcal-group" key={g.d}>
   <h3 className="mcal-group__h">{dayHeading(g.d,todayKey)}<span className="mcal-group__n">{g.items.length}</span></h3>
   <ul className="mcal-evs">{g.items.map(e=><EventCard key={e.key} event={e} day={g.d} todayKey={todayKey} onOpen={onOpen}/>)}</ul>
  </div>)}{hiddenDays?<button type="button" className="button button--secondary button--sm mcal-later__more" onClick={()=>setAll(true)}>Show {hiddenDays} more {hiddenDays===1?'day':'days'}</button>:null}</div>:null}
 </section>
}
const LATER_DAYS=3

/** The server puts "Deadline" or "Planned start" before the title, and the card already says so below it. */
const plainTitle=(e:CalendarEvent)=>e.source==='local'?e.title:e.title.replace(/^(Deadline|Planned start) · /,'')

function EventCard({event:e,day,todayKey,onOpen}:{event:CalendarEvent;day:string;todayKey:string;onOpen:(key:string)=>void}){
 const going=e.done?'':continuing(e,day,todayKey),cancelled=e.state==='cancelled'
 let time:ReactNode
 if(e.done)time=<span className="mcal-ev__done"><Check aria-hidden="true"/><small>Done</small></span>
 else if(e.source==='deadline')time=<>Due<small>{e.allDay?'end of day':formatTime(e.startsAt!)}</small></>
 else if(e.allDay||going)time=<>All<small>day</small></>
 else{const t=formatTime(e.startsAt!),cut=t.lastIndexOf(' ');time=<>{t.slice(0,cut)}<small>{t.slice(cut+1)}</small></>}
 return <li id={anchor(e)}>
  <button type="button" className={'mcal-ev press'+(e.done?' mcal-ev--done':e.source==='deadline'?' mcal-ev--deadline':'')+(cancelled?' mcal-ev--cancelled':'')+(e.detail==='busy'?' mcal-ev--busy':'')} onClick={()=>onOpen(e.key)} aria-haspopup="dialog">
   <span className="mcal-ev__tm tnum">{time}</span>
   <span className="mcal-ev__txt">
    <span className="mcal-ev__ttl">{cancelled?<span className="mcal-tag">Cancelled</span>:null}<span className={cancelled||e.done?'mcal-struck':undefined}>{plainTitle(e)}</span></span>
    {going?<span className="mcal-ev__now">{going}</span>:null}
    {e.location?<span className="mcal-where"><MapPin aria-hidden="true"/>{e.location}</span>:hides(e,'location')&&e.detail!=='busy'?<span className="mcal-where"><MapPin aria-hidden="true"/><HiddenField by={e.hiddenBy} label="Location" compact/></span>:null}
    <span className="mcal-ev__meta">{e.detail==='busy'?'Another committee is busy':`${sourceLabel(e)} · ${visibilityLabel(e)}`}</span>
   </span>
  </button>
 </li>
}

/**
 * Delete = cancel (request da3255a0): the event leaves the calendar and the Google copy, and its
 * history is kept, so Edit event > Status > Confirmed brings it back. Only people who can edit it see the button.
 */
async function deleteEvent(api:CalendarApi,term:string,e:CalendarEvent):Promise<boolean>{
 if(!await confirmSheet({title:`Delete ${e.title}?`,body:'It disappears from the calendar for everyone and from the shared Google Calendar, but its history is kept.',confirmLabel:'Delete event',cancelLabel:'Keep it',tone:'danger'}))return false
 const r=await api.run({term,id:e.key.split(':')[1],version:e.version,values:{title:e.title,description:e.description,location:e.location,visibility:e.visibility,unitId:e.visibility==='unit'?e.unitId:null,allDay:e.allDay,startOn:e.allDay?e.startOn:null,endOn:e.allDay?e.endOn:null,startsAt:e.allDay?null:e.startsAt,endsAt:e.allDay?null:e.endsAt,state:'cancelled',coreSafe:e.visibility==='core',reason:'Deleted'}},crypto.randomUUID())
 if(r.ok){toast('Event deleted');return true}
 toast(r.error.kind==='stale_version'?'Someone just changed this event. Close it and try again.':r.error.kind==='permission_denied'?'Only people who can edit this event can delete it.':'Couldn\'t delete it. Check your connection and try again.',{tone:'error'})
 return false
}

function EventSheet({api,term,event:e,sync,identity,onEdit,onClose,onDeleted}:{api:CalendarApi;term:string;event:CalendarEvent|null;sync:CalendarApi['sync'];identity:string;onEdit:(key:string)=>void;onClose:()=>void;onDeleted:()=>void}){
 // Keep the last event while the sheet animates out.
 const [last,setLast]=useState<CalendarEvent|null>(e)
 if(e&&e!==last)setLast(e)
 const shown=e??last
 return <Sheet open={!!e} onClose={onClose} title={shown?(shown.state==='cancelled'?'Cancelled: ':'')+shown.title:''}
  footer={shown?<ExportControls api={api} term={term} event={shown}/>:undefined}>
  {shown?<div className="mcal-detail">
   <Facts label="Event details" items={[
    {label:'When',value:eventDates(shown)},
    shown.location?{label:'Where',value:<>{shown.location}{shown.source==='booking'?'':<span className="mcal-muted"> (not a room booking)</span>}</>}:hides(shown,'location')&&shown.detail!=='busy'?{label:'Where',value:<HiddenField by={shown.hiddenBy} label="Location"/>}:null,
    {label:'For',value:visibilityLabel(shown)},
    {label:'Type',value:sourceLabel(shown)},
    shown.done?{label:'Status',value:'Done'}:null,
   ]}/>
   {shown.detail==='busy'?<p className="mcal-detail__desc mcal-muted">Another committee has something on at this time. Its head keeps the details private.</p>:shown.detail==='title'?<p className="mcal-detail__desc mcal-muted">This is another committee's event. Only the title and time are shared with you.</p>:null}
   {shown.description?<p className="mcal-detail__desc">{shown.description}</p>:hides(shown,'description')&&shown.detail!=='busy'?<div className="mcal-detail__desc"><HiddenField by={shown.hiddenBy} label="Notes"/></div>:null}
   {shown.href||shown.canEdit||shown.source==='local'?<div className="mcal-detail__links">
    {shown.source==='local'&&shown.state!=='cancelled'&&(shown.detail??'full')==='full'?<Link className="button button--secondary button--sm" to={'/calendar/notes/'+shown.key.slice(6)}>Meeting notes</Link>:null}
    {shown.href?<Link className="button button--secondary button--sm" to={shown.href}>Open the work item</Link>:null}
    {shown.canEdit?<Button variant="quiet" size="sm" onClick={()=>onEdit(shown.key)}>Edit event</Button>:null}
    {shown.canEdit&&shown.source==='local'&&shown.state!=='cancelled'?<Button variant="danger" size="sm" onClick={async()=>{if(await deleteEvent(api,term,shown))onDeleted()}}>Delete event</Button>:null}
   </div>:null}
   {sync&&shown.source==='local'&&shown.visibility==='core'?<CalendarSyncEvent key={term+identity+shown.key+shown.version} api={sync} term={term} event={shown.key.slice(6)} version={shown.version} confirmed={shown.state==='confirmed'}/>:null}
  </div>:null}
 </Sheet>
}

function ExportControls({api,term,event:e}:{api:CalendarApi;term:string;event:CalendarEvent}){
 const[error,setError]=useState(''),[blocked,setBlocked]=useState<{event:CalendarEvent;url:string}|null>(null),failed='Couldn\'t prepare this event for your calendar. Try again.'
 async function ics(){setError('');setBlocked(null);try{const fresh=await api.one(term,e.key);if(!fresh?.exportAllowed)throw Error();const blob=new Blob([eventIcs(fresh)],{type:'text/calendar;charset=utf-8'}),url=URL.createObjectURL(blob),link=document.createElement('a');link.href=url;link.download='tedx-calendar-'+fresh.key.replace(':','-')+'.ics';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);return true}catch{setError(failed);return false}}
 // Open the tab inside the click so popup blockers allow it, then point it at Google once the fresh copy is confirmed.
 function google(){setError('');setBlocked(null);const tab=window.open('','_blank');if(tab)tab.opener=null;return(async()=>{try{const fresh=await api.one(term,e.key);if(!fresh?.exportAllowed||fresh.source==='booking')throw Error();const url=googleCopyUrl(fresh);if(!url)throw Error();if(tab){tab.location.href=url;return true}setBlocked({event:fresh,url});return false}catch{tab?.close();setError(failed);return false}})()}
 if(e.source==='booking')return <p className="mcal-note">Room bookings stay in the workspace, where Logistics keeps them up to date.</p>
 if(!e.exportAllowed)return <p className="mcal-note">This event is private to its committee. It can't go on a personal calendar.</p>
 return <div className="mcal-export">
  <SheetActions>
   {e.state!=='cancelled'?<Button block onClick={google} pendingLabel="Opening…" successLabel="Opened in Google Calendar">Add to Google Calendar</Button>:null}
   <Button block variant="secondary" onClick={ics} pendingLabel="Preparing…" successLabel="Downloaded">{e.state==='cancelled'?'Download cancellation .ics':'Download .ics'}</Button>
  </SheetActions>
  <p className="mcal-note">This adds a copy. If the event changes here, you'll need to update your copy too.</p>
  {error?<p role="alert" className="field-error">{error}</p>:null}
  {blocked?<p role="status" className="mcal-note">Your browser blocked the new tab for {blocked.event.title}. <a href={blocked.url} target="_blank" rel="noreferrer noopener">Open Google Calendar</a></p>:null}
 </div>
}

function FilterSheet({open,onClose,month,unit,units,onMonth,onUnit}:{open:boolean;onClose:()=>void;month:string;unit:string;units:{id:string;name:string}[];onMonth:(m:string)=>void;onUnit:(u:string)=>void}){
 return <Sheet open={open} onClose={onClose} title="Filters" description="Changes apply right away."
  footer={<SheetActions><Button block variant="secondary" onClick={onClose}>Done</Button>{unit?<Button block variant="quiet" onClick={()=>onUnit('')}>Show all committees</Button>:null}</SheetActions>}>
  <div className="mcal-filters">
   <div className="form-field"><label htmlFor="calendar-unit">Committee</label><select id="calendar-unit" value={unit} onChange={e=>onUnit(e.target.value)}><option value="">All committees</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></div>
   <TextField id="calendar-month" label="Jump to a month" type="month" value={month} onChange={e=>{if(e.target.value)onMonth(e.target.value)}}/>
  </div>
 </Sheet>
}

/** A meeting time picked in Calendar > Free time. */
type DraftTime={at:string;until:string;unit:string}

/** Who a new event is for to begin with: a head's own committee, or everyone for PMs, who manage many. */
function startsFor(r:CalendarResult):{visibility:CalendarEvent['visibility'];unit:string}{
 if(r.managedUnits.length===1||(r.managedUnits.length&&!r.canPublishCore))return{visibility:'unit',unit:r.managedUnits.length===1?r.managedUnits[0].id:''}
 return{visibility:r.canPublishCore?'core':'restricted',unit:''}
}

/** Faded sample text, so each box shows what to type. */
const SAMPLES:Record<string,string>={"title": "Example: Logistics weekly meeting", "location": "Example: Leong Hall, Room 201", "reason": "Example: The room was not available"}

function CalendarEditor({api,term,result:r,event:e,month,day,time,onClose,onSaved}:{api:CalendarApi;term:string;result:CalendarResult;event?:CalendarEvent;month:string;day:string|null;time?:DraftTime|null;onClose:()=>void;onSaved:(key:string)=>void}){
 const first=day??month+'-01',formId=useId(),own=time&&r.managedUnits.some(u=>u.id===time.unit)?time.unit:'',m=useFinDecision(api,'calendar:'+term+':'+(e?.key??'new'+(day?':'+day:'')+(time?':'+time.at+time.until:'')),{title:e?.title??'',description:e?.description??'',location:e?.location??'',visibility:e?.visibility??(own?'unit':startsFor(r).visibility),unit:e?.unitId??(own||startsFor(r).unit),allDay:e?.allDay===false||time?'no':'yes',startOn:e?.startOn??first,lastOn:e?.endOn?addDays(e.endOn,-1):first,startsAt:time?first+'T'+time.at:datetime(e?.startsAt??null),endsAt:time?first+'T'+time.until:datetime(e?.endsAt??null),state:e?.state??'confirmed',reason:'',coreSafe:''}),[error,setError]=useState(''),[landing,setLanding]=useState(false),[open,setOpen]=useState(true)
 const field=(name:string,label:string,type='text',max=2000,hint?:string)=><TextField id={'event-'+name} placeholder={SAMPLES[name]} label={label} type={type} value={m.fields[name]} maxLength={max} disabled={m.locked} hint={hint} onChange={ev=>m.change({...m.fields,[name]:ev.target.value})}/>
 const select=(name:string,label:string,options:ReactNode)=><div className="form-field"><label htmlFor={'event-'+name}>{label}</label><select id={'event-'+name} disabled={m.locked} value={m.fields[name]} onChange={ev=>m.change({...m.fields,[name]:ev.target.value})}>{options}</select></div>
 const busy=m.busy||landing
 async function save(retry=false,from?:HTMLElement|null){setError('');let command:CalendarCommand|undefined;if(!retry){try{const f=m.fields,allDay=f.allDay==='yes',reason=f.reason.trim()||(e?'':'Added to the schedule');if(!f.title.trim()||!reason||(f.visibility==='unit'&&!f.unit)||(f.visibility==='core'&&f.coreSafe!=='yes'))throw Error();command={term,id:e?.key.split(':')[1]??null,version:e?.version??0,values:{title:f.title,description:f.description,location:f.location,visibility:f.visibility,unitId:f.visibility==='unit'?f.unit||null:null,allDay,startOn:allDay?calendarDay(f.startOn):null,endOn:allDay?addDays(calendarDay(f.lastOn),1):null,startsAt:allDay?null:new Date(f.startsAt+':00+08:00').toISOString(),endsAt:allDay?null:new Date(f.endsAt+':00+08:00').toISOString(),state:f.state,coreSafe:f.coreSafe==='yes',reason}}}catch{const f=m.fields,miss=!f.title.trim()?'event-title':f.visibility==='unit'&&!f.unit?'event-unit':f.visibility==='core'&&f.coreSafe!=='yes'?'event-coreSafe':e&&!f.reason.trim()?'event-reason':f.allDay==='yes'?'event-startOn':'event-startsAt';setError(miss==='event-title'?'Give the event a title first.':miss==='event-unit'?'Choose which committee this event is for.':miss==='event-coreSafe'?'Tick the box to confirm this event is fine for everyone to see.':miss==='event-reason'?'Say why you are changing this, because people see it in the event history.':'Check the start and end, because one of them is missing or not a valid date.');requestAnimationFrame(()=>{const el=document.getElementById(miss);el?.scrollIntoView({block:'center'});el?.focus({preventScroll:true})});return false}}const receipt=await m.run(command);if(!receipt)return false;setLanding(true);await celebrate(from,'save');setOpen(false);onSaved(receipt.key);return true}
 const close=()=>{if(!busy){setOpen(false);onClose()}}
 return <Sheet open={open} onClose={close} dismissible={!busy} wide title={e?'Edit event':'New event'} description="Deadlines from tasks are changed in the task itself. A location here does not book a room."
  footer={<SheetActions>{m.pending?<Button block disabled={m.busy} onClick={ev=>save(true,ev.currentTarget)} pendingLabel="Saving…">Try saving again</Button>:<Button block type="submit" form={formId} pending={busy} pendingLabel="Saving…">Save event</Button>}<button type="button" className="button button--quiet button--block" disabled={m.busy} onClick={close}>Cancel</button></SheetActions>}>
  <form id={formId} className="mcal-editor" data-edit-form noValidate onSubmit={ev=>{ev.preventDefault();const by=(ev.nativeEvent as SubmitEvent).submitter as HTMLElement|null;void save(false,by)}}>
   {error||m.error?<p role="alert" className="field-error">{error||m.error}</p>:null}
   {m.pending?<p className="mcal-retry" role="status">We couldn't confirm this was saved. Your answers are locked until you try again, because that sends exactly the same change.</p>:null}
   {field('title','Title','text',240)}
   <label className="mcal-check"><input type="checkbox" disabled={m.locked} checked={m.fields.allDay==='yes'} onChange={ev=>m.change({...m.fields,allDay:ev.target.checked?'yes':'no'})}/><span>All day</span></label>
   <div className="mcal-editor__pair">{m.fields.allDay==='yes'?<>{field('startOn','First day','date')}{field('lastOn','Last day','date')}</>:<>{field('startsAt','Starts','datetime-local')}{field('endsAt','Ends','datetime-local')}</>}</div>
   {select('visibility','Who can see it',<>{r.canPublishCore?<option value="core">Everyone in the core team</option>:null}{r.managedUnits.length?<option value="unit">One committee</option>:null}<option value="restricted">{e?'Only people with access to the linked work':'Only me for now'}</option></>)}
   {m.fields.visibility==='unit'?select('unit','Committee',<><option value="">Choose a committee</option>{r.managedUnits.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</>):null}
   {m.fields.visibility==='core'?<label className="mcal-check"><input id="event-coreSafe" type="checkbox" disabled={m.locked} checked={m.fields.coreSafe==='yes'} onChange={ev=>m.change({...m.fields,coreSafe:ev.target.checked?'yes':''})}/><span>I checked that this is fine for everyone to see, with nothing private from Finance, feedback or mentoring.</span></label>:null}
   {field('location','Location','text',1000,'People can see this, but it does not reserve a room.')}
   <div className="form-field"><label htmlFor="event-description">Description <span className="mcal-muted">Optional</span></label><textarea placeholder="Example: Agenda, what to bring, and who to look for" id="event-description" rows={3} maxLength={4000} disabled={m.locked} value={m.fields.description} onChange={ev=>m.change({...m.fields,description:ev.target.value})}/></div>
   {e?select('state','Status',<><option value="confirmed">Confirmed</option><option value="cancelled">Cancelled (hidden from the calendar)</option></>):null}
   {e?field('reason','Why are you changing this?','text',2000,'This is kept in the event history.'):null}
  </form>
 </Sheet>
}
