import type {CommandError,CommandResult} from '../../lib/commands'
import type {TasksApi,TaskItem} from '../tasks/api'
import type {DeliverableCommands} from '../deliverables/commands'
import type {TimelineApi,TimelineItem} from './api'

/** One row of the planning chart: a timeline item plus its planning-only fields. */
export type PlanRow=TimelineItem&{notes:string|null;progress:number|null;canPlan:boolean}
/** What one edit changes. Dates are calendar days; undefined means "leave as is". */
export type PlanPatch={start?:string|null;due?:string|null;title?:string;ownerId?:string;status?:string;notes?:string|null;progress?:number|null}
export type PlanDeps={termId:string;timeline:TimelineApi;tasks?:TasksApi;deliverables?:DeliverableCommands}

const fail=(kind:CommandError['kind'],message:string):CommandResult<never>=>({ok:false,error:{kind,message,retryable:false}})
const stale=()=>fail('stale_version','Someone else changed this while you were planning. The chart now shows their version. Please try again.')

/** Plain words for a status in the planning sheet. Tasks and deliverables use different workflows. */
export const statusLabel:Record<string,string>={todo:'Not started',in_progress:'In progress',blocked:'Stuck',ready_for_review:'In review',done:'Done',cancelled:'Cancelled',proposed:'Proposed',draft:'Not started',submitted:'In review',accepted:'Done'}
export const taskStatuses=['todo','in_progress','blocked','ready_for_review','done'] as const

/** Which fields the chart can change for this row. Contributions are agreed between committees, so they stay read-only here. */
export function editableFields(row:PlanRow){
 const task=row.type==='task',deliverable=row.type==='deliverable',open=task?['todo','in_progress','blocked'].includes(row.status):['proposed','draft','in_progress'].includes(row.status)
 const can=row.canPlan&&(task||deliverable)
 return{title:can,owner:can,status:can&&task,start:can&&open,due:can&&!row.dueAt,notes:can,progress:can,dates:can&&open&&!row.dueAt}
}

/**
 * Applies one planning edit with the existing commands, one versioned step at a time:
 * update_work_schedule (start), update_task / update_deliverable (title, due), assign_task (owner),
 * transition_task (status) and update_work_plan (notes, progress). Dates go in the order that keeps
 * start on or before due at every step. Returns the item's final version.
 */
