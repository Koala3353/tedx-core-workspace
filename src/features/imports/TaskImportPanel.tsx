import {useEffect,useRef,useState} from 'react'
import {ReviewRows} from './ReviewRows'
import {Button,Disclosure,RowList,Row} from '../../components/stage'
import {Step,Problems,Note} from './Step'
import {RefreshButton} from '../shared/RefreshButton'
import {formatDateTime,formatDay} from '../shared/dates'
import type {ImportInput,ImportPreview,ImportRead,ImportReceipt,ImportRef,TaskImportsApi} from './task-import-api'

type Pending={run:()=>Promise<void>}
const signature=(unit:string,list:string,input:ImportInput)=>JSON.stringify({unit,list,input:{header:input.header,rows:input.rows,mapping:Object.fromEntries(Object.entries(input.mapping).sort(([a],[b])=>a.localeCompare(b)))}})
const taskOps:Record<string,string>={create:'New task',update:'Update an existing task',unchanged:'No change'}
export function TaskImportPanel({api,term,input,enabled,onLoad,onDenied,onLockChange}:{api:TaskImportsApi;term:string;input:ImportInput;enabled:boolean;onLoad:(value:ImportRead['draft'])=>void;onDenied:()=>void;onLockChange:(locked:boolean)=>void}){
 const [units,setUnits]=useState<ImportRead['units']>([]),[drafts,setDrafts]=useState<ImportRead['drafts']>([]),[selected,setSelected]=useState(''),[unit,setUnit]=useState(''),[list,setList]=useState('')
 const [draft,setDraft]=useState<(ImportRef&{stamp:string})|null>(null),[review,setReview]=useState<{value:ImportPreview;stamp:string}|null>(null),[receipt,setReceipt]=useState<ImportReceipt|null>(null)
 const [confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[pending,setPending]=useState<Pending|null>(null),[error,setError]=useState(''),[message,setMessage]=useState(''),epoch=useRef(0)
 const callbacks=useRef({onDenied,onLoad,onLockChange});callbacks.current={onDenied,onLoad,onLockChange}
 const stamp=signature(unit,list,input),currentReview=review?.stamp===stamp?review.value:null,locked=busy||!!pending
 function problem(e:unknown){const kind=(e as{kind?:string}).kind
  if(kind==='denied'){setReview(null);setReceipt(null);setDraft(null);setDrafts([]);setUnits([]);setUnit('');setList('');setSelected('');callbacks.current.onDenied();return 'Your saved review was cleared because you no longer have permission to import here.'}
  return kind==='conflict'?'The saved draft changed. Check the saved version, then save and preview again. What you typed is still here.':kind==='validation'?'Some rows or columns aren\'t valid. Fix them and save again. What you typed is still here.':'Couldn\'t connect. Your input is kept. Try again.'
 }
 async function read(id?:string,replace=false){const seq=++epoch.current;setBusy(true);setError('');if(replace)callbacks.current.onLockChange(true)
  try{const data=await api.read(term,id);if(seq!==epoch.current)return;setUnits(data.units);setDrafts(data.drafts)
   if(data.draft){const d=data.draft;setDraft({...d,stamp:signature(d.unitId,d.listName,d.input)});setReceipt(d.receipt);setReview(null);setConfirmed(false)
    if(replace){setUnit(d.unitId);setList(d.listName);callbacks.current.onLoad(d)}
   }
  }catch(e){if(seq===epoch.current)setError(problem(e))}finally{if(seq===epoch.current){setBusy(false);if(replace)callbacks.current.onLockChange(false)}}
 }
 useEffect(()=>{void read();return()=>{epoch.current++}},[api,term]) // Reads never submit CSV or replace entered input automatically.
 async function execute(action:Pending){const seq=++epoch.current;setPending(action);setBusy(true);setError('');callbacks.current.onLockChange(true)
  try{await action.run();if(seq!==epoch.current)return;setPending(null);callbacks.current.onLockChange(false)}catch(e){if(seq!==epoch.current)return
   setReview(null);setConfirmed(false)
   if((e as{kind?:string}).kind==='connection')setError('We couldn\'t confirm this went through. Choose Try again; it won\'t create duplicates.')
   else{setPending(null);callbacks.current.onLockChange(false);setError(problem(e))}
  }finally{if(seq===epoch.current)setBusy(false)}
 }
 function save(){const data=structuredClone(input),id=draft?.draftId??null,version=draft?.version??0,key=crypto.randomUUID(),savedStamp=stamp
  return execute({run:async()=>{const d=await api.save(term,unit,list,data,id,version,key);setDraft({...d,stamp:savedStamp});setReview(null);setReceipt(null);setConfirmed(false);setMessage('Draft saved. Next, preview the changes before importing.')}})
 }
 async function preview(){if(!draft)return;const seq=++epoch.current;setBusy(true);setReview(null);setConfirmed(false);setError('');const savedStamp=stamp
  try{const v=await api.preview(draft.draftId,draft.version);if(seq===epoch.current)setReview({value:v,stamp:savedStamp})}catch(e){if(seq===epoch.current)setError(problem(e))}finally{if(seq===epoch.current)setBusy(false)}
 }
 function commit(){if(!draft||!currentReview?.valid||!confirmed)return Promise.resolve();const id=draft.draftId,version=draft.version,hash=currentReview.reviewHash,key=crypto.randomUUID()
  return execute({run:async()=>{const result=await api.commit(term,id,version,hash,key);setReceipt(result);setDraft({...result,stamp});setReview(null);setMessage('Tasks imported.')}})
 }
 return <Step n={3} title="Save and import tasks" lead="Import up to 50 tasks at a time. Either every row is imported or none are.">
  <Disclosure title="Import rules"><p className="imp-muted">Use the same committee, list name and source keys (case matters) when you import again. A blank person on a new task assigns it to you. Blank dates or people on existing tasks leave them unchanged. Only the title and date of To do tasks can be updated here; change assignees and timed deadlines on the task page.</p></Disclosure>
  <label className="imp-field">Import committee<select aria-label="Import committee" disabled={locked||!!draft} value={unit} onChange={e=>{setUnit(e.target.value);setReview(null);setConfirmed(false)}}><option value="">Choose a committee</option>{units.map(u=><option key={u.id} value={u.id}>{u.name}</option>)}</select></label>
  <label className="imp-field">List name (use the same one when you retry)<input placeholder="Example: Logistics tasks, January" maxLength={80} value={list} disabled={locked||!!draft} onChange={e=>{setList(e.target.value);setReview(null);setConfirmed(false)}}/></label>
  <div className="imp-actions"><Button variant={currentReview?'secondary':'primary'} disabled={locked||!enabled||!unit||!list.trim()||draft?.state==='committed'} onClick={save} pendingLabel="Saving…">Save draft</Button><Button variant="secondary" disabled={locked||!draft||draft.state!=='draft'||draft.stamp!==stamp} onClick={()=>preview()} pendingLabel="Checking…">Preview changes</Button></div>
  {message?<Note role="status" tone="ok">{message}</Note>:null}{error?<Problems items={[error]}/>:null}
  {pending?<div className="imp-actions"><Button disabled={busy} onClick={()=>execute(pending)} pendingLabel="Trying again…">Try again</Button></div>:null}
  {currentReview&&!receipt?<section className="imp-review" aria-label="Changes to import"><h3>Changes to import · {currentReview.unitName} · {currentReview.listName}</h3><p className="imp-muted">New tasks start with no description or checklist. Existing tasks keep everything except the title and date shown below.</p>
   <ReviewRows rows={currentReview.rows} text={r=>[r.sourceKey,r.reference,r.after.title,r.after.assignee,r.before?.title]} operationLabel={op=>taskOps[op]??op} render={r=><li className="imp-row" key={r.record}><h4>Row {r.record}: {taskOps[r.operation]??r.operation}</h4><p className="imp-muted">{r.reference??'Reference given on import'} · row ID {r.sourceKey}</p><dl className="imp-diff"><dt>Title</dt><dd>{r.before?`${r.before.title} to `:''}{r.after.title}</dd><dt>Person responsible</dt><dd>{r.after.assignee??'Not found'}</dd><dt>Due date</dt><dd>{r.before?`${r.before.dueOn?formatDay(r.before.dueOn):formatDateTime(r.before.dueAt)} to `:''}{r.after.dueOn?formatDay(r.after.dueOn):formatDateTime(r.after.dueAt)}</dd></dl><Problems items={r.errors}/></li>}/>
   {!currentReview.valid?<p className="imp-muted">Fix every row error and save the draft again. Partial imports aren't possible.</p>:null}
   <label className="csv-confirm"><input type="checkbox" checked={confirmed} disabled={locked||!currentReview.valid} onChange={e=>setConfirmed(e.target.checked)}/>I've checked these changes.</label><div className="imp-actions"><Button disabled={locked||!currentReview.valid||!confirmed} onClick={commit} pendingLabel="Importing…">Import tasks</Button></div>
  </section>:null}
  {receipt?<section className="imp-receipt" aria-label="Import result"><Note tone="ok">{receipt.created} created · {receipt.updated} updated · {receipt.unchanged} unchanged.</Note>{receipt.items.length?<RowList title="Imported" count={receipt.items.length} headingLevel={3}>{receipt.items.map(r=><Row key={r.sourceKey} title={r.title} meta={r.reference} to={r.href}/>)}</RowList>:null}</section>:null}
  <Disclosure title="Open a saved draft" meta={drafts.length||undefined}><div className="imp-drafts"><div className="imp-drafts__pick"><label className="imp-field">Saved draft<select aria-label="Saved draft" disabled={locked} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a saved draft</option>{drafts.map(d=><option key={d.draftId} value={d.draftId}>{d.listName} · {d.state} · version {d.version}</option>)}</select></label><RefreshButton onRefresh={()=>void read()} disabled={locked}/></div><div className="imp-actions"><Button variant="secondary" disabled={locked||!selected} onClick={()=>read(selected,true)} pendingLabel="Opening…">Open this draft</Button>{draft?<Button variant="quiet" disabled={locked} onClick={()=>read(draft.draftId)} pendingLabel="Checking…">Check for changes (keeps your edits)</Button>:null}</div></div></Disclosure>
  {draft?<div className="imp-actions"><Button variant="quiet" disabled={locked} onClick={()=>{setDraft(null);setReview(null);setReceipt(null);setConfirmed(false);setMessage('Starting a new draft. Use the same list name and source keys to avoid duplicates.')}}>Start another file</Button></div>:null}
 </Step>
}
