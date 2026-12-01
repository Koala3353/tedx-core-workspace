import {addDays,calendarDay,eventDay,manilaDay,windowFor,type Scale} from './dates'
export const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i
export type TimelineView='list'|'calendar'|'gantt'
/**
 * The List window. 'next30' (default): the anchor day plus 29 more. 'week': Monday to Sunday around the anchor.
 * 'event': the anchor to event day. 'month': the anchor's month (older links with ?scale=month). 'custom': anchor to `to`.
 */
export type TimelineRange='next30'|'week'|'event'|'month'|'custom'
export type TimelineQuery={anchor:string;scale:Scale;view:TimelineView;units:string[];owner:string;phase:string;type:''|'task'|'deliverable'|'contribution';blocked:boolean;overdue:boolean;includeUnscheduled:boolean;page:number
 /** Absent on older callers; parse always sets them. */
 range?:TimelineRange;to?:string
 /** The viewer chose "All committees", so the page does not narrow to their own committee. */
 allUnits?:boolean}
const ranges:TimelineRange[]=['next30','week','event','month','custom']
export function parseTimelineQuery(search:string,today=manilaDay(new Date().toISOString())):TimelineQuery{
 const p=new URLSearchParams(search);let anchor=today
 try{if(p.get('date'))anchor=calendarDay(p.get('date')!)}catch{/* Retain Manila today for malformed dates. */}
 const page=Number(p.get('page')??1),type=p.get('type'),phase=p.get('phase')??''
 const scale:Scale=p.get('scale')==='week'?'week':'month'
 // Older links only carry ?scale=; they keep their week or month window.
 const asked=p.get('range') as TimelineRange|null
 const range:TimelineRange=asked&&ranges.includes(asked)?asked:p.has('scale')?scale==='week'?'week':'month':'next30'
 let to=''
 try{if(range==='custom'&&p.get('to'))to=calendarDay(p.get('to')!)}catch{/* A malformed end falls back to 30 days. */}
 return{anchor,scale:range==='week'?'week':range==='month'?'month':scale,view:p.get('view')==='calendar'||p.get('view')==='gantt'?p.get('view') as TimelineView:'list',units:[...new Set(p.getAll('unit').filter(x=>uuid.test(x)))].sort().slice(0,20),owner:uuid.test(p.get('owner')??'')?p.get('owner')!:'',phase:phase.length<=80&&!Array.from(phase).some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)?phase:'',type:type==='task'||type==='deliverable'||type==='contribution'?type:'',blocked:p.get('blocked')==='1',overdue:p.get('overdue')==='1',includeUnscheduled:p.get('unscheduled')!=='0',page:Number.isSafeInteger(page)&&page>=1&&page<=10000?page:1,range,to,allUnits:p.get('units')==='all'}
}
export function timelineSearch(q:TimelineQuery):string{
 const range=q.range??(q.scale==='week'?'week':'month')
 const p=new URLSearchParams({date:q.anchor,range,view:q.view})
 if(range==='week'||range==='month')p.set('scale',q.scale)
 if(range==='custom'&&q.to)p.set('to',q.to)
 for(const unit of q.units)p.append('unit',unit)
 if(!q.units.length&&q.allUnits)p.set('units','all')
 for(const k of ['owner','phase','type']as const)if(q[k])p.set(k,q[k])
 for(const k of ['blocked','overdue']as const)if(q[k])p.set(k,'1')
 if(!q.includeUnscheduled)p.set('unscheduled','0');if(q.page>1)p.set('page',String(q.page))
 return'?'+p.toString()
}
/** First and last day the List view reads for this query. */
export function listWindow(q:TimelineQuery):{start:string;end:string}{
 const plus=(n:number)=>{try{return addDays(q.anchor,n)}catch{return q.anchor}}
 switch(q.range??(q.scale==='week'?'week':'month')){
 case 'week':return windowFor(q.anchor,'week')
 case 'month':return windowFor(q.anchor,'month')
 case 'event':return{start:q.anchor,end:eventDay>q.anchor?eventDay:plus(29)}
 case 'custom':return{start:q.anchor,end:q.to&&q.to>=q.anchor?q.to:plus(29)}
 default:return{start:q.anchor,end:plus(29)}
 }
}
