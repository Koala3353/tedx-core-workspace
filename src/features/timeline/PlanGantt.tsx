import {useEffect,useLayoutEffect,useMemo,useRef,useState,type KeyboardEvent,type PointerEvent as ReactPointerEvent,type ReactNode} from 'react'
import {Link,useNavigate} from 'react-router'
import {CalendarClock,ExternalLink,Lock,Pencil,Plus,Undo2} from 'lucide-react'
import {Button,dismissToast,toast} from '../../components/stage'
import type {TaskOptions} from '../tasks/api'
import type {Named} from './api'
import {addDays} from './dates'
import {daysBetween,shortDay} from './views'
import {applyPlanPatch,editableFields,inverse,statusLabel,taskStatuses,type PlanDeps,type PlanPatch,type PlanRow} from './planOps'

/** Planning chart scale: one day is 9px, so a week column is 63px, like a narrow sheet column. */
const dayW=9,weekW=dayW*7
type Col='committee'|'title'|'notes'|'owner'|'start'|'end'|'status'|'progress'|'chart'
const colNames:Record<Col,string>={committee:'Committee',title:'Task / activity',notes:'Notes',owner:'Point person',start:'Start date',end:'End date',status:'Status',progress:'Progress',chart:'Weeks'}
type Override={patch:PlanPatch;version:number}
type Drag={id:string;mode:'move'|'start'|'end'|'create';x0:number;from:string;to:string;anchor:string;moved:boolean}
type Preview={id:string;start:string;end:string}
type Undo={id:string;title:string;patch:PlanPatch}

/** Eight committee colours that read on both themes (see --cm-* in timeline.css). Fixed by committee order, so a committee keeps its colour everywhere. */
export function committeeTone(units:Named[],id:string|null|undefined){if(!id)return 0;const i=[...units].sort((a,b)=>a.name.localeCompare(b.name)).findIndex(u=>u.id===id);return i<0?0:i%8+1}

const clampDay=(day:string,min:string,max:string)=>day<min?min:day>max?max:day
const progressText=(p:number|null)=>p===null?'Not set':p+'%'

function merged(row:PlanRow,o:Override|undefined,people:Map<string,string>):PlanRow{
 if(!o||o.version<row.version)return row
 const p=o.patch,start=p.start!==undefined?p.start:row.plannedStartOn,due=p.due!==undefined?p.due:row.dueOn
 return{...row,version:o.version,plannedStartOn:start,dueOn:due,endOn:due??row.endOn,title:p.title?.trim()||row.title,owner:p.ownerId?{id:p.ownerId,name:people.get(p.ownerId)??row.owner.name}:row.owner,status:p.status??row.status,notes:p.notes!==undefined?p.notes:row.notes,progress:p.progress!==undefined?p.progress:row.progress}
}

/** Bar extent: planned start to end date. No start: the week before the end date, drawn dashed. */
function extent(row:PlanRow):{start:string;end:string;estimated:boolean}|null{
 const end=row.dueOn??row.endOn
 if(!end)return null
 if(row.plannedStartOn)return{start:row.plannedStartOn,end,estimated:false}
 return{start:addDays(end,-6),end,estimated:true}
}

/**
 * The planning chart: a sheet-style grid (Committee, Task, Notes, Point person, Start, End, Status, Progress)
 * with the term's weeks to the right. Read-only for everyone; people who can plan get "Edit plan":
 * drag bars, drag ends, drag across the weeks of an undated row, edit cells in place, add rows, undo.
 * Every change saves on its own with the existing commands (see planOps) and says so.
 */
