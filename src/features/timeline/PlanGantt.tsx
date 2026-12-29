import {useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent as ReactPointerEvent,type ReactNode} from 'react'
import {Link,useNavigate} from 'react-router'
import {CalendarClock,ChevronDown,ExternalLink,Lock,Pencil,Plus,Undo2} from 'lucide-react'
import {Button,Sheet,SheetActions,dismissToast,toast} from '../../components/stage'
import type {TaskOptions} from '../tasks/api'
import type {Named} from './api'
import {addDays,windowFor} from './dates'
import {daysBetween,shortDay} from './views'
import {applyPlanPatch,editableFields,inverse,statusLabel,taskStatuses,type PlanDeps,type PlanPatch,type PlanRow} from './planOps'

/** Planning chart scale: one day is 9px, so a week column is 63px, like a narrow sheet column. */
const dayW=9,weekW=dayW*7
type Col='title'|'start'|'end'|'status'|'owner'|'progress'|'notes'|'chart'
const colNames:Record<Col,string>={title:'Task / activity',start:'Start',end:'End',status:'Status',owner:'Point person',progress:'Progress',notes:'Notes',chart:'Weeks'}
/** Columns that stay put while the weeks scroll (when the chart is wide enough to keep them and still show weeks). */
const frozenCols:Col[]=['title','start','end','status']
type Override={patch:PlanPatch;version:number}
type Drag={id:string;mode:'move'|'start'|'end'|'create';x0:number;from:string;to:string;anchor:string;estimated:boolean}
type Preview={id:string;start:string;end:string}
type Undo={id:string;title:string;patch:PlanPatch}

/** Eight committee colours that read on both themes (see --cm-* in timeline.css). Fixed by committee order, so a committee keeps its colour everywhere. */
export function committeeTone(units:Named[],id:string|null|undefined){if(!id)return 0;const i=[...units].sort((a,b)=>a.name.localeCompare(b.name)).findIndex(u=>u.id===id);return i<0?0:i%8+1}

const clampDay=(day:string,min:string,max:string)=>day<min?min:day>max?max:day
const progressText=(p:number|null)=>p===null?'Not set':p+'%'
/** The Monday on or before a day, so week columns line up with the calendar week everyone uses. */
const mondayOf=(day:string)=>{try{return windowFor(day,'week').start}catch{return day}}
export function describeDates(start:string|null,end:string|null){return start&&end?(start===end?shortDay(end):shortDay(start)+' to '+shortDay(end)):end?'Ends '+shortDay(end):'No dates'}

// Edit mode survives a filter or committee change (the chart reloads), for the rest of this browser session.
const editingKey='plan:editing'
const readEditing=()=>{try{return sessionStorage.getItem(editingKey)==='1'}catch{return false}}
const writeEditing=(on:boolean)=>{try{if(on)sessionStorage.setItem(editingKey,'1');else sessionStorage.removeItem(editingKey)}catch{/* Private mode: not remembered. */}}

function merged(row:PlanRow,o:Override|undefined,people:Map<string,string>):PlanRow{
 if(!o||o.version<row.version)return row
 const p=o.patch,start=p.start!==undefined?p.start:row.plannedStartOn,due=p.due!==undefined?p.due:row.dueOn
 return{...row,version:o.version,plannedStartOn:start,dueOn:due,endOn:due??row.endOn,title:p.title?.trim()||row.title,owner:p.ownerId?{id:p.ownerId,name:people.get(p.ownerId)??row.owner.name}:row.owner,status:p.status??row.status,notes:p.notes!==undefined?p.notes:row.notes,progress:p.progress!==undefined?p.progress:row.progress}
}

/** Bar extent: planned start to end date. No start: the week before the end date, drawn striped. */
function extent(row:PlanRow):{start:string;end:string;estimated:boolean}|null{
 const end=row.dueOn??row.endOn
 if(!end)return null
 if(row.plannedStartOn)return{start:row.plannedStartOn,end,estimated:false}
 return{start:addDays(end,-6),end,estimated:true}
}
const naturalOrder=(a:PlanRow,b:PlanRow)=>(a.primaryUnit?.name??'~').localeCompare(b.primaryUnit?.name??'~')||((a.plannedStartOn??a.dueOn??'9999')).localeCompare(b.plannedStartOn??b.dueOn??'9999')||a.title.localeCompare(b.title)

/**
 * The planning chart: a sheet-style grid (Task, Start, End, Status, and on request Point person, Progress, Notes)
 * with the term's weeks to the right. Task to Status stay in view while the weeks scroll. Read-only for everyone;
 * people who can plan get "Edit plan": drag bars, drag ends, drag across the weeks of an undated row, edit cells
 * in place, add rows, undo. Every change saves on its own with the existing commands (see planOps) and says so.
 * While editing, rows keep their place, so a row you just moved never jumps away from the pointer.
 */
