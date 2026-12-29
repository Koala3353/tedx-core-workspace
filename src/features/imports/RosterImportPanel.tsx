import {useEffect,useRef,useState} from 'react'
import {ReviewRows} from './ReviewRows'
import {Button,Disclosure,RowList,Row,StatusPill} from '../../components/stage'
import {Step,Problems,Note} from './Step'
import {RefreshButton} from '../shared/RefreshButton'
import {formatDay} from '../shared/dates'
import type {ImportInput,ImportRef} from './task-import-api'
import type {RosterImportsApi,RosterPreview,RosterRead,RosterReceipt} from './roster-import-api'

const instant=(date:string)=>date?date+'T00:00:00+08:00':''
const manilaDate=(value:string)=>new Intl.DateTimeFormat('en-CA',{timeZone:'Asia/Manila',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value))
const stampOf=(list:string,joined:string,ends:string,input:ImportInput)=>JSON.stringify({list,joined,ends,header:input.header,rows:input.rows,mapping:Object.fromEntries(Object.entries(input.mapping).sort(([a],[b])=>a.localeCompare(b)))})
type Pending={run:()=>Promise<()=>void>}
export function RosterImportPanel({api,term,input,enabled,onLoad,onDenied,onLockChange}:{api:RosterImportsApi;term:string;input:ImportInput;enabled:boolean;onLoad:(value:NonNullable<RosterRead['draft']>)=>void;onDenied:()=>void;onLockChange:(locked:boolean)=>void}){
 const [list,setList]=useState(''),[joined,setJoined]=useState(''),[ends,setEnds]=useState(''),[reason,setReason]=useState(''),[selected,setSelected]=useState('')
 const [drafts,setDrafts]=useState<RosterRead['drafts']>([]),[draft,setDraft]=useState<(ImportRef&{stamp:string})|null>(null),[review,setReview]=useState<{value:RosterPreview;stamp:string}|null>(null),[receipt,setReceipt]=useState<RosterReceipt|null>(null)
 const [busy,setBusy]=useState(false),[pending,setPending]=useState<Pending|null>(null),[confirmed,setConfirmed]=useState(false),[error,setError]=useState(''),[message,setMessage]=useState(''),epoch=useRef(0)
 const callbacks=useRef({onLoad,onDenied,onLockChange});callbacks.current={onLoad,onDenied,onLockChange}
 const stamp=stampOf(list,joined,ends,input),currentReview=review?.stamp===stamp?review.value:null,locked=busy||!!pending
 function problem(e:unknown){const kind=(e as{kind?:string}).kind
  if(kind==='denied'){setDraft(null);setDrafts([]);setReview(null);setReceipt(null);setList('');setJoined('');setEnds('');setReason('');setSelected('');callbacks.current.onDenied();return 'Your saved review was cleared because you no longer have permission to manage the roster.'}
  return kind==='conflict'?'The draft or roster changed. Check the saved version, then save and preview again. What you typed is still here.':kind==='validation'?'Fix the rows or membership dates, then save and preview again. What you typed is still here.':'Couldn\'t connect. Your input is kept. Try again.'
 }
 async function read(id?:string,replace=false){const seq=++epoch.current;setBusy(true);setError('');callbacks.current.onLockChange(true)
  try{const v=await api.read(term,id);if(seq!==epoch.current)return;setDrafts(v.drafts)
   if(v.draft){const d=v.draft,j=manilaDate(d.joinedAt),e=manilaDate(d.endsAt);setDraft({...d,stamp:stampOf(d.listName,j,e,d.input)});setReceipt(d.receipt);setReview(null);setConfirmed(false)
    if(replace){setList(d.listName);setJoined(j);setEnds(e);setReason('');callbacks.current.onLoad(d)}
   }
  }catch(e){if(seq===epoch.current)setError(problem(e))}finally{if(seq===epoch.current){setBusy(false);callbacks.current.onLockChange(false)}}
 }
 useEffect(()=>{void read();return()=>{epoch.current++}},[api,term])
 async function execute(action:Pending){const seq=++epoch.current;setPending(action);setBusy(true);setError('');callbacks.current.onLockChange(true)
  try{const apply=await action.run();if(seq!==epoch.current)return;apply();setPending(null);callbacks.current.onLockChange(false)}catch(e){if(seq!==epoch.current)return;setReview(null);setConfirmed(false)
   if((e as{kind?:string}).kind==='connection')setError('We couldn\'t confirm this went through. Choose Try again; it won\'t create duplicates.')
   else{setPending(null);callbacks.current.onLockChange(false);setError(problem(e))}
  }finally{if(seq===epoch.current)setBusy(false)}
 }
 function save(){const data=structuredClone(input),id=draft?.draftId??null,version=draft?.version??0,key=crypto.randomUUID(),savedStamp=stamp
  return execute({run:async()=>{const d=await api.save(term,list,instant(joined),instant(ends),data,id,version,key);return()=>{setDraft({...d,stamp:savedStamp});setReview(null);setReceipt(null);setConfirmed(false);setMessage('Draft saved. Preview the changes before importing.')}}})
 }
 async function preview(){if(!draft)return;const seq=++epoch.current;setBusy(true);callbacks.current.onLockChange(true);setReview(null);setConfirmed(false);setError('');const savedStamp=stamp
  try{const v=await api.preview(term,draft.draftId,draft.version);if(seq===epoch.current)setReview({value:v,stamp:savedStamp})}catch(e){if(seq===epoch.current)setError(problem(e))}finally{if(seq===epoch.current){setBusy(false);callbacks.current.onLockChange(false)}}
 }
 function commit(){if(!draft||!currentReview?.valid||!confirmed||!reason.trim())return Promise.resolve();const id=draft.draftId,version=draft.version,hash=currentReview.reviewHash,key=crypto.randomUUID(),why=reason
  return execute({run:async()=>{const result=await api.commit(term,id,version,hash,why,key);return()=>{setReceipt(result);setDraft({...result,stamp});setReview(null);setConfirmed(false);setMessage('People added to the roster. Next, assign their committees and roles in Administration.')}}})
 }
 return <Step n={3} title="Save and add people" lead="Add up to 50 people at a time. Either everyone is added or no one is. This doesn't assign committees or roles, or send invitations.">
  <Disclosure title="Import rules"><p className="imp-muted">Use the same list name and source keys (case matters) when you import again. People already on the roster stay as they are, including their names and dates. Fix name differences, returning members, guests or suspended accounts in Administration.</p></Disclosure>
  <label className="imp-field">List name (use the same one when you retry)<input placeholder="Example: Core team, January" maxLength={80} disabled={locked||!!draft} value={list} onChange={e=>{setList(e.target.value);setConfirmed(false)}}/></label>
  <label className="imp-field">Membership starts<input type="date" disabled={locked} value={joined} onChange={e=>{setJoined(e.target.value);setConfirmed(false)}}/></label>
  <label className="imp-field">Membership ends (first day they're no longer a member)<input type="date" disabled={locked} value={ends} onChange={e=>{setEnds(e.target.value);setConfirmed(false)}}/></label>
  <p className="imp-muted">These dates apply only to people being added.</p>
  <div className="imp-actions"><Button variant={currentReview?'secondary':'primary'} disabled={locked||!enabled||!list.trim()||!joined||!ends||joined>=ends||draft?.state==='committed'} onClick={save} pendingLabel="Saving…">Save draft</Button><Button variant="secondary" disabled={locked||!draft||draft.state!=='draft'||draft.stamp!==stamp} onClick={()=>preview()} pendingLabel="Checking…">Preview changes</Button></div>
  {message?<Note role="status" tone="ok">{message}</Note>:null}{error?<Problems items={[error]}/>:null}
  {pending?<div className="imp-actions"><Button disabled={busy} onClick={()=>execute(pending)} pendingLabel="Trying again…">Try again</Button></div>:null}
  {currentReview&&!receipt?<section className="imp-review" aria-label="Roster changes"><h3>Roster changes · {currentReview.termLabel} · {currentReview.listName}</h3>
   <p>New people are added as active members with the dates below. People already on the roster don't change.</p>
   <ReviewRows rows={currentReview.rows} text={r=>[r.sourceKey,r.after.name,r.after.email,r.before?.name,r.before?.email]} operationLabel={op=>op==='create'?'Add to roster':'Already on the roster'} render={r=><li className="imp-row" key={r.record}><h4>Row {r.record}: {r.operation==='create'?'Add to roster':'Already on the roster'}</h4><p className="imp-muted">Source key {r.sourceKey}</p><dl className="imp-diff"><dt>Before</dt><dd>{r.before?`${r.before.name} · ${r.before.email} · active · ${formatDay(r.before.joinedAt)} to ${formatDay(r.before.endsAt)}`:'Not on the roster yet'}</dd><dt>After</dt><dd>{r.after.name} · {r.after.email} · active · {formatDay(r.after.joinedAt)} to {formatDay(r.after.endsAt)}</dd></dl><Problems items={r.errors}/></li>}/>
   {!currentReview.valid?<p className="imp-muted">Fix every row error and save again. Partial imports aren't possible.</p>:null}
   <label className="csv-confirm"><input type="checkbox" checked={confirmed} disabled={locked||!currentReview.valid} onChange={e=>setConfirmed(e.target.checked)}/>I've checked these people and their dates.</label>
  </section>:null}
  {currentReview||pending?<label className="imp-field">Reason for adding these people<input placeholder="Example: They were accepted this term" maxLength={1000} value={reason} disabled={locked} onChange={e=>setReason(e.target.value)}/></label>:null}
  {currentReview?<div className="imp-actions"><Button disabled={locked||!currentReview.valid||!confirmed||!reason.trim()} onClick={commit} pendingLabel="Adding…">Add to roster</Button></div>:null}
  {receipt?<section className="imp-receipt" aria-label="Import result"><Note tone="ok">{receipt.created} added · {receipt.unchanged} already on the roster.</Note>{receipt.items.length?<RowList title="Added" count={receipt.items.length} headingLevel={3}>{receipt.items.map(r=><Row key={r.sourceKey} title={r.name} value={<StatusPill state={r.action==='create'?'done':'todo'} label={r.action==='create'?'Added':'Already on the roster'}/>}/>)}</RowList>:null}</section>:null}
  <Disclosure title="Open a saved draft" meta={drafts.length||undefined}><div className="imp-drafts"><div className="imp-drafts__pick"><label className="imp-field">Saved draft<select aria-label="Saved draft" disabled={locked} value={selected} onChange={e=>setSelected(e.target.value)}><option value="">Choose a saved draft</option>{drafts.map(d=><option key={d.draftId} value={d.draftId}>{d.listName} · {d.state} · version {d.version}</option>)}</select></label><RefreshButton onRefresh={()=>void read()} disabled={locked}/></div><div className="imp-actions"><Button variant="secondary" disabled={locked||!selected} onClick={()=>read(selected,true)} pendingLabel="Opening…">Open this draft</Button>{draft?<Button variant="quiet" disabled={locked} onClick={()=>read(draft.draftId)} pendingLabel="Checking…">Check for changes (keeps your edits)</Button>:null}</div></div></Disclosure>
  {draft?<div className="imp-actions"><Button variant="quiet" disabled={locked} onClick={()=>{setDraft(null);setReview(null);setReceipt(null);setConfirmed(false);setReason('');setMessage('Starting a new draft. Use the same list name and source keys to avoid duplicates.')}}>Start another file</Button></div>:null}
 </Step>
}