export function PlanGantt({rows,term,today,canEdit,deps,units,scope,committee,planReady,onRefresh}:{rows:PlanRow[];term:{start:string;end:string};today:string;canEdit:boolean;deps:PlanDeps;units:Named[];scope:'committee'|'all';committee:Named|null;planReady:boolean;onRefresh:()=>void}){
 const navigate=useNavigate()
 const[editing,setEditing]=useState(false)
 const[details,setDetails]=useState(()=>{try{const v=localStorage.getItem('plan:details');return v?v==='1':window.innerWidth>=1400}catch{return true}})
 const[overrides,setOverrides]=useState<Map<string,Override>>(()=>new Map())
 const[saving,setSaving]=useState(0),[status,setStatus]=useState('')
 const[active,setActive]=useState<{r:number;c:number}>({r:0,c:1})
 const[cellEdit,setCellEdit]=useState<{id:string;col:Col}|null>(null),[draft,setDraft]=useState('')
 const[drag,setDrag]=useState<Drag|null>(null),[preview,setPreview]=useState<Preview|null>(null)
 const[undos,setUndos]=useState<Undo[]>([])
 const[options,setOptions]=useState<TaskOptions|null>(null)
 const[adding,setAdding]=useState(false),[newTitle,setNewTitle]=useState(''),[newUnit,setNewUnit]=useState('')
 const[locked,setLocked]=useState<Set<string>>(()=>new Set())
 const lastToast=useRef(0),undoRef=useRef<Undo[]>([])
 useEffect(()=>{undoRef.current=undos},[undos])
 const scroller=useRef<HTMLDivElement>(null),grid=useRef<HTMLTableElement>(null),keyTimer=useRef(0),committing=useRef(false)
 const days=daysBetween(term.start,term.end)+1,weeks=Math.ceil(days/7)
 const weekStarts=useMemo(()=>Array.from({length:weeks},(_,n)=>addDays(term.start,n*7)),[term.start,weeks])
 const people=useMemo(()=>new Map((options?.members??[]).map(m=>[m.id,m.name])),[options])
 const todayOffset=daysBetween(term.start,today),showToday=todayOffset>=0&&todayOffset<days

 // Server rows win once they have caught up with a saved change.
 const shown=useMemo(()=>{
  const list=rows.map(r=>merged(r,overrides.get(r.id),people)).map(r=>locked.has(r.id)?{...r,canPlan:false}:r)
  return list.sort((a,b)=>(a.primaryUnit?.name??'~').localeCompare(b.primaryUnit?.name??'~')||((a.plannedStartOn??a.dueOn??'9999')).localeCompare(b.plannedStartOn??b.dueOn??'9999')||a.title.localeCompare(b.title))
 },[rows,overrides,people,locked])
 useEffect(()=>{setOverrides(m=>{let changed=false;const next=new Map(m);for(const r of rows){const o=next.get(r.id);if(o&&r.version>=o.version){next.delete(r.id);changed=true}}return changed?next:m})},[rows])
 const cols:Col[]=['committee','title',...(details?['notes','owner'] as Col[]:[]),'start','end','status',...(details?['progress'] as Col[]:[]),'chart']
 const groups=useMemo(()=>{const g:{key:string;name:string;tone:number;rows:PlanRow[]}[]=[];for(const r of shown){const key=r.primaryUnit?.id??'none';let last=g.find(x=>x.key===key);if(!last){last={key,name:r.primaryUnit?.name??'No committee',tone:committeeTone(units,r.primaryUnit?.id),rows:[]};g.push(last)}last.rows.push(r)}return g},[shown,units])
 const flat=groups.flatMap(g=>g.rows)
 const safeActive={r:Math.min(active.r,Math.max(0,flat.length-1)),c:Math.min(active.c,cols.length-1)}

 // Load people for the Point person column once editing starts.
 useEffect(()=>{if(!editing||options||!deps.tasks?.options)return;let live=true;void deps.tasks.options(deps.termId).then(o=>{if(live)setOptions(o)},()=>{});return()=>{live=false}},[editing,options,deps.tasks,deps.termId])
 // Open on this week with one week of context, once per term.
 const jumpToday=()=>{const el=scroller.current,head=grid.current?.querySelector<HTMLElement>('[data-week-now]'),sticky=grid.current?.querySelector<HTMLElement>('thead .plan-c--title');if(!el||!head)return;el.scrollLeft=Math.max(0,el.scrollLeft+head.getBoundingClientRect().left-el.getBoundingClientRect().left-(sticky?.offsetWidth??0)-weekW)}
 useLayoutEffect(()=>{jumpToday()},[term.start,details])

 const tone=(r:PlanRow)=>committeeTone(units,r.primaryUnit?.id)

 async function commit(row:PlanRow,patch:PlanPatch,label:string,record=true){
  const before=inverse(row,patch)
  const optimistic:Override={patch:{...overrides.get(row.id)?.patch,...patch},version:row.version}
  setOverrides(m=>new Map(m).set(row.id,optimistic))
  setSaving(n=>n+1);setStatus('Saving…')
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
  const row=flat.find(r=>r.id===entry.id)??rows.find(r=>r.id===entry.id)
  if(!row||!undoRef.current.includes(entry))return
  undoRef.current=undoRef.current.filter(x=>x!==entry)
  setUndos(u=>u.filter(x=>x!==entry))
  await commit(row,entry.patch,`Undid the change to "${entry.title}"`,false)
 }
 const undoLast=()=>{const last=undos[undos.length-1];if(last)void undoOne(last)}

 function describeDates(start:string|null,end:string|null){return start&&end?(start===end?shortDay(end):shortDay(start)+' to '+shortDay(end)):end?'Ends '+shortDay(end):'No dates'}
 function datesPatch(row:PlanRow,start:string,end:string):PlanPatch{const p:PlanPatch={};if(!row.plannedStartOn&&row.dueOn&&start===addDays(end,-6)&&drag?.mode==='move'){p.due=end;return p}if(start!==row.plannedStartOn)p.start=start;if(end!==row.dueOn)p.due=end;return p}

 // Pointer: drag a bar (move), its ends (dates), or across the weeks of an undated row (create).
 function dayAt(e:ReactPointerEvent,track:HTMLElement){const x=e.clientX-track.getBoundingClientRect().left;return clampDay(addDays(term.start,Math.max(0,Math.min(days-1,Math.floor(x/dayW)))),term.start,term.end)}
 const capture=(e:ReactPointerEvent<HTMLDivElement>)=>{try{e.currentTarget.setPointerCapture(e.pointerId)}catch{/* Synthetic or finished pointer: the drag still works while the pointer stays on the row. */}}
 function onTrackDown(e:ReactPointerEvent<HTMLDivElement>,row:PlanRow){
  if(!editing||e.button!==0)return
  const can=editableFields(row),handle=(e.target as HTMLElement).closest<HTMLElement>('[data-handle]')?.dataset.handle as Drag['mode']|undefined
  const ext=extent(row)
  if(handle&&ext&&(can.dates||(handle==='end'&&can.due&&!!row.dueOn))){e.preventDefault();capture(e);setDrag({id:row.id,mode:handle,x0:e.clientX,from:ext.start,to:ext.end,anchor:ext.start,moved:false});setPreview({id:row.id,start:ext.start,end:ext.end});return}
  if(!ext&&can.dates){e.preventDefault();capture(e);const d=dayAt(e,e.currentTarget),w=weekStarts.filter(x=>x<=d).pop()??term.start;const end=clampDay(addDays(w,6),term.start,term.end);setDrag({id:row.id,mode:'create',x0:e.clientX,from:w,to:end,anchor:w,moved:false});setPreview({id:row.id,start:w,end})}
 }
 function onTrackMove(e:ReactPointerEvent<HTMLDivElement>){
  if(!drag)return
  const delta=Math.round((e.clientX-drag.x0)/dayW)
  let start=drag.from,end=drag.to
  if(drag.mode==='move'){const len=daysBetween(drag.from,drag.to);start=clampDay(addDays(drag.from,delta),term.start,addDays(term.end,-len));end=addDays(start,len)}
  else if(drag.mode==='start'){start=clampDay(addDays(drag.from,delta),term.start,drag.to)}
  else if(drag.mode==='end'){end=clampDay(addDays(drag.to,delta),drag.from,term.end)}
  else{const d=dayAt(e,e.currentTarget),w=weekStarts.filter(x=>x<=d).pop()??term.start;start=w<drag.anchor?w:drag.anchor;end=clampDay(addDays(w<drag.anchor?drag.anchor:w,6),term.start,term.end)}
  if(delta!==0&&!drag.moved)setDrag({...drag,moved:true})
  setPreview({id:drag.id,start,end})
 }
 function onTrackUp(){
  if(!drag)return
  const row=flat.find(r=>r.id===drag.id),p=preview
  setDrag(null);setPreview(null)
  if(!row||!p)return
  const patch=drag.mode==='create'?{start:p.start,due:p.end}:datesPatch(row,p.start,p.end)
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
  if(col==='title'){if(!v){toast('A row needs a name. Nothing was changed.',{tone:'error'});return}patch={title:v}}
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
  if(cellEdit)return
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
    if(editing&&col!=='chart'&&col!=='committee'){startEdit(row,col);return}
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
  const r=await deps.tasks.execute({command:'create',termId:deps.termId,data:{title,summary:'',body:'',leadUnitId:lead,dueOn:null,dueAt:null,classification:'restricted',taskType:'ordinary',assigneeId:options?.actorId??null,assignedUnitId:lead,collaborators:[],checklist:[],reason:'Created'}},crypto.randomUUID())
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
   if(col==='owner')return <select {...common} className="plan-input" value={draft} onChange={e=>setDraft(e.target.value)}>{!options?<option value={draft}>Loading people…</option>:null}{(options?.members??[]).some(m=>m.id===draft)?null:<option value={draft}>{row.owner.name}</option>}{(options?.members??[]).map(m=><option key={m.id} value={m.id}>{m.name}</option>)}</select>
   if(col==='status')return <select {...common} className="plan-input" value={draft} onChange={e=>setDraft(e.target.value)}>{taskStatuses.map(s=><option key={s} value={s}>{statusLabel[s]}</option>)}</select>
   if(col==='start'||col==='end')return <input {...common} className="plan-input" type="date" min={col==='end'?row.plannedStartOn??'0001-01-01':'0001-01-01'} max={col==='start'?row.dueOn??'9999-12-31':'9999-12-31'} value={draft} onChange={e=>setDraft(e.target.value)}/>
   if(col==='progress')return <input {...common} className="plan-input" type="number" inputMode="numeric" min={0} max={100} step={5} value={draft} onChange={e=>setDraft(e.target.value)}/>
   return <input {...common} className="plan-input" maxLength={col==='notes'?500:240} value={draft} onChange={e=>setDraft(e.target.value)}/>
  }
  const ed=editing&&canEditCell(row,col)
  switch(col){
   case 'committee':return <span className="plan-committee"><span className={'plan-swatch plan-tone-'+tone(row)} aria-hidden="true"/><span className="plan-clip">{row.primaryUnit?.name??'No committee'}</span></span>
   case 'title':return <span className="plan-title">{editing&&!row.canPlan?<Lock className="plan-lock" aria-label="You can't change this row"/>:null}<span className="plan-clip">{editing?row.title:<Link to={row.href} tabIndex={-1} className="plan-link">{row.title}</Link>}</span>{editing?<Link to={row.href} tabIndex={-1} className="plan-open" aria-label={'Open '+row.title}><ExternalLink aria-hidden="true"/></Link>:null}</span>
   case 'notes':return <span className={'plan-clip'+(row.notes?'':' plan-muted')} title={row.notes??undefined}>{row.notes??(ed?'Add a note':'')}</span>
   case 'owner':return <span className="plan-clip">{row.owner.name}</span>
   case 'start':return row.plannedStartOn?<span>{shortDay(row.plannedStartOn)}</span>:<span className="plan-muted">{row.dueOn?'Not set':ed?'Set':''}</span>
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
   const from=Math.max(0,daysBetween(term.start,ext.start)),to=Math.min(days,daysBetween(term.start,ext.end)+1)
   if(to<=0||from>=days)bar=<span className={'plan-edge plan-edge--'+(to<=0?'before':'after')}>{to<=0?'Before the term':'After the term'}</span>
   else bar=<span className={'plan-bar plan-tone-'+tone(row)+(ext.estimated?' plan-bar--estimated':'')+(row.overdue&&!p?' plan-bar--late':'')+(p?' plan-bar--live':'')} style={{left:from*dayW,width:Math.max(dayW,(to-from)*dayW)}} data-handle={can?'move':undefined} title={editing&&!can&&canEnd?'Work in review or done keeps its start date. You can still drag the end.':undefined}>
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
 return <section className={'plan'+(editing?' plan--editing':'')} aria-label={(scope==='committee'&&committee?committee.name:'All committees')+' planning chart'}>
  <div className="plan-toolbar">
   <div className="plan-toolbar__main">
    {canEdit?editing?<Button variant="secondary" onClick={()=>{flushKeyMove();setEditing(false);setCellEdit(null)}}>Done editing</Button>
     :<Button icon={<Pencil aria-hidden="true"/>} onClick={()=>{setEditing(true);setActive(a=>({...a,c:Math.min(a.c,cols.length-1)}))}}>Edit plan</Button>:null}
    {editing?<Button variant="quiet" icon={<Undo2 aria-hidden="true"/>} disabled={!undos.length||saving>0} onClick={undoLast} aria-keyshortcuts="Control+Z Meta+Z">Undo</Button>:null}
    <span className="plan-save" role="status" aria-live="polite">{saving?'Saving…':status}</span>
   </div>
   <div className="plan-toolbar__side">
    {showToday?<Button variant="quiet" size="sm" onClick={jumpToday}>Today</Button>:null}
    <Button variant="quiet" size="sm" aria-pressed={details} onClick={()=>{setDetails(d=>{try{localStorage.setItem('plan:details',d?'0':'1')}catch{/* Private mode: not remembered. */}return !d})}}>{details?'Fewer columns':'All columns'}</Button>
   </div>
  </div>
  {editing?<p className="plan-hint" id="plan-hint">Drag a bar to move it, or its ends to change the dates. On a row with no dates, drag across the weeks. Select a cell and press Enter to edit it. With the Weeks cell selected, Shift and the arrow keys move a bar a day, and Shift, Alt and the arrow keys change its end. {editorCount<flat.length?'Rows with a lock are not yours to change.':''}{!planReady?' Notes and progress are not switched on yet.':''}</p>:null}
  <div className="gantt-frame plan-frame">
   <div className="gantt-scroll plan-scroll" ref={scroller}>
    <table ref={grid} className="plan-grid" role="grid" aria-label={'Planning chart, '+(scope==='committee'&&committee?committee.name:'all committees')+', '+shortDay(term.start)+' to '+shortDay(term.end)} aria-describedby={editing?'plan-hint':undefined} aria-rowcount={flat.length+1} aria-colcount={cols.length} onKeyDown={onGridKey}>
     <colgroup>{cols.map(c=>c==='chart'?<col key={c} style={{width:days*dayW}}/>:<col key={c} className={'plan-col--'+c}/>)}</colgroup>
     <thead><tr role="row">{cols.map(c=>c==='chart'?<th key={c} role="columnheader" className="plan-weeks"><div className="plan-weeks__row" style={{width:days*dayW}}>{weekStarts.map((w,n)=>{const now=showToday&&today>=w&&today<=addDays(w,6);return <span key={w} className={'plan-week'+(now?' plan-week--now':'')} style={{width:weekW}} data-week-now={now||undefined}><small>{shortDay(w)}</small><b><span className="plan-week__long">Week </span><span className="plan-week__short" aria-hidden="true">W</span>{n+1}</b></span>})}</div></th>
      :<th key={c} role="columnheader" scope="col" className={'plan-c plan-c--'+c}>{colNames[c]}</th>)}</tr></thead>
     {groups.map(g=><tbody key={g.key}>
      {scope==='all'?<tr className="plan-group" role="row"><th role="rowheader" colSpan={cols.length} scope="rowgroup"><span className="plan-group__in"><span className={'plan-swatch plan-tone-'+g.tone} aria-hidden="true"/>{g.name}<span className="plan-count">{g.rows.length} {g.rows.length===1?'row':'rows'}</span></span></th></tr>:null}
      {g.rows.map(row=>{const r=rowIndex.get(row.id)??0;return <tr key={row.id} role="row" aria-rowindex={r+2} aria-label={rowLabel(row)} className={'plan-row'+(row.overdue?' plan-row--late':'')+(preview?.id===row.id?' plan-row--live':'')}>
       {cols.map((c,ci)=>{const isActive=safeActive.r===r&&safeActive.c===ci,Tag=c==='title'?'th':'td'
        return <Tag key={c} role={c==='title'?'rowheader':'gridcell'} scope={c==='title'?'row':undefined} data-cell={r+':'+ci} data-active={isActive||undefined} tabIndex={isActive?0:-1}
         aria-readonly={editing?!canEditCell(row,c)&&!(c==='chart'&&editableFields(row).dates):true} aria-label={c==='chart'?describeDates(row.plannedStartOn,row.dueOn):undefined}
         className={'plan-c plan-c--'+c+(editing&&canEditCell(row,c)?' plan-c--editable':'')}
         onFocus={()=>{if(!isActive)setActive({r,c:ci})}} onDoubleClick={()=>startEdit(row,c)}
         onClick={()=>{if(c!=='chart')setActive({r,c:ci});if(editing&&c!=='chart'&&c!=='committee'&&isActive)startEdit(row,c)}}>{cellContent(row,c,r)}</Tag>})}
      </tr>})}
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
  {!flat.length?<p className="gantt-none">Nothing planned for {scope==='committee'&&committee?committee.name:'any committee'} yet.{editing?' Use Add row to start.':''}</p>:null}
 </section>
}

/** Phones: the plan as a list, by committee. Editing needs room, so it says where to do it. */
export function PlanList({rows,units,canEdit}:{rows:PlanRow[];units:Named[];canEdit:boolean}){
 const groups=new Map<string,{name:string;tone:number;rows:PlanRow[]}>()
 for(const r of [...rows].sort((a,b)=>(a.plannedStartOn??a.dueOn??'9999').localeCompare(b.plannedStartOn??b.dueOn??'9999'))){const k=r.primaryUnit?.id??'none';const g=groups.get(k)??{name:r.primaryUnit?.name??'No committee',tone:committeeTone(units,r.primaryUnit?.id),rows:[]};g.rows.push(r);groups.set(k,g)}
 return <div className="plan-list">
  {canEdit?<p className="plan-note"><Pencil aria-hidden="true"/>To move bars and edit the plan, open Schedule on a computer or tablet. You can still open any row to change it.</p>:null}
  {[...groups].map(([k,g])=><section key={k} aria-label={g.name}><h3><span className={'plan-swatch plan-tone-'+g.tone} aria-hidden="true"/>{g.name}</h3><ul className="gantt-mobile__list">{g.rows.map(r=><li key={r.id} className={r.overdue?'is-overdue':undefined}>
   <Link to={r.href}>{r.title}</Link>
   <span>{[r.plannedStartOn&&r.dueOn?shortDay(r.plannedStartOn)+' to '+shortDay(r.dueOn):r.dueOn?'Ends '+shortDay(r.dueOn):'No dates yet',r.overdue?'Overdue':statusLabel[r.status]??r.status,r.owner.name,r.progress!==null?r.progress+'% done':''].filter(Boolean).join(' · ')}</span>
   {r.progress!==null?<span className="plan-progress__bar" aria-hidden="true"><span style={{width:r.progress+'%'}}/></span>:null}
  </li>)}</ul></section>)}
 </div>
}