export async function applyPlanPatch(deps:PlanDeps,row:PlanRow,patch:PlanPatch):Promise<CommandResult<{version:number}>>{
 let version=row.version
 const key=()=>crypto.randomUUID()
 const startChange=patch.start!==undefined&&patch.start!==row.plannedStartOn
 const dueChange=patch.due!==undefined&&patch.due!==row.dueOn
 const titleChange=patch.title!==undefined&&patch.title.trim()!==row.title
 const ownerChange=patch.ownerId!==undefined&&patch.ownerId!==row.owner.id
 const statusChange=patch.status!==undefined&&patch.status!==row.status
 const planChange=(patch.notes!==undefined&&patch.notes!==row.notes)||(patch.progress!==undefined&&patch.progress!==row.progress)
 if(dueChange&&row.dueAt)return fail('validation_failed','This one is due at a set time, so change it on its own page.')
 if(dueChange&&patch.due===null&&(patch.start??row.plannedStartOn))return fail('validation_failed','Clear the start date first, or keep an end date.')
 const newStart=patch.start!==undefined?patch.start:row.plannedStartOn,newDue=patch.due!==undefined?patch.due:row.dueOn
 if(newStart&&newDue&&newStart>newDue)return fail('validation_failed','The start date has to be on or before the end date.')

 // Task and deliverable writes send the whole record, so read it once and check it is the version on screen.
 let task:TaskItem|null=null
 let authoring:Awaited<ReturnType<DeliverableCommands['read']>>=null
 const needsRecord=dueChange||titleChange||ownerChange||statusChange
 if(needsRecord&&row.type==='task'){
  if(!deps.tasks?.detail||!deps.tasks.execute)return fail('unavailable','Tasks are unavailable right now. Try again in a moment.')
  try{task=await deps.tasks.detail(row.id)}catch{return fail('unavailable','Couldn\'t reach the workspace. Check your connection and try again.')}
  if(!task)return fail('permission_denied','You can\'t change this task.')
  if(task.version!==version)return stale()
 }
 if(needsRecord&&row.type==='deliverable'){
  if(!deps.deliverables)return fail('unavailable','Deliverables are unavailable right now. Try again in a moment.')
  try{authoring=await deps.deliverables.read(deps.termId,row.id)}catch{return fail('unavailable','Couldn\'t reach the workspace. Check your connection and try again.')}
  if(!authoring?.data||!authoring.editable)return fail('permission_denied','You can\'t change this deliverable here. Open it to see why.')
  if(authoring.version!==version)return stale()
 }
 if(needsRecord&&row.type==='contribution')return fail('permission_denied','Work for another committee is agreed between committees, so change it from the request.')

 async function step(run:()=>Promise<CommandResult<{version:number}>>){const r=await run();if(r.ok)version=r.value.version;return r}
 const start=()=>step(async()=>{const r=await deps.timeline.save(row.id,newStart??null,version,key());return r.ok?{ok:true,value:{version:r.value.version}}:r})
 const record=()=>step(async()=>{
  if(task&&deps.tasks?.execute){
   const r=await deps.tasks.execute({command:'update',termId:deps.termId,id:row.id,version,data:{title:titleChange?patch.title!.trim():task.title,summary:task.summary,body:task.body,leadUnitId:task.leadUnitId,dueOn:newDue,dueAt:task.dueAt,
    classification:task.classification,taskType:task.taskType,assigneeId:task.assigneeId,assignedUnitId:task.assignedUnitId,collaborators:task.collaborators,checklist:task.checklist,reason:'Changed in the planning chart'}},key())
   return r.ok?{ok:true,value:{version:r.value.version}}:r
  }
  if(authoring?.data&&deps.deliverables){
   const r=await deps.deliverables.execute({command:'update',id:row.id,version,data:{...authoring.data,title:titleChange?patch.title!.trim():authoring.data.title,dueOn:newDue,ownerId:ownerChange?patch.ownerId!:authoring.data.ownerId,reason:'Changed in the planning chart'}},key())
   return r.ok?{ok:true,value:{version:r.value.version}}:r
  }
  return fail('unavailable','Couldn\'t save this change.')
 })

 // Dates: move the start first when the new start still fits before the current due date, otherwise the due date first.
 const startFirst=startChange&&(!newStart||!row.dueOn||newStart<=row.dueOn)
 const recordNeeded=dueChange||titleChange||(ownerChange&&row.type==='deliverable')
 const order:(()=>Promise<CommandResult<{version:number}>>)[]=[]
 if(startFirst)order.push(start)
 if(recordNeeded)order.push(record)
 if(startChange&&!startFirst)order.push(start)
 if(ownerChange&&task&&deps.tasks?.execute){const exec=deps.tasks.execute,t=task;order.push(()=>step(async()=>{const r=await exec({command:'assign',termId:deps.termId,id:row.id,version,data:{assigneeId:patch.ownerId,assignedUnitId:t.assignedUnitId,collaborators:t.collaborators,reason:'Assignment updated in the planning chart'}},key());return r.ok?{ok:true,value:{version:r.value.version}}:r}))}
 if(statusChange&&task&&deps.tasks?.execute){const exec=deps.tasks.execute,t=task;order.push(()=>step(async()=>{const r=await exec({command:'transition',termId:deps.termId,id:row.id,version,data:{state:patch.status,reason:'Status changed in the planning chart',evidence:t.evidence??''}},key());return r.ok?{ok:true,value:{version:r.value.version}}:r}))}
 if(planChange){
  const save=deps.timeline.planSave??deps.timeline.plan?.save?.bind(deps.timeline.plan),plan=save?{save}:undefined
  if(!plan)return fail('unavailable','Notes and progress aren\'t switched on yet.')
  order.push(()=>step(()=>plan.save(row.id,patch.notes!==undefined?patch.notes:row.notes,patch.progress!==undefined?patch.progress:row.progress,version,key()).then(r=>r.ok?{ok:true as const,value:{version:r.value.version}}:r)))
 }
 for(const run of order){const r=await run();if(!r.ok)return r}
 return{ok:true,value:{version}}
}

/** The fields an edit changed, as they were before it: applying this undoes the edit. */
export function inverse(row:PlanRow,patch:PlanPatch):PlanPatch{
 const back:PlanPatch={}
 if(patch.start!==undefined)back.start=row.plannedStartOn
 if(patch.due!==undefined)back.due=row.dueOn
 if(patch.title!==undefined)back.title=row.title
 if(patch.ownerId!==undefined)back.ownerId=row.owner.id
 if(patch.status!==undefined)back.status=row.status
 if(patch.notes!==undefined)back.notes=row.notes
 if(patch.progress!==undefined)back.progress=row.progress
 return back
}
