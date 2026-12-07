import {useLayoutEffect,useRef,useState,type MouseEvent} from 'react'
import {Link,useNavigate} from 'react-router'
import {ChevronDown,ChevronLeft,ChevronRight} from 'lucide-react'
import {addDays} from './dates'
import type {Named,TimelineItem} from './api'
import {daysBetween,describe,ganttWeeks,groupByCommittee,shortDay,sortSpans,span,type Span} from './views'

const dayWidth=12,weekWidth=dayWidth*7,minBar=28

/** One bar, placed by day. Clipped only at the true range edge (square end plus an arrow); work wholly outside the weeks gets an edge marker instead of an empty row. */
function Bar({s,start,days}:{s:Span;start:string;days:number}){
 const rawFrom=daysBetween(start,s.start),rawTo=daysBetween(start,s.end)+1,full=days*dayWidth
 const tone=(s.estimated?' gantt-bar--estimated':'')+(s.item.overdue?' gantt-bar--overdue':'')
 if(rawTo<=0)return <span className={'gantt-edge gantt-edge--before'+tone} aria-hidden="true"><ChevronLeft aria-hidden="true"/>Due {shortDay(s.end)}</span>
 if(rawFrom>=days)return <span className={'gantt-edge gantt-edge--after'+tone} aria-hidden="true">{s.estimated?'Due ':'Starts '}{shortDay(s.estimated?s.end:s.start)}<ChevronRight aria-hidden="true"/></span>
 const before=rawFrom<0,after=rawTo>days,from=Math.max(0,rawFrom),to=Math.min(days,rawTo)
 const width=Math.max(minBar,(to-from)*dayWidth),left=Math.max(0,Math.min(from*dayWidth,full-width))
 const cls='gantt-bar'+tone+(before?' gantt-bar--clipped-start':'')+(after?' gantt-bar--clipped-end':'')
 return <span className={cls} aria-hidden="true" style={{left,width}}>
 {before?<ChevronLeft className="gantt-bar__more" aria-hidden="true"/>:null}
 {s.item.overdue&&width>=84?<span className="gantt-bar__tag">Overdue</span>:null}
 {after?<ChevronRight className="gantt-bar__more gantt-bar__more--end" aria-hidden="true"/>:null}
 </span>
}