export function PlanGantt({rows,term,today,canEdit,deps,units,scope,committee,planReady,onRefresh}:{rows:PlanRow[];term:{start:string;end:string};today:string;canEdit:boolean;deps:PlanDeps;units:Named[];scope:'committee'|'all';committee:Named|null;planReady:boolean;onRefresh:()=>void}){
 const navigate=useNavigate()
 const[editing,setEditingState]=useState(()=>canEdit&&readEditing())
 const[details,setDetails]=useState(()=>{try{return localStorage.getItem('plan:details')==='1'}catch{return false}})
 const[overrides,setOverrides]=useState<Map<string,Override>>(()=>new Map())
 const[saving,setSaving]=useState(0),[status,setStatus]=useState('')
 const[active,setActive]=useState<{r:number;c:number}>({r:0,c:0})
 const[cellEdit,setCellEdit]=useState<{id:string;col:Col}|null>(null),[draft,setDraft]=useState('')
 const[drag,setDragState]=useState<Drag|null>(null),[preview,setPreviewState]=useState<Preview|null>(null)
 const[undos,setUndos]=useState<Undo[]>([])
 const[options,setOptions]=useState<TaskOptions|null>(null)
 const[adding,setAdding]=useState(false),[newTitle,setNewTitle]=useState(''),[newUnit,setNewUnit]=useState('')
 const[locked,setLocked]=useState<Set<string>>(()=>new Set())
 const[collapsed,setCollapsed]=useState<Set<string>>(()=>new Set())
 const[order,setOrder]=useState<string[]|null>(null)
 const[freeze,setFreeze]=useState(true)
 const lastToast=useRef(0),undoRef=useRef<Undo[]>([])
 // Pointer handlers read these, not state: a quick drag can end before React has drawn the drag's first frame.
 const dragRef=useRef<Drag|null>(null),previewRef=useRef<Preview|null>(null)
 const setDrag=(d:Drag|null)=>{dragRef.current=d;setDragState(d)}
 const setPreview=(p:Preview|null)=>{previewRef.current=p;setPreviewState(p)}
 useEffect(()=>{undoRef.current=undos},[undos])
 const scroller=useRef<HTMLDivElement>(null),grid=useRef<HTMLTableElement>(null),keyTimer=useRef(0),committing=useRef(false)
 // Weeks run Monday to Sunday, from the Monday on or before the term starts.
 const origin=mondayOf(term.start)
 const days=daysBetween(origin,term.end)+1,weeks=Math.ceil(days/7)
 const weekStarts=useMemo(()=>Array.from({length:weeks},(_,n)=>addDays(origin,n*7)),[origin,weeks])
 const people=useMemo(()=>new Map((options?.members??[]).map(m=>[m.id,m.name])),[options])
 const todayOffset=daysBetween(origin,today),showToday=today>=term.start&&today<=term.end
 const setEditing=(on:boolean)=>{setEditingState(on);writeEditing(on)}

 // Server rows win once they have caught up with a saved change.
 const shown=useMemo(()=>{
  const list=rows.map(r=>merged(r,overrides.get(r.id),people)).map(r=>locked.has(r.id)?{...r,canPlan:false}:r).sort(naturalOrder)
  if(!order)return list
  // While editing: the order from when editing started; new rows go to the end of their committee.
  const at=new Map(order.map((id,i)=>[id,i]))
  return list.map((r,i)=>({r,k:at.get(r.id)??order.length+i})).sort((a,b)=>(a.r.primaryUnit?.name??'~').localeCompare(b.r.primaryUnit?.name??'~')||a.k-b.k).map(x=>x.r)
 },[rows,overrides,people,locked,order])
 useEffect(()=>{setOverrides(m=>{let changed=false;const next=new Map(m);for(const r of rows){const o=next.get(r.id);if(o&&r.version>=o.version){next.delete(r.id);changed=true}}return changed?next:m})},[rows])
 // Start editing (or arrive already editing): remember the current order.
 useEffect(()=>{if(editing&&!order&&rows.length)setOrder([...rows].sort(naturalOrder).map(r=>r.id));if(!editing&&order)setOrder(null)},[editing,order,rows])
 const cols:Col[]=['title','start','end','status',...(details?['owner','progress','notes'] as Col[]:[]),'chart']
 const groups=useMemo(()=>{const g:{key:string;name:string;tone:number;rows:PlanRow[]}[]=[];for(const r of shown){const key=r.primaryUnit?.id??'none';let last=g.find(x=>x.key===key);if(!last){last={key,name:r.primaryUnit?.name??'No committee',tone:committeeTone(units,r.primaryUnit?.id),rows:[]};g.push(last)}last.rows.push(r)}return g},[shown,units])
 const open=(key:string)=>scope==='committee'||!collapsed.has(key)
 const flat=groups.flatMap(g=>open(g.key)?g.rows:[])
 const safeActive={r:Math.min(active.r,Math.max(0,flat.length-1)),c:Math.min(active.c,cols.length-1)}

 // Keep Task to Status in view only when there is room left for at least four weeks beside them.
 // Each frozen column sticks at the measured width of the ones before it (the browser rounds column widths).
 const[offsets,setOffsets]=useState<Record<string,number>>({})
 useLayoutEffect(()=>{const el=scroller.current;if(!el)return
  const check=()=>{setFreeze(el.clientWidth>=(details?880:640));let x=0;const next:Record<string,number>={};for(const c of frozenCols){next[c]=x;x+=grid.current?.querySelector<HTMLElement>('thead .plan-c--'+c)?.offsetWidth??0}setOffsets(o=>frozenCols.every(c=>o[c]===next[c])?o:next)}
  check();if(typeof ResizeObserver==='undefined')return;const o=new ResizeObserver(check);o.observe(el);if(grid.current)o.observe(grid.current);return()=>o.disconnect()},[details])
 const isFrozen=(c:Col)=>c==='title'||(freeze&&frozenCols.includes(c))
 const lastFrozen:Col=freeze?'status':'title'

 // Load people for the Point person column once editing starts.
 useEffect(()=>{if(!editing||options||!deps.tasks?.options)return;let live=true;void deps.tasks.options(deps.termId).then(o=>{if(live)setOptions(o)},()=>{});return()=>{live=false}},[editing,options,deps.tasks,deps.termId])
 // Open on this week with one week of context, to the right of the columns that stay put.
 const jumpToday=()=>{const el=scroller.current,head=grid.current?.querySelector<HTMLElement>('[data-week-now]'),edge=grid.current?.querySelector<HTMLElement>('thead [data-last-frozen]');if(!el||!head)return;const fixed=edge?edge.getBoundingClientRect().right-el.getBoundingClientRect().left:0;el.scrollLeft=Math.max(0,el.scrollLeft+head.getBoundingClientRect().left-el.getBoundingClientRect().left-fixed-weekW)}
 const measured=Object.keys(offsets).length>0
 // Once the frozen columns are measured (before that, the jump would land in the wrong week).
 useLayoutEffect(()=>{if(measured)jumpToday()},[term.start,details,freeze,measured])

 const tone=(r:PlanRow)=>committeeTone(units,r.primaryUnit?.id)

 async function commit(row:PlanRow,patch:PlanPatch,label:string,record=true){
  const before=inverse(row,patch)
  const optimistic:Override={patch:{...overrides.get(row.id)?.patch,...patch},version:row.version}
  setOverrides(m=>new Map(m).set(row.id,optimistic))
  setSaving(n=>n+1);setStatus('Saving')
  const result=await applyPlanPatch(deps,row,patch)
  setSaving(n=>n-1)
  if(result.ok){
   setOverrides(m=>new Map(m).set(row.id,{patch:optimistic.patch,version:result.value.version}))
   setStatus('All changes saved')
   // One toast at a time, and only the newest change offers Undo there (the toolbar Undo walks further back).
   dismissToast(lastToast.current)
   if(record){const entry={id:row.id,title:row.title,patch:before};setUndos(u=>[...u.slice(-19),entry]);lastToast.current=toast(label,{action:{label:'Undo',run:()=>void undoOne(entry)}})}
   else lastToast.current=toast(label)
   onRefresh();return true
  }
  setOverrides(m=>{const n=new Map(m);n.delete(row.id);return n})
  setStatus('Not saved')
  if(result.error.kind==='permission_denied')setLocked(s=>new Set(s).add(row.id))
  toast(result.error.kind==='stale_version'||result.error.kind==='conflict'?`Someone else changed "${row.title}" just now. The chart now shows their version. Try your change again.`:result.error.message,{tone:'error'})
  onRefresh();return false
 }
 async function undoOne(entry:Undo){
  const row=shown.find(r=>r.id===entry.id)??rows.find(r=>r.id===entry.id)
  if(!row||!undoRef.current.includes(entry))return
  undoRef.current=undoRef.current.filter(x=>x!==entry)
  setUndos(u=>u.filter(x=>x!==entry))
  await commit(row,entry.patch,`Undid the change to "${entry.title}"`,false)
 }
 const undoLast=()=>{const last=undos[undos.length-1];if(last)void undoOne(last)}

 function datesPatch(row:PlanRow,d:Drag,start:string,end:string):PlanPatch{
  // Moving a row that has no start date only moves its end date; it stays "start not set".
  if(d.mode==='move'&&d.estimated)return end!==row.dueOn?{due:end}:{}
  const p:PlanPatch={};if(start!==row.plannedStartOn&&!(d.estimated&&d.mode==='end'))p.start=start;if(end!==row.dueOn)p.due=end;return p
 }

 // Pointer: drag a bar (move), its ends (dates), or across the weeks of an undated row (create).
 function dayAt(e:ReactPointerEvent,track:HTMLElement){const x=e.clientX-track.getBoundingClientRect().left;return clampDay(addDays(origin,Math.max(0,Math.min(days-1,Math.floor(x/dayW)))),term.start,term.end)}
 const weekOf=(d:string)=>clampDay(mondayOf(d),term.start,term.end)
 const capture=(e:ReactPointerEvent<HTMLDivElement>)=>{try{e.currentTarget.setPointerCapture(e.pointerId)}catch{/* Synthetic or finished pointer: the drag still works while the pointer stays on the row. */}}
 function onTrackDown(e:ReactPointerEvent<HTMLDivElement>,row:PlanRow){
  if(!editing||e.button!==0)return
  const can=editableFields(row),handle=(e.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle as Drag['mode']|undefined
  const ext=extent(row)
  if(handle&&ext&&(can.dates||(handle==='end'&&can.due&&!!row.dueOn))){e.preventDefault();capture(e);setDrag({id:row.id,mode:handle,x0:e.clientX,from:ext.start,to:ext.end,anchor:ext.start,estimated:ext.estimated});setPreview({id:row.id,start:ext.start,end:ext.end});return}
  if(!ext&&can.dates){e.preventDefault();capture(e);const w=weekOf(dayAt(e,e.currentTarget));const end=clampDay(addDays(mondayOf(w),6),term.start,term.end);setDrag({id:row.id,mode:'create',x0:e.clientX,from:w,to:end,anchor:w,estimated:false});setPreview({id:row.id,start:w,end})}
 }
 function onTrackMove(e:ReactPointerEvent<HTMLDivElement>){
  const d=dragRef.current;if(!d)return
  const delta=Math.round((e.clientX-d.x0)/dayW)
  let start=d.from,end=d.to
  if(d.mode==='move'){const len=daysBetween(d.from,d.to);start=clampDay(addDays(d.from,delta),term.start,addDays(term.end,-len));end=addDays(start,len)}
  else if(d.mode==='start'){start=clampDay(addDays(d.from,delta),term.start,d.to)}
  else if(d.mode==='end'){end=clampDay(addDays(d.to,delta),d.from,term.end)}
  else{const w=weekOf(dayAt(e,e.currentTarget));start=w<d.anchor?w:d.anchor;end=clampDay(addDays(mondayOf(w<d.anchor?d.anchor:w),6),term.start,term.end)}
  const p=previewRef.current
  if(!p||p.start!==start||p.end!==end)setPreview({id:d.id,start,end})
 }
 function onTrackUp(){
  const d=dragRef.current,p=previewRef.current
  if(!d)return
  setDrag(null);setPreview(null)
  const row=flat.find(r=>r.id===d.id)
  if(!row||!p)return
  const patch=d.mode==='create'?{start:p.start,due:p.end}:datesPatch(row,d,p.start,p.end)
  if(Object.keys(patch).length)void commit(row,patch,`${row.title}: ${describeDates(patch.start!==undefined?patch.start:row.plannedStartOn,patch.due!==undefined?patch.due:row.dueOn)}`)
 }

 // Cell editing.
 function valueOf(row:PlanRow,col:Col){switch(col){case 'title':return row.title;case 'notes':return row.notes??'';case 'owner':return row.owner.id;case 'start':return row.plannedStartOn??'';case 'end':return row.dueOn??'';case 'status':return row.status;case 'progress':return row.progress===null?'':String(row.progress);default:return''}}
 function canEditCell(row:PlanRow,col:Col){const f=editableFields(row);return editing&&(col==='title'?f.title:col==='notes'?f.notes&&planReady:col==='owner'?f.owner:col==='start'?f.start:col==='end'?f.due:col==='status'?f.status:col==='progress'?f.progress&&planReady:false)}
 function startEdit(row:PlanRow,col:Col){if(!canEditCell(row,col))return;setCellEdit({id:row.id,col});setDraft(valueOf(row,col));committing.current=false}
 function finishEdit(save:boolean){
  if(!cellEdit||committing.current)return
  committing.current=true
  const row=flat.find(r=>r.id===cellEdit.id),col=cellEdit.col
  setCellEdit(null)
  requestAnimationFrame(()=>grid.current?.querySelector<HTMLElement>('[data-active="true"]')?.focus())
  if(!save||!row||draft===valueOf(row,col))return
  const v=draft.trim()
  let patch:PlanPatch|null=null
  if(col==='title'){if(!v){toast('Nothing was changed, because a row needs a name.',{tone:'error'});return}patch={title:v}}
  else if(col==='notes')patch={notes:v?v.slice(0,500):null}
  else if(col==='owner'&&v)patch={ownerId:v}
  else if(col==='status')patch={status:v}
  else if(col==='progress'){const n=v===''?null:Math.round(Number(v));if(n!==null&&(!Number.isFinite(n)||n<0||n>100)){toast('Progress is a number from 0 to 100.',{tone:'error'});return}patch={progress:n}}
  else if(col==='start'){if(v&&row.dueOn&&v>row.dueOn){toast('The start date has to be on or before the end date.',{tone:'error'});return}patch={start:v||null}}
  else if(col==='end'){if(!v){toast('Keep an end date. To take it off the chart, open the item.',{tone:'error'});return}if(row.plannedStartOn&&v<row.plannedStartOn){toast('The end date has to be on or after the start date.',{tone:'error'});return}patch={due:v}}
  if(patch)void commit(row,patch,`${row.title}: ${colNames[col].toLowerCase()} saved`)
 }

 // Keyboard: arrows move between cells, Enter edits, Shift+arrows move a bar a day (Alt: change its end), Ctrl/Cmd+Z undoes.
 const keyMove=useRef<{id:string;start:string;end:string}|null>(null)
 function flushKeyMove(){window.clearTimeout(keyTimer.current);const k=keyMove.current;keyMove.current=null;setPreview(null);if(!k)return;const row=flat.find(r=>r.id===k.id);if(!row)return;const patch=row.plannedStartOn||!row.dueOn?{...(k.start!==row.plannedStartOn?{start:k.start}:{}),...(k.end!==row.dueOn?{due:k.end}:{})}:(k.end!==row.dueOn?{due:k.end}:{});if(Object.keys(patch).length)void commit(row,patch,`${row.title}: ${describeDates(k.start,k.end)}`)}
 function onGridKey(e:KeyboardEvent<HTMLTableElement>){
  // Typing in the "Add row" form or a group toggle is not grid navigation.
  if(cellEdit||(e.target as HTMLElement).closest('.plan-add, .plan-group'))return
  const row=flat[safeActive.r],col=cols[safeActive.c]
  if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='z'&&editing){e.preventDefault();undoLast();return}
  if(row&&col==='chart'&&editing&&e.shiftKey&&(e.key==='ArrowLeft'||e.key==='ArrowRight')){
   e.preventDefault();const ext=extent(row);if(!ext||!editableFields(row).dates)return
   const step=e.key==='ArrowLeft'?-1:1,cur=keyMove.current?.id===row.id?keyMove.current:{id:row.id,start:ext.start,end:ext.end}
   const next=e.altKey?{...cur,end:clampDay(addDays(cur.end,step),cur.start,term.end)}:(()=>{const len=daysBetween(cur.start,cur.end),s=clampDay(addDays(cur.start,step),term.start,addDays(term.end,-len));return{...cur,start:s,end:addDays(s,len)}})()
   keyMove.current=next;setPreview(next);window.clearTimeout(keyTimer.current);keyTimer.current=window.setTimeout(flushKeyMove,800);return
  }
  let{r,c}=safeActive
  switch(e.key){
   case 'ArrowDown':r=Math.min(flat.length-1,r+1);break
   case 'ArrowUp':r=Math.max(0,r-1);break
   case 'ArrowRight':c=Math.min(cols.length-1,c+1);break
   case 'ArrowLeft':c=Math.max(0,c-1);break
   case 'Home':c=0;if(e.ctrlKey)r=0;break
   case 'End':c=cols.length-1;if(e.ctrlKey)r=flat.length-1;break
   case 'Enter':case 'F2':
    if(!row)return;e.preventDefault()
    if(keyMove.current){flushKeyMove();return}
    if(editing&&col!=='chart'){startEdit(row,col);return}
    if(!editing||e.ctrlKey||e.metaKey)void navigate(row.href)
    return
   default:return
  }
  e.preventDefault();if(keyMove.current)flushKeyMove();setActive({r,c})
  requestAnimationFrame(()=>grid.current?.querySelector<HTMLElement>(`[data-cell="${r}:${c}"]`)?.focus())
 }

 async function addRow(){
  const title=newTitle.trim()
  if(!title){toast('Give the new row a name first.',{tone:'error'});return false}
  if(!deps.tasks?.execute)return false
  const lead=scope==='committee'&&committee?committee.id:newUnit||null
  const r=await deps.tasks.execute({command:'create',termId:deps.termId,data:{title,summary:'',body:'',leadUnitId:lead,dueOn:null,dueAt:null,classification:'ordinary',taskType:'ordinary',assigneeId:options?.actorId??null,assignedUnitId:lead,collaborators:[],checklist:[],reason:'Created'}},crypto.randomUUID())
  if(!r.ok){toast(r.error.message,{tone:'error'});return false}
  setNewTitle('');setStatus('All changes saved')
  toast(`Added "${title}". Drag across the weeks in its row to set its dates.`)
  onRefresh();return true
 }

 const manageUnits=(options?.units??[]).filter(u=>u.canManage)
 const editorCount=flat.filter(r=>r.canPlan).length

 function cellContent(row:PlanRow,col:Col,ri:number):ReactNode{
  if(cellEdit?.id===row.id&&cellEdit.col===col){
   const common={autoFocus:true,'aria-label':colNames[col]+' for '+row.title,onKeyDown:(e:KeyboardEvent)=>{if(e.key==='Enter'){e.preventDefault();finishEdit(true)}else if(e.key==='Escape'){e.preventDefault();e.stopPropagation();finishEdit(false)}},onBlur:()=>finishEdit(true)}
   if(col==='owner')return <select {...common} className="plan-input" value={draft} onChange={e=>setDraft(e.target.value)}>{!options?<option value={draft}>Loading people</option>:null}{(options?.members??[]).some(m=>m.id===draft)?null:<option value={draft}>{row.owner.name}</option>}{(options?.members??[]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>
   if(col==='status')return <select {...common} className="plan-input" value={draft} onChange={e=>setDraft(e.target.value)}>{taskStatuses.map(s=><option key={s} value={s}>{statusLabel[s]}</option>)}</select>
   if(col==='start'||col==='end')return <input {...common} className="plan-input" type="date" min={col==='end'?row.plannedStartOn??'0001-01-01':'0001-01-01'} max={col==='start'?row.dueOn??'9999-12-31':'9999-12-31'} value={draft} onChange={e=>setDraft(e.target.value)}/>
   if(col==='progress')return <input placeholder="Example: 50" {...common} className="plan-input" type="number" inputMode="numeric" min={0} max={100} step={5} value={draft} onChange={e=>setDraft(e.target.value)}/>
   return <input placeholder={col==='notes'?'Example: Waiting for the venue':'Example: Book the sound check'} {...common} className="plan-input" maxLength={col==='notes'?500:240} value={draft} onChange={e=>setDraft(e.target.value)}/>
  }
  const ed=editing&&canEditCell(row,col)
  switch(col){
   case 'title':return <span className="plan-title"><span className={'plan-swatch plan-tone-'+tone(row)} aria-hidden="true" title={row.primaryUnit?.name??'No committee'}/>{editing&&!row.canPlan?<Lock className="plan-lock" aria-label="You can't change this row"/>:null}<span className="plan-clip" title={row.title}>{editing?row.title:<Link to={row.href} tabIndex={-1} className="plan-link">{row.title}</Link>}</span>{editing?<Link to={row.href} tabIndex={-1} className="plan-open" aria-label={'Open '+row.title}><ExternalLink aria-hidden="true"/></Link>:null}</span>
   case 'notes':return <span className={'plan-clip'+(row.notes?'':' plan-muted')} title={row.notes??undefined}>{row.notes??(ed?'Add a note':'')}</span>
   case 'owner':return <span className="plan-clip">{row.owner.name}</span>
   case 'start':return row.plannedStartOn?<span>{shortDay(row.plannedStartOn)}</span>:<span className="plan-muted">{ed?'Set':'Not set'}</span>
   case 'end':return row.dueOn?<span className={row.overdue?'plan-late':undefined}>{shortDay(row.dueOn)}</span>:row.dueAt?<span title="Due at a set time"><CalendarClock className="plan-ic" aria-hidden="true"/>{shortDay(row.endOn??term.start)}</span>:<span className="plan-muted">{ed?'Set':'Not set'}</span>
   case 'status':return <span className={'plan-status plan-status--'+(row.blocked?'blocked':row.overdue?'late':row.status)}>{row.overdue&&!['done','accepted','cancelled'].includes(row.status)?'Overdue':statusLabel[row.status]??row.status}</span>
   case 'progress':return <span className="plan-progress"><span className="plan-progress__n">{progressText(row.progress)}</span>{row.progress!==null?<span className="plan-progress__bar" aria-hidden="true"><span style={{width:row.progress+'%'}}/></span>:null}</span>
   case 'chart':return chartCell(row,ri)
  }
 }

 function chartCell(row:PlanRow,ri:number){
  const p=preview?.id===row.id?preview:null,ext=p?{start:p.start,end:p.end,estimated:false}:extent(row)
  const f=editableFields(row),can=editing&&f.dates,canEnd=editing&&f.due&&!!row.dueOn
  let bar:ReactNode=null
  if(ext){
   const from=Math.max(0,daysBetween(origin,ext.start)),to=Math.min(days,daysBetween(origin,ext.end)+1)
   if(to<=0||from>=days)bar=<span className={'plan-edge plan-edge--'+(to<=0?'before':'after')}>{to<=0?'Before the term':'After the term'}</span>
   else bar=<span className={'plan-bar plan-tone-'+tone(row)+(ext.estimated?' plan-bar--estimated':'')+(row.overdue&&!p?' plan-bar--late':'')+(p?' plan-bar--live':'')} style={{left:from*dayW,width:Math.max(dayW,(to-from)*dayW)}} data-handle={can?'move':undefined}
    title={p?undefined:editing&&!can&&canEnd?'Work in review or done keeps its start date, but you can still drag the end.':describeDates(ext.estimated?null:ext.start,ext.end)+(ext.estimated?', start not set':'')}>
    {can?<span className="plan-handle plan-handle--start" data-handle="start" aria-hidden="true"/>:null}{can||canEnd?<span className="plan-handle plan-handle--end" data-handle="end" aria-hidden="true"/>:null}
    {p?<span className="plan-tip" role="status">{describeDates(p.start,p.end)}</span>:null}
   </span>
  }else if(can)bar=<span className="plan-empty" style={{left:Math.max(0,Math.min(days*dayW-220,(showToday?todayOffset:0)*dayW))}} aria-hidden="true">Drag across the weeks to plan this</span>
  return <div className={'plan-track'+(can||canEnd?' plan-track--edit':'')+(can&&!ext?' plan-track--create':'')} style={{width:days*dayW,backgroundSize:`${weekW}px 100%`}}
   onPointerDown={e=>onTrackDown(e,row)} onPointerMove={onTrackMove} onPointerUp={onTrackUp} onPointerCancel={()=>{setDrag(null);setPreview(null)}}
   onClick={()=>{if(!editing)void navigate(row.href);else setActive({r:ri,c:cols.indexOf('chart')})}}>
   {showToday?<span className="plan-today" aria-hidden="true" style={{left:todayOffset*dayW+dayW/2}}/>:null}
   {bar}
  </div>
 }

 const rowLabel=(r:PlanRow)=>[r.title,r.primaryUnit?.name??'No committee',describeDates(r.plannedStartOn,r.dueOn),statusLabel[r.status]??r.status,r.progress!==null?r.progress+'% done':'',r.overdue?'overdue':''].filter(Boolean).join(', ')
 const rowIndex=new Map(flat.map((r,i)=>[r.id,i]))
 const frozenStyle=(c:Col)=>isFrozen(c)&&offsets[c]!==undefined?{left:offsets[c]}:undefined
 const frozenClass=(c:Col)=>isFrozen(c)?' plan-frozen plan-frozen--'+c+(c===lastFrozen?' plan-frozen--last':''):''
 return <section className={'plan'+(editing?' plan--editing':'')+(freeze?' plan--freeze':'')+(drag?' plan--dragging':'')} aria-label={(scope==='committee'&&committee?committee.name:'All committees')+' planning chart'}>
  <div className="plan-toolbar">
   <div className="plan-toolbar__main">
    {canEdit?editing?<Button variant="secondary" onClick={()=>{flushKeyMove();setEditing(false);setCellEdit(null)}}>Done editing</Button>
     :<Button icon={<Pencil aria-hidden="true"/>} onClick={()=>{setEditing(true);setActive(a=>({...a,c:Math.min(a.c,cols.length-1)}))}}>Edit plan</Button>:null}
    {editing?<Button variant="quiet" icon={<Undo2 aria-hidden="true"/>} disabled={!undos.length||saving>0} onClick={undoLast} aria-keyshortcuts="Control+Z Meta+Z">Undo</Button>:null}
    <span className="plan-save" role="status" aria-live="polite">{saving?'Saving':status}</span>
   </div>
   <div className="plan-toolbar__side">
    {showToday?<Button variant="quiet" size="sm" onClick={jumpToday}>Go to today</Button>:null}
    <Button variant="quiet" size="sm" aria-pressed={details} onClick={()=>{setDetails(d=>{try{localStorage.setItem('plan:details',d?'0':'1')}catch{/* Private mode: not remembered. */}return !d})}}>{details?'Fewer columns':'More columns'}</Button>
   </div>
  </div>
  {editing?<div className="plan-hint" id="plan-hint">
   <p>Drag a bar to move it, or drag its ends to change the dates. On a row with no dates, drag across the weeks. Click a cell to change it.{editorCount<flat.length?' Rows with a lock are not yours to change.':''}{!planReady?' Notes and progress are not switched on yet.':''}</p>
   <details><summary>Keyboard</summary><p>Arrow keys move between cells and Enter edits one. In the Weeks column, Shift and an arrow key moves a bar a day; Shift, Alt and an arrow key changes its end. Ctrl or Cmd and Z undoes.</p></details>
  </div>:null}
  <ul className="plan-legend" aria-label="Key">
   <li><span className="plan-key plan-key--bar" aria-hidden="true"/>Planned dates</li>
   <li><span className="plan-key plan-key--estimated" aria-hidden="true"/>Start not set (the week before the end)</li>
   <li><span className="plan-key plan-key--late" aria-hidden="true"/>Overdue</li>
   {showToday?<li><span className="plan-key plan-key--today" aria-hidden="true"/>Today</li>:null}
  </ul>
  <div className="gantt-frame plan-frame">
   <div className="gantt-scroll plan-scroll" ref={scroller}>
    <table ref={grid} className="plan-grid" role="grid" aria-label={'Planning chart, '+(scope==='committee'&&committee?committee.name:'all committees')+', '+shortDay(term.start)+' to '+shortDay(term.end)} aria-describedby={editing?'plan-hint':undefined} aria-rowcount={flat.length+1} aria-colcount={cols.length} onKeyDown={onGridKey}>
     <colgroup>{cols.map(c=>c==='chart'?<col key={c} style={{width:days*dayW}}/>:<col key={c} className={'plan-col--'+c}/>)}</colgroup>
     <thead><tr role="row">{cols.map(c=>c==='chart'?<th key={c} role="columnheader" className="plan-weeks"><div className="plan-weeks__row" style={{width:days*dayW}}>{weekStarts.map((w,n)=>{const now=showToday&&today>=w&&today<=addDays(w,6);return <span key={w} className={'plan-week'+(now?' plan-week--now':'')} style={{width:weekW}} data-week-now={now||undefined}><small>{shortDay(w)}</small><b><span className="plan-week__long">Week </span><span className="plan-week__short" aria-hidden="true">W</span>{n+1}</b></span>})}</div></th>
      :<th key={c} role="columnheader" scope="col" data-last-frozen={c===lastFrozen||undefined} style={frozenStyle(c)} className={'plan-c plan-c--'+c+frozenClass(c)}>{colNames[c]}</th>)}</tr></thead>
     {groups.map(g=><tbody key={g.key}>
      {scope==='all'?<tr className="plan-group" role="row"><th role="rowheader" colSpan={cols.length} scope="rowgroup"><button type="button" className="plan-group__in" aria-expanded={open(g.key)} onClick={()=>setCollapsed(s=>{const n=new Set(s);if(n.has(g.key))n.delete(g.key);else n.add(g.key);return n})}><ChevronDown className="plan-group__chev" aria-hidden="true"/><span className={'plan-swatch plan-tone-'+g.tone} aria-hidden="true"/>{g.name}<span className="plan-count">{g.rows.length} {g.rows.length===1?'row':'rows'}</span></button></th></tr>:null}
      {open(g.key)?g.rows.map(row=>{const r=rowIndex.get(row.id)??0;return <tr key={row.id} role="row" aria-rowindex={r+2} aria-label={rowLabel(row)} className={'plan-row'+(row.overdue?' plan-row--late':'')+(preview?.id===row.id?' plan-row--live':'')}>
       {cols.map((c,ci)=>{const isActive=safeActive.r===r&&safeActive.c===ci,Tag=c==='title'?'th':'td'
        return <Tag key={c} role={c==='title'?'rowheader':'gridcell'} scope={c==='title'?'row':undefined} data-cell={r+':'+ci} data-active={isActive||undefined} tabIndex={isActive?0:-1}
         style={frozenStyle(c)} aria-readonly={editing?!canEditCell(row,c)&&!(c==='chart'&&editableFields(row).dates):true} aria-label={c==='chart'?describeDates(row.plannedStartOn,row.dueOn):undefined}
         className={'plan-c plan-c--'+c+frozenClass(c)+(editing&&canEditCell(row,c)?' plan-c--editable':'')}
         onFocus={()=>{if(!isActive)setActive({r,c:ci})}} onDoubleClick={()=>startEdit(row,c)}
         onClick={()=>{if(c==='chart')return;setActive({r,c:ci});if(editing&&!(cellEdit?.id===row.id&&cellEdit.col===c))startEdit(row,c)}}>{cellContent(row,c,r)}</Tag>})}
      </tr>}):null}
     </tbody>)}
     {editing&&deps.tasks?.execute?<tfoot><tr className="plan-add"><td colSpan={cols.length}><div className="plan-add__in">
      {adding?<form className="plan-add__form" onSubmit={e=>{e.preventDefault();void addRow()}}>
       <label className="visually-hidden" htmlFor="plan-new">Name of the new row</label>
       <input id="plan-new" className="plan-input plan-add__title" autoFocus maxLength={240} placeholder="Task or activity" value={newTitle} onChange={e=>setNewTitle(e.target.value)} onKeyDown={e=>{if(e.key==='Escape'){setAdding(false);setNewTitle('')}}}/>
       {scope==='all'||!committee?<><label className="visually-hidden" htmlFor="plan-new-unit">Committee</label><select id="plan-new-unit" className="plan-input plan-add__unit" value={newUnit} onChange={e=>setNewUnit(e.target.value)}><option value="">No committee</option>{manageUnits.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></>:<span className="plan-muted">In {committee.name}</span>}
       <Button variant="secondary" size="sm" successLabel="Added" onClick={addRow}>Add</Button>
       <Button variant="quiet" size="sm" onClick={()=>{setAdding(false);setNewTitle('')}}>Cancel</Button>
      </form>:<Button variant="quiet" icon={<Plus aria-hidden="true"/>} onClick={()=>setAdding(true)}>Add row</Button>}
     </div></td></tr></tfoot>:null}
    </table>
   </div>
  </div>
  {!shown.length?<p className="gantt-none">Nothing planned for {scope==='committee'&&committee?committee.name:'any committee'} yet.{canEdit?editing?' Use Add row to start.':' Choose Edit plan, then Add row, to start.':''}</p>:null}
 </section>
}

/**
 * Phones: the plan as a list, by committee. Bars need room, so dates change in a sheet:
 * "Change dates" on any row you can plan.
 */
export function PlanList({rows,units,canEdit,deps,onRefresh}:{rows:PlanRow[];units:Named[];canEdit:boolean;deps?:PlanDeps;onRefresh?:()=>void}){
 const[editRow,setEditRow]=useState<PlanRow|null>(null),[from,setFrom]=useState(''),[to,setTo]=useState(''),[error,setError]=useState('')
 const groups=new Map<string,{name:string;tone:number;rows:PlanRow[]}>()
 for(const r of [...rows].sort((a,b)=>(a.plannedStartOn??a.dueOn??'9999').localeCompare(b.plannedStartOn??b.dueOn??'9999'))){const k=r.primaryUnit?.id??'none';const g=groups.get(k)??{name:r.primaryUnit?.name??'No committee',tone:committeeTone(units,r.primaryUnit?.id),rows:[]};g.rows.push(r);groups.set(k,g)}
 const openSheet=(r:PlanRow)=>{setEditRow(r);setFrom(r.plannedStartOn??'');setTo(r.dueOn??'');setError('')}
 const f=editRow?editableFields(editRow):null
 async function save(){
  if(!editRow||!deps)return false
  if(!to){setError('Pick an end date.');return false}
  if(from&&from>to){setError('The start has to be on or before the end.');return false}
  const patch:PlanPatch={}
  if(f?.start&&from!==(editRow.plannedStartOn??''))patch.start=from||null
  if(to!==editRow.dueOn)patch.due=to
  if(!Object.keys(patch).length){setEditRow(null);return true}
  const r=await applyPlanPatch(deps,editRow,patch)
  if(!r.ok){setError(r.error.message);return false}
  toast(`${editRow.title}: ${describeDates(patch.start!==undefined?patch.start:editRow.plannedStartOn,patch.due??editRow.dueOn)}`)
  setEditRow(null);onRefresh?.();return true
 }
 return <div className="plan-list">
  {canEdit?<p className="plan-note"><Pencil aria-hidden="true"/>To drag bars, open Calendar on a computer or tablet. Here, use Change dates on a row, or open it to change anything else.</p>:null}
  {!rows.length?<p className="gantt-none">Nothing planned yet.</p>:null}
  {[...groups].map(([k,g])=><section key={k} aria-label={g.name}><h3><span className={'plan-swatch plan-tone-'+g.tone} aria-hidden="true"/>{g.name}</h3><ul className="gantt-mobile__list">{g.rows.map(r=>{const can=canEdit&&!!deps&&r.canPlan&&(editableFields(r).dates||editableFields(r).due);return <li key={r.id} className={r.overdue?'is-overdue':undefined}>
   <Link to={r.href}>{r.title}</Link>
   <span>{[r.plannedStartOn&&r.dueOn?shortDay(r.plannedStartOn)+' to '+shortDay(r.dueOn):r.dueOn?'Ends '+shortDay(r.dueOn):'No dates yet',r.overdue?'Overdue':statusLabel[r.status]??r.status,r.owner.name,r.progress!==null?r.progress+'% done':''].filter(Boolean).join(' · ')}</span>
   {r.progress!==null?<span className="plan-progress__bar" aria-hidden="true"><span style={{width:r.progress+'%'}}/></span>:null}
   {can?<Button className="plan-list__dates" variant="quiet" size="sm" onClick={()=>openSheet(r)} aria-label={'Change dates for '+r.title}>Change dates</Button>:null}
  </li>})}</ul></section>)}
  <Sheet open={!!editRow} onClose={()=>setEditRow(null)} title="Change dates" description={editRow?.title}
   footer={<SheetActions><Button block successLabel="Saved" onClick={save}>Save dates</Button><Button block variant="quiet" onClick={()=>setEditRow(null)}>Cancel</Button></SheetActions>}>
   {editRow&&f?<div className="plan-dates">
    <label className="tl-field"><span>Start</span><input type="date" value={from} disabled={!f.start} max={to||undefined} onChange={e=>{setFrom(e.target.value);setError('')}}/>{!f.start?<small className="plan-muted">Work in review or done keeps its start date.</small>:null}</label>
    <label className="tl-field"><span>End</span><input type="date" value={to} min={from||undefined} onChange={e=>{setTo(e.target.value);setError('')}}/></label>
    {error?<p className="plan-error" role="alert">{error}</p>:null}
   </div>:null}
  </Sheet>
 </div>
}