/** Week-by-week gantt. One committee when `only` is set, otherwise every committee compiled into one chart. */
/** `several`, `units` and `onCommittee` are kept for callers; the committee filter now lives in the page's Filters sheet. */
export function Gantt({items,start,today,only}:{items:TimelineItem[];start:string;today:string;only:Named|null;several?:boolean;units?:Named[];onCommittee?:(id:string)=>void}){
 const[collapsed,setCollapsed]=useState<Set<string>>(()=>new Set())
 const[edges,setEdges]=useState({left:false,right:false})
 const scroller=useRef<HTMLDivElement>(null),frame=useRef(0)
 const navigate=useNavigate()
 const days=ganttWeeks*7,end=addDays(start,days-1)
 const weeks=Array.from({length:ganttWeeks},(_,n)=>addDays(start,n*7))
 const spans=items.map(i=>span(i)).filter((s):s is Span=>s!==null)
 const groups=groupByCommittee(spans,only)
 const todayOffset=daysBetween(start,today),showToday=todayOffset>=0&&todayOffset<days
 const toggle=(key:string)=>setCollapsed(c=>{const n=new Set(c);if(n.has(key))n.delete(key);else n.add(key);return n})
 const byWeek=new Map<string,Span[]>()
 for(const s of sortSpans(spans)){if(s.end>end||s.end<start)continue;const w=weeks.filter(x=>x<=s.end).pop()??weeks[0];byWeek.set(w,[...(byWeek.get(w)??[]),s])}
 const later=spans.filter(s=>s.end>end).length,earlier=spans.filter(s=>s.end<start).length
 const measure=()=>{const el=scroller.current;if(!el)return;const left=el.scrollLeft>1,right=el.scrollLeft+el.clientWidth<el.scrollWidth-1;setEdges(e=>e.left===left&&e.right===right?e:{left,right})}
 const onScroll=()=>{cancelAnimationFrame(frame.current);frame.current=requestAnimationFrame(measure)}
 // Open on today's week with one week of context before it. Only when the weeks change, so refreshes don't move the reader.
 useLayoutEffect(()=>{const el=scroller.current;if(!el)return;el.scrollLeft=showToday?Math.max(0,(Math.floor(todayOffset/7)-1)*weekWidth):0;measure()
 const ro=new ResizeObserver(measure);ro.observe(el);return()=>{ro.disconnect();cancelAnimationFrame(frame.current)}
 },[start,spans.length>0])
 // A tap anywhere on a row opens the item; the title link is the keyboard and screen reader path.
 const openRow=(e:MouseEvent,href:string)=>{if((e.target as HTMLElement).closest('a,button'))return;if(globalThis.getSelection?.()?.toString())return;void navigate(href)}
 const nowWeek=(w:string)=>showToday&&today>=w&&today<=addDays(w,6)
 return <section className="gantt" aria-label={(only?only.name:'All committees')+', chart by week'}>
 <div className="gantt-toolbar">
 <p className="gantt-legend"><span className="gantt-legend__i"><span className="gantt-key gantt-key--planned" aria-hidden="true"/>Planned start to due date</span><span className="gantt-legend__i"><span className="gantt-key gantt-key--estimated" aria-hidden="true"/>No start date: the week before it's due</span><span className="gantt-legend__i"><span className="gantt-key gantt-key--overdue" aria-hidden="true"/>Overdue</span>{showToday?<span className="gantt-legend__i"><span className="gantt-key gantt-key--today" aria-hidden="true"/>Today</span>:null}<span className="gantt-legend__i"><ChevronRight className="gantt-key-ic" aria-hidden="true"/>Continues outside these weeks</span></p>
 {groups.length>1?<div className="gantt-toolbar__actions"><button type="button" className="button button--quiet button--sm" onClick={()=>setCollapsed(new Set())}>Expand all</button><button type="button" className="button button--quiet button--sm" onClick={()=>setCollapsed(new Set(groups.map(g=>g.key)))}>Collapse all</button></div>:null}
 </div>
 {spans.length===0?<p className="gantt-none">Nothing with a due date falls in these weeks.</p>:<>
 <div className="gantt-frame" data-left={edges.left||undefined} data-right={edges.right||undefined}>
 <div className="gantt-scroll" ref={scroller} onScroll={onScroll} role="region" aria-label="Chart by week. Scroll sideways to see more weeks." tabIndex={0}>
 <table className="gantt-table" style={{width:`calc(var(--gantt-name-w) + ${days*dayWidth}px)`}}>
 <caption className="visually-hidden">{(only?only.name:'All committees')+', weeks of '+shortDay(start)+' to '+shortDay(end)+'. Each row is a work item; the bar runs from planned start to due date.'}</caption>
 <colgroup><col className="gantt-col-name"/><col span={ganttWeeks} style={{width:weekWidth}}/></colgroup>
 <thead><tr><th scope="col" className="gantt-name">Work item</th>{weeks.map(w=>{const now=nowWeek(w);return <th scope="col" key={w} className={'gantt-week'+(now?' gantt-week--now':'')} aria-current={now?'date':undefined}><span className="visually-hidden">Week of </span><span className="gantt-week__label">{shortDay(w)}</span>{now?<><span className="visually-hidden">, this week</span><span className="gantt-week__today" aria-hidden="true" style={{left:(todayOffset%7)*dayWidth+dayWidth/2}}/></>:null}</th>})}</tr></thead>
 {groups.map(g=>{const open=!collapsed.has(g.key);return <tbody key={g.key}>
 <tr className="gantt-group"><th scope="rowgroup" colSpan={ganttWeeks+1}><button type="button" className="gantt-group__toggle" aria-expanded={open} onClick={()=>toggle(g.key)}><span className="gantt-chevron" aria-hidden="true"><ChevronDown/></span><span className="gantt-group__name">{g.name}</span><span className="gantt-count">{g.spans.length} {g.spans.length===1?'item':'items'}</span></button></th></tr>
 {open?g.spans.map(s=><tr key={s.item.id} className={'gantt-row'+(s.item.overdue?' gantt-row--overdue':'')} onClick={e=>openRow(e,s.item.href)}>
 <th scope="row" className="gantt-name"><Link className="gantt-name__link" to={s.item.href} title={s.item.title} aria-label={describe(s)}><span className="gantt-name__title">{s.item.title}</span><span className="gantt-name__meta">{s.estimated?'Due '+shortDay(s.end):shortDay(s.start)+' to '+shortDay(s.end)}{s.item.overdue?<b className="gantt-name__late">Overdue</b>:null}</span></Link></th>
 <td colSpan={ganttWeeks} className="gantt-track-cell"><div className="gantt-track" style={{width:days*dayWidth,backgroundSize:`${weekWidth}px 100%`}}>
 {showToday?<div className="gantt-today" aria-hidden="true" style={{left:todayOffset*dayWidth+dayWidth/2}}/>:null}
 <Bar s={s} start={start} days={days}/>
 </div></td></tr>):null}
 </tbody>})}
 </table></div></div>
 {later||earlier?<p className="gantt-note">{[earlier?`${earlier} ${earlier===1?'item was':'items were'} due before ${shortDay(start)}, marked at the left edge.`:'',later?`${later} ${later===1?'item is':'items are'} due after ${shortDay(end)}, marked at the right edge.`:''].filter(Boolean).join(' ')}</p>:null}
 <div className="gantt-mobile">{[...byWeek].map(([w,list])=><section key={w} aria-label={'Due in the week of '+shortDay(w)}><h3>Week of {shortDay(w)}{nowWeek(w)?' (this week)':''}</h3><ul className="gantt-mobile__list">{list.map(s=><li key={s.item.id} className={s.item.overdue?'is-overdue':undefined}><Link to={s.item.href} aria-label={describe(s)}>{s.item.title}</Link><span>{s.committee} · {s.estimated?'Due '+shortDay(s.end):shortDay(s.start)+' to '+shortDay(s.end)}{s.item.overdue?' · Overdue':''}</span></li>)}</ul></section>)}
 {later?<p>{later} {later===1?'item is':'items are'} due after {shortDay(end)}. Move to the next month to see {later===1?'it':'them'} by week.</p>:null}
 {earlier?<p>{earlier} {earlier===1?'item was':'items were'} due before {shortDay(start)}. Move to an earlier month to see {earlier===1?'it':'them'} by week.</p>:null}</div>
 </>}
 </section>
}
