import {stateLabel} from '../../components/Status'
import './handoffs.css'
import {Button,Card,Disclosure,RowList,Row,SegmentedTabs,StatusPill,focusFirstInvalid,toast} from '../../components/stage'
import {InlineError,SectionLoader,StageEmptyState} from '../../components/stage/states'
import {ArrowRightLeft,ExternalLink,History,Link2,PackageCheck} from 'lucide-react'
import {refreshKey,settled} from '../shared/settled'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import{followRead}from '../../lib/readCache'
import {Link,useNavigate,useParams,useRouteLoaderData} from 'react-router'
// Inside a view page (src/app/views) this page's own ?view= is read and written as ?tab=.
import { useScopedSearchParams as useSearchParams } from '../../app/views/ViewPage'
import {PageHeading,Panel} from '../../components/Page'
import {TextField} from '../../components/TextField'
import {isGuest,type WorkspaceContext} from '../auth/gateway'
import {formatDateTime,formatDay} from '../shared/dates'
import {Pager} from '../shared/Pager'
import {RefreshButton} from '../shared/RefreshButton'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {HowThisWorks} from '../shared/HowThisWorks'
import { SlideSheet } from '../../components/stage/SlideSheet'
import type {FilesApi} from '../files/api'
import type {HandoffsApi,HandoffView,HandoffList,SubmissionOptions,PackageFile,PackageLink} from './api'
import {useHandoffDrafts,type Request} from './Drafts'
const path=(id:string)=>'/working-together/handoffs/'+id
const label=(state:string)=>state==='proposed'?'Waiting to be accepted':state==='changes_requested'?'Changes asked for':state==='cancelled'?'Withdrawn':state==='declined'?'Declined':'Accepted'
const short=(state:string)=>state==='proposed'?'Waiting':state==='changes_requested'?'Changes asked':label(state)
const tone=(state:string)=>state==='accepted'?'ok' as const:state==='proposed'?'info' as const:state==='changes_requested'?'warn' as const:'neutral' as const
const kb=(size:number)=>size<1024?size+' bytes':size<1048576?Math.round(size/1024)+' KB':(size/1048576).toFixed(1)+' MB'
const nextText=(h:HandoffView)=>h.state==='accepted'?'Accepted. The work continues in the next task.':h.state==='proposed'?`${h.receiverName??'The receiver'} accepts it, asks for changes or declines.`:h.state==='changes_requested'?`${h.senderName??'The sender'} reads the feedback and can send a new version.`:h.state==='cancelled'?'Withdrawn. There is nothing more to do.':'Declined. There is nothing more to do.'
function NextAction({h}:{h:HandoffView}){return <p className="handoff-next" role="status"><b>What happens next</b>{nextText(h)}</p>}
/** One handover as a row (a list item). */
export function HandoffSummary({h}:{h:HandoffView}){return <Row to={path(h.id)} icon={<PackageCheck size={18} strokeWidth={1.75}/>} title={h.package.output} meta={`${h.senderName??'Sender'} to ${h.receiverName??'receiver'}${h.receiverUnitName?' ('+h.receiverUnitName+')':''} · due ${formatDay(h.package.dueOn)}`} value={<StatusPill state={h.state} label={short(h.state)} tone={tone(h.state)}/>}/>}
function FilePreview({files,context,api}:{files:PackageFile[];context?:string;api?:FilesApi}){
 const[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function download(f:PackageFile){if(!api||!context)return;setBusy(true);setError('');try{const blob=await api.download(context,f.assetId),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await blob.arrayBuffer())),n=>n.toString(16).padStart(2,'0')).join('');if(blob.size!==f.size||digest!==f.sha256)throw new Error();const url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=f.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000)}catch{setError('Couldn\'t download this file, or it doesn\'t match the version sent. Refresh the page and try again.')}finally{setBusy(false)}}
 return <>{error?<p role="alert" className="handoff-alert">{error}</p>:null}<ul className="handoff-files">{files.map(f=><li key={f.assetId}><span><b>{f.name}</b> <span className="muted">· {f.mime==='application/pdf'?'PDF':f.mime==='image/png'?'PNG':'JPEG'} · {kb(f.size)}</span></span>{context?<Button variant="secondary" size="sm" disabled={busy||!api} aria-label={'Download '+f.name} onClick={()=>download(f)}>Download</Button>:null}</li>)}</ul></>
}
const host=(url:string)=>{try{return new URL(url).hostname.replace(/^www\./,'')}catch{return ''}}
const safeUrl=(url:string)=>/^https:\/\//i.test(url)?url:undefined
/** Links handed over: opened in a new tab, where the file's own sharing decides who can see it. */
function LinkList({links}:{links:PackageLink[]}){return <ul className="handoff-files handoff-linklist">{links.map(l=>{const href=safeUrl(l.url);return <li key={l.assetId}><span><b>{l.name}</b> <span className="muted">· {l.label||host(l.url)||'Link'} · Link, not a frozen copy</span></span>{href?<a className="button button--secondary button--sm" href={href} target="_blank" rel="noopener noreferrer" aria-label={'Open '+l.name+' (opens in a new tab)'}>Open<ExternalLink aria-hidden="true" size={16}/></a>:null}</li>})}</ul>}
async function execute(api:HandoffsApi,r:Request){if(r.kind==='submitWithTask'){
 // Not deployed yet: send the plain handover to the same head, without creating their task.
 const made=api.submitWithTask?await api.submitWithTask(r.input):'missing' as const
 if(made!=='missing')return made
 return api.submit({...r.input,nextTaskId:null,expectedNextVersion:null})}
 return r.kind==='submit'?api.submit(r.input):r.kind==='accept'?api.accept(r.input):api.respond(r.input)}
export function HandoffSubmission({api,sourceId,handoff,onSaved,onPendingChange,prefill,heading=true}:{api:HandoffsApi;sourceId:string;handoff?:HandoffView;onSaved?:(id:string)=>void;onPendingChange?:(pending:boolean)=>void;prefill?:{output?:string;dueOn?:string};heading?:boolean}){
 const navigate=useNavigate(),drafts=useHandoffDrafts(),key='send:'+sourceId+':'+(handoff?.id??'new'),cached=drafts?.get(key),pending=useRef<Request|null>(cached?.pending??null)
 const[fields,setFields]=useState<Record<string,string>>(cached?.fields??{output:handoff?.package.output??prefill?.output??'',criteria:handoff?.package.criteria??'',dueOn:handoff?.package.dueOn??prefill?.dueOn??'',reason:'',manifest:'',target:'',createTask:'1'}),[options,setOptions]=useState<SubmissionOptions|null>(),[error,setError]=useState(''),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(!!pending.current),[reload,setReload]=useState(0),[tried,setTried]=useState(false),[materialError,setMaterialError]=useState(false),formRef=useRef<HTMLFormElement>(null)
 useEffect(()=>{onPendingChange?.(busy||uncertain);return()=>onPendingChange?.(false)},[busy,uncertain,onPendingChange])
 useEffect(()=>{let live=true;void api.options(sourceId,handoff?.id).then(o=>{if(live){setOptions(o);if(!o){drafts?.delete(key);pending.current=null;setUncertain(false)}}}).catch(()=>{if(live){setOptions(undefined);setError('Couldn\'t load the files and people to pick from. Try again. What you typed is still here.')}});return()=>{live=false}},[api,sourceId,handoff?.id,key,drafts,reload])
 function change(name:string,value:string){if(name==='manifest'||name==='links')setMaterialError(false);const next={...fields,[name]:value};setFields(next);drafts?.set(key,{fields:next,pending:pending.current})}
 const allLinks=options?.links??[],manifestId=fields.manifest==='none'?'':fields.manifest||(handoff&&handoff.package.manifestHash===null?'':options?.manifests.find(m=>m.hash===handoff?.package.manifestHash)?.id||options?.manifests[0]?.id||'')
 const linkIds=fields.links!==undefined?fields.links.split(',').filter(id=>allLinks.some(l=>l.assetId===id)):handoff?allLinks.filter(l=>handoff.package.links?.some(x=>x.assetId===l.assetId)).map(l=>l.assetId):allLinks.map(l=>l.assetId)
 const toggleLink=(id:string,on:boolean)=>change('links',(on?[...linkIds.filter(x=>x!==id),id]:linkIds.filter(x=>x!==id)).join(','))
 ,targetKey=fields.target||options?.targets.find(t=>handoff&&t.receiverId===handoff.receiverId&&t.receiverUnitId===handoff.receiverUnitId&&t.nextTaskId===handoff.nextTaskId)?.key||options?.targets[0]?.key||''
 async function submit(e?:FormEvent){e?.preventDefault();if(!options)return;const target=options.targets.find(t=>t.key===targetKey);if(!pending.current&&formRef.current&&!formRef.current.checkValidity()){setTried(true);focusFirstInvalid(formRef.current);return}if(!pending.current&&(!manifestId&&!linkIds.length)){setError('');setMaterialError(true);document.getElementById('material-'+sourceId)?.focus();return}if(!pending.current&&(!target||!options.canSubmit)){setError('Choose who gets the work.');return}
 const withTask=!handoff&&!!api.submitWithTask&&!!target&&!target.nextTaskId&&fields.createTask!=='0',base={sourceTaskId:sourceId,receiverId:target!.receiverId,receiverUnitId:target!.receiverUnitId,manifestId:manifestId||null,linkIds,terms:{output:fields.output,criteria:fields.criteria,dueOn:fields.dueOn,reason:fields.reason},expectedSourceVersion:options.sourceVersion,requestId:crypto.randomUUID()}
 const request:Request=pending.current??(withTask?{kind:'submitWithTask' as const,input:base}:{kind:'submit' as const,input:{sourceTaskId:sourceId,receiverId:target!.receiverId,receiverUnitId:target!.receiverUnitId,manifestId:manifestId||null,linkIds,terms:{output:fields.output,criteria:fields.criteria,dueOn:fields.dueOn,reason:fields.reason},nextTaskId:target!.nextTaskId,expectedSourceVersion:options.sourceVersion,expectedNextVersion:target!.nextVersion,requestId:crypto.randomUUID(),...(handoff?{resubmission:{handoffId:handoff.id,expectedVersion:handoff.version}}:{})}});pending.current=request;const retained={...fields,manifest:manifestId||'none',links:linkIds.join(','),target:targetKey};setFields(retained);drafts?.set(key,{fields:retained,pending:request});setBusy(true);setError('');const r=await execute(api,request);setBusy(false)
 if(!r.ok){setError(r.error.message);setUncertain(r.error.retryable);if(!r.error.retryable){pending.current=null;drafts?.set(key,{fields:retained,pending:null})}return}pending.current=null;drafts?.delete(key);setUncertain(false);toast(handoff?'New version sent':request.kind!=='submitWithTask'?'Sent. They\'ll see it right away.':'createdTaskId' in r.value?'Sent. Their task is on their list, waiting for them to accept.':'Sent. Their task couldn\'t be created here. Ask them to add one.');if(onSaved)onSaved(r.value.handoffId);else void navigate(path(r.value.handoffId))}
 if(options===null)return <section className="handoff-send" aria-label="Pass this work on"><p className="handoff-next" role="status"><b>You can't hand this off yet</b>Only the person who set this task can hand it off, and only after it's marked done.</p></section>
 const manifest=options?.manifests.find(m=>m.id===manifestId)
 const retryLoad=()=>{setOptions(undefined);setError('');setReload(n=>n+1)}
 const target=options?.targets.find(t=>t.key===targetKey),withTask=!handoff&&!!api.submitWithTask&&!!target&&!target.nextTaskId
 const noFiles=!!options&&!options.manifests.length&&!allLinks.length,noTargets=!!options&&!options.targets.length
 const linked=options?.targets.filter(t=>t.nextTaskId)??[],heads=options?.targets.filter(t=>!t.nextTaskId)??[]
 const targetOption=(t:SubmissionOptions['targets'][number])=><option key={t.key} value={t.key}>{t.name}</option>
 return <section className="handoff-send" aria-label="Hand off this work">{heading?<><h3>{handoff?'Send a new version':'Hand off this work'}</h3><p className="muted">Pick the finished files or links and who gets them. It stays yours until they accept it.</p></>:null}
 {options===undefined?error?<InlineError title="Couldn't load the choices" description={error} onRetry={retryLoad} noDeveloper/>:<SectionLoader rows={2} label="Loading the choices"/>:<>
  {noFiles?<p className="handoff-next" role="status"><b>Add files or links first</b>Under Files and links, upload the files and press Finalize, or add a Drive, Docs or Sheets link.</p>:null}
  {noTargets?<p className="handoff-next" role="status"><b>No one to send it to yet</b>Heads of other committees show up here, and so does anyone whose task waits for this one. Ask a project manager if the list is empty.</p>:null}
  <form ref={formRef} className="handoff-form" noValidate data-tried={tried||undefined} onSubmit={submit}><fieldset disabled={busy||uncertain||!options.canSubmit}>
 <fieldset className="handoff-material" id={'material-'+sourceId} tabIndex={-1} aria-describedby={'material-hint-'+sourceId}><legend>What to include (files, links or both)</legend>
  {options.manifests.length||manifestId?<div className="form-field"><label htmlFor={'manifest-'+sourceId}>Finalized files</label><select id={'manifest-'+sourceId} value={manifestId||'none'} onChange={e=>change('manifest',e.target.value)}><option value="none">{options.manifests.length?'No files':'No finalized files yet'}</option>{manifestId&&!options.manifests.some(m=>m.id===manifestId)?<option value={manifestId}>Files you picked before</option>:null}{options.manifests.map(m=><option key={m.id} value={m.id}>{m.files.map(file=>file.name).slice(0,2).join(', ')||'Files'} · {m.files.length} {m.files.length===1?'file':'files'}</option>)}</select></div>:null}
  {manifest?<FilePreview files={manifest.files}/>:null}
  {allLinks.length?<div className="handoff-linkpick" role="group" aria-labelledby={'links-'+sourceId}><p className="handoff-linkpick__label" id={'links-'+sourceId}>Links</p>{allLinks.map(l=><label key={l.assetId} className="handoff-check"><input type="checkbox" checked={linkIds.includes(l.assetId)} onChange={e=>toggleLink(l.assetId,e.target.checked)}/><span><span className="handoff-linkname"><Link2 aria-hidden="true" size={16}/>{l.name}</span><span className="field-hint">{l.label||host(l.url)||'Link'}</span></span></label>)}</div>:null}
  <p className="field-hint" id={'material-hint-'+sourceId}>{allLinks.length?'A link is not a frozen copy. It opens the live file. Check that it is shared with them.':'Only links added under Files and links can be included.'}</p>
  {materialError?<p role="alert" className="handoff-alert handoff-alert--inline">Pick files or links to include.</p>:null}
 </fieldset>
 <div className="form-field"><label htmlFor={'target-'+sourceId}>Who gets it (required)</label><select id={'target-'+sourceId} required aria-describedby={'target-hint-'+sourceId} value={targetKey} onChange={e=>change('target',e.target.value)}><option value="">Choose a person</option>{fields.target&&!options.targets.some(t=>t.key===fields.target)?<option value={fields.target}>The person you picked before</option>:null}
  {linked.length?<optgroup label="Their task waits for this one">{linked.map(targetOption)}</optgroup>:null}{heads.length?<optgroup label="Committee heads">{heads.map(targetOption)}</optgroup>:null}</select>
  <p className="field-hint" id={'target-hint-'+sourceId}>{target?.nextTaskId?'Their linked task starts when they accept.':'Any head of another committee can receive it, even with no task on their side yet.'}</p></div>
 {withTask?<label className="handoff-check"><input type="checkbox" checked={fields.createTask!=='0'} onChange={e=>change('createTask',e.target.checked?'1':'0')}/><span>Also create a task for them<span className="field-hint">It lands on their task list, linked to this one, and starts when they accept. Without it, nothing shows up on their side.</span></span></label>:null}
 {(['output','criteria','dueOn','reason']as const).map(k=>k==='criteria'?<div className="form-field" key={k}><label htmlFor={'criteria-'+sourceId}>What counts as done? (required)</label><textarea placeholder="Example: All seats are numbered and the list is in the folder" id={'criteria-'+sourceId} required maxLength={8000} value={fields[k]} onChange={e=>change(k,e.target.value)}/></div>:<TextField placeholder={k==='output'?'Example: Final guest list':k==='dueOn'?undefined:'Example: Rows 5 to 9 still need a reply'} key={k} id={k+'-'+sourceId} label={k==='output'?'What you\'re handing off':k==='dueOn'?'Due date':'Note for them'} required type={k==='dueOn'?'date':'text'} maxLength={k==='output'?240:2000} value={fields[k]} onChange={e=>change(k,e.target.value)}/>)}
 {manifest?<details className="handoff-tech"><summary>Technical details</summary><p className="record-text muted">Files checksum (SHA-256): <code>{manifest.hash}</code>. Links have no checksum.</p></details>:null}
 </fieldset>
 {error?<p role="alert" className="handoff-alert">{error}</p>:null}
 <div className="handoff-acts">{uncertain?<Button variant="primary" pending={busy} pendingLabel="Sending…" onClick={()=>submit()}>Try again</Button>:<Button variant="primary" type="submit" pending={busy} pendingLabel="Sending…" disabled={!options.canSubmit||noFiles||noTargets}>{handoff?'Send the new version':'Send handover request'}</Button>}<RefreshButton disabled={busy||uncertain} onRefresh={retryLoad}/></div>
 {!options.canSubmit&&!noFiles&&!noTargets?<p className="muted handoff-why">Mark the task done first, and then you can send this.</p>:null}
 </form>
 </>}</section>
}
function Actions({api,h,onRefresh,onPending}:{api:HandoffsApi;h:HandoffView;onRefresh:()=>void;onPending:(p:boolean)=>void}){
 const drafts=useHandoffDrafts(),key='action:'+h.id,cached=drafts?.get(key),pending=useRef<Request|null>(cached?.pending??null),[reason,setReason]=useState(cached?.fields.reason??''),[checked,setChecked]=useState(false),[busy,setBusy]=useState(false),[uncertain,setUncertain]=useState(!!pending.current),[error,setError]=useState(''),[noteError,setNoteError]=useState(false),[accepting,setAccepting]=useState(false)
 useEffect(()=>{onPending(busy||uncertain);return()=>onPending(false)},[onPending,busy,uncertain]);useEffect(()=>setChecked(false),[h.version,h.revision])
 async function run(action:'accept'|'changes_requested'|'decline'|'cancel',sliding=false){if(!pending.current&&!reason.trim()){setNoteError(true);setError('');requestAnimationFrame(()=>{const el=document.getElementById('reason-'+h.id);if(el)focusFirstInvalid(el.parentElement??document)});return false}if(!pending.current&&action==='accept'&&!checked){setError('Tick the box to say you checked what was sent, then accept.');return false}
 const request=pending.current??(action==='accept'?{kind:'accept' as const,input:{handoffId:h.id,expectedVersion:h.version,expectedRevision:h.revision,notes:reason,requestId:crypto.randomUUID()}}:{kind:'respond' as const,input:{handoffId:h.id,action,expectedVersion:h.version,expectedRevision:h.revision,reason,requestId:crypto.randomUUID()}});pending.current=request;drafts?.set(key,{fields:{reason},pending:request});setBusy(true);setError('');const r=await execute(api,request);setBusy(false);if(!r.ok){setError(r.error.message);setUncertain(r.error.retryable);if(!r.error.retryable){pending.current=null;drafts?.set(key,{fields:{reason},pending:null})}if(r.error.kind==='permission_denied'){drafts?.delete(key);onRefresh()}return false}pending.current=null;drafts?.delete(key);setUncertain(false);if(sliding)return true;toast(action==='accept'?'Accepted. The work is yours now.':action==='changes_requested'?'Sent. They\'ll see what to change.':action==='decline'?'Declined. They\'ll see your note.':'Withdrawn.');onRefresh();return true}
 // Say what is missing first; the pop-up only opens on an answer that can be sent.
 const askAccept=()=>{if(reason.trim()&&checked)setAccepting(true);else void run('accept',true)}
 if(!h.canRespond&&!h.canWithdraw&&!pending.current)return null
 return <section className="handoff-respond" aria-labelledby={'respond-'+h.id}><h2 id={'respond-'+h.id}>{h.canRespond?'Your answer':'Change your request'}</h2><fieldset className="handoff-actions" disabled={busy||uncertain}><TextField placeholder={h.canRespond?'Example: Got it, I will start on Monday':'Example: I sent the wrong file'} id={'reason-'+h.id} label={h.canRespond?'Note for the sender':'Why are you withdrawing it?'} required maxLength={2000} value={reason} error={noteError?'Add a short note first.':undefined} onChange={e=>{setNoteError(false);setReason(e.target.value);drafts?.set(key,{fields:{reason:e.target.value},pending:pending.current})}}/>
 {h.canRespond?<label className="handoff-check"><input type="checkbox" checked={checked} onChange={e=>{setError('');setChecked(e.target.checked)}}/>I checked what was sent and what "done" means in version {h.revision}.</label>:null}</fieldset>
 {error?<p role="alert" className="handoff-alert">{error}</p>:null}
 <div className="handoff-acts">{uncertain?<Button variant="primary" pending={busy} pendingLabel="Trying again…" onClick={()=>run('accept')}>Try again</Button>:<>
  {h.canRespond?<><Button variant="primary" disabled={busy} onClick={askAccept}>Accept the work</Button><Button variant="secondary" disabled={busy} onClick={()=>run('changes_requested')}>Ask for changes</Button><Button variant="danger" disabled={busy} onClick={()=>run('decline')}>Decline</Button></>:null}
  {h.canWithdraw?<Button variant="danger" disabled={busy} onClick={()=>run('cancel')}>Withdraw it</Button>:null}</>}</div>
  {h.canRespond?<SlideSheet open={accepting} onClose={()=>setAccepting(false)} title="Accept this work?" description="Your committee takes it over from here, and the sender hears that you accepted." action="accept the work" doneLabel="Accepted" onConfirm={()=>run('accept',true)} onDone={()=>{toast('Accepted. The work is yours now.');onRefresh()}}/>:null}</section>
}
export function HandoffPage({api,files}:{api:HandoffsApi;files?:FilesApi}){
 const{handoffId=''}=useParams(),context=useRouteLoaderData('workspace')as WorkspaceContext,drafts=useHandoffDrafts(),[state,setState]=useState<{key:string;h:HandoffView|null;error:boolean}>(),[epoch,setEpoch]=useState(0),[pending,setPending]=useState(false)
 const refresh=()=>{setState(undefined);setEpoch(n=>n+1)}
 useEffect(()=>{let live=true;void api.read(handoffId).then(h=>{if(live){setState({key:handoffId+':'+epoch,h,error:false});if(!h)for(const key of drafts?.keys()??[])if(key.endsWith(':'+handoffId))drafts?.delete(key)}}).catch(()=>{if(live)setState({key:handoffId+':'+epoch,h:null,error:true})});return()=>{live=false}},[api,handoffId,drafts,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1),{paused:pending})
 const current=state?.key===handoffId+':'+epoch?state:undefined,h=current?.h
 if(!current)return <div className="handoff-page"><h1 className="visually-hidden">Handover request</h1><SectionLoader rows={4} label="Loading this handover"/></div>
 if(current.error)return <div className="handoff-page"><PageHeading title="Handover request"/><InlineError title="Couldn't load this handover" description="Check your connection and try again. What you typed is still here." onRetry={refresh}/></div>
 if(!h)return <div className="handoff-page"><PageHeading title="Handover request"/><StageEmptyState framed art="noAccess" title="You can't open this handover" description="It may have been withdrawn, or it isn't shared with you." action={<Link className="button button--secondary" to="/approve?view=handovers">All handover requests</Link>}/></div>
 return <div className="handoff-page">
  <Card raised className="handoff-title"><div className="handoff-title__top"><StatusPill state={h.state} label={label(h.state)} tone={tone(h.state)}/><span className="muted">Version {h.revision}</span></div>
   <h1>{h.package.output}</h1>
   <p className="handoff-route">{h.senderName??'Sender'} to {h.receiverName??'receiver'}{h.receiverUnitName?` (${h.receiverUnitName})`:''} · due {formatDay(h.package.dueOn)}</p>
   <NextAction h={h}/>
  </Card>
  <Card className="handoff-card" aria-labelledby="handoff-done-h"><h2 id="handoff-done-h">What "done" means</h2><p className="record-text">{h.package.criteria}</p>
   {h.package.files.length?<><h3>Files</h3><FilePreview files={h.package.files} context={h.state==='proposed'||h.state==='accepted'?h.package.downloadContext:undefined} api={files}/></>:null}
   {h.package.links?.length?<><h3>Links</h3><LinkList links={h.package.links}/><p className="field-hint handoff-linknote">These were saved as they were when sent. Each one opens the live file, and its own sharing decides who can see it.</p></>:null}
   <div className="handoff-links">{h.sourceTaskId?<Link className="button button--quiet button--sm" to={'/tasks/'+h.sourceTaskId}>Open the original task</Link>:null}{h.nextTaskId?<Link className="button button--secondary button--sm" to={'/tasks/'+h.nextTaskId}>{h.state==='accepted'?'Open the next task':'Open the agreed next task'}</Link>:null}</div>
   {h.receipt?<p className="handoff-receipt">Accepted by {h.receiverName??'the receiver'} on {formatDateTime(h.receipt.acceptedAt)} (version {h.receipt.revision}).{h.receipt.notes?<><br/><span className="record-text">{h.receipt.notes}</span></>:null}</p>:null}
   {h.package.manifestHash?<details className="handoff-tech"><summary>Technical details</summary><p className="record-text muted">Files checksum (SHA-256): <code>{h.package.manifestHash}</code>{h.package.links?.length?'. Links have no checksum.':''}</p></details>:null}
  </Card>
  <Actions key={h.id} api={api} h={h} onRefresh={refresh} onPending={setPending}/>
  {!isGuest(context)&&context.memberId===h.senderId&&h.sourceTaskId&&(h.canRevise||drafts?.get('send:'+h.sourceTaskId+':'+h.id)?.pending)?<Card className="handoff-card"><HandoffSubmission onSaved={refresh} api={api} sourceId={h.sourceTaskId} handoff={h} onPendingChange={setPending}/></Card>:null}
  <HowThisWorks><p>Marking a task Done doesn't pass it on. The sender stays responsible until the other person accepts.</p><p>A version is locked when you send it, and any changes go in a new one. Files are a fixed copy, but links open the live file, which can still change.</p></HowThisWorks>
  <Disclosure title="History" icon={<History size={18} strokeWidth={1.75}/>} meta={h.history.length}>
   <ol className="handoff-history">{h.history.map((x,n)=><li key={n}><p>Version {x.revision} · {x.action==='changes_requested'?'Changes asked for':stateLabel(x.action)}</p><p className="muted">{formatDateTime(x.recordedAt)}</p>{x.reason?<p className="record-text">{x.reason}</p>:null}</li>)}</ol>
   {h.revisions?.length?<ol className="handoff-history">{h.revisions.map(r=><li key={r.revision}><p>Version {r.revision} · due {formatDay(r.dueOn)}</p><p className="record-text">{r.output}</p><p className="record-text muted">{r.criteria}</p></li>)}</ol>:null}
  </Disclosure>
 </div>
}
function HandoffRows({api,termId,view,workId}:{api:HandoffsApi;termId:string;view:'incoming'|'outgoing'|'work';workId:string|null}){
 const[params,setParams]=useSearchParams(),n=Number(params.get('page')??1),page=Number.isSafeInteger(n)&&n>0&&n<=10000?n:1,[epoch,setEpoch]=useState(0),[state,setState]=useState<{key:string;r:HandoffList|null;error:boolean}>(),key=refreshKey(termId+view+workId+':'+page,epoch)
 useEffect(()=>followRead('handoffs.list',[termId,view,workId,page],()=>api.list(termId,view,workId,page),r=>setState({key,r,error:false}),()=>setState({key,r:null,error:true}),epoch),[api,termId,view,workId,page,key,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 const current=settled(state,key)
 if(!current)return <SectionLoader rows={2} label="Loading handovers"/>
 if(current.error)return <InlineError title="Couldn't load handovers" description="Check your connection and try again." onRetry={()=>setEpoch(n=>n+1)}/>
 if(!current.r)return <StageEmptyState level={3} compact art="noAccess" title="You can't see these handovers" description="Ask your committee head or a project manager if that seems wrong."/>
 return <>{view==='work'&&current.r.awaitingAcceptance?<p className="handoff-next"><b>Waiting</b>This task is waiting for a handover to be accepted. If you don't see one below, ask your committee head.</p>:null}
  {current.r.items.length?<RowList title={view==='work'?'Handovers for this task':view==='incoming'?'Passed to you':'You sent'} count={current.r.total} headingLevel={3}>{current.r.items.map(h=><HandoffSummary key={h.id} h={h}/>)}</RowList>
  :view==='work'?<p className="muted">Nothing passed on from this task yet.</p>
  :<StageEmptyState level={3} compact art="allDone" title={view==='incoming'?'Nothing passed to you yet':'You haven\'t passed anything on yet'} description="You'll see it here when a finished task moves from one committee to another. To start one, open a finished task and choose Pass this work on." action={<Link className="button button--secondary" to="/tasks">My tasks</Link>}/>}
  <Pager label="Handover pages" page={page} total={current.r.total} onMove={next=>setParams(p=>{p.set('page',String(next));return p})}/></>
}
export function HandoffsPage({api}:{api:HandoffsApi}){const context=useRouteLoaderData('workspace')as WorkspaceContext,[params,setParams]=useSearchParams(),view=params.get('view')==='outgoing'?'outgoing':'incoming';return <div className="handoff-page"><PageHeading title="Handover requests" description="This is finished work one committee passes to another. It becomes theirs when they accept it."/>
 <SegmentedTabs label="Show" idPrefix="handoff" value={view} onChange={v=>setParams({view:v})} options={[{value:'incoming',label:'Passed to you'},{value:'outgoing',label:'You sent'}]}/>
 <div className="handoff-list" role="tabpanel" id={'handoff-panel-'+view} aria-labelledby={'handoff-tab-'+view}><HandoffRows key={context.termId+('memberId'in context?context.memberId:context.guestAccessId)+view} api={api} termId={context.termId} view={view} workId={null}/></div>
 <RowList title="Also here"><Row to="/working-together" icon={<ArrowRightLeft size={18} strokeWidth={1.75}/>} title="Requests between committees" meta="Ask another committee to do part of a deliverable"/></RowList></div>}
/** The handovers for one task, and (when it can be sent) the form. bare: no panel heading, for the task page's own section. */
export function TaskHandoffs({api,termId,id,canStart,onPendingChange,prefill,bare=false}:{api:HandoffsApi;termId:string;id:string;canStart:boolean;onPendingChange?:(p:boolean)=>void;prefill?:{output?:string;dueOn?:string};bare?:boolean}){const body=<><HandoffRows api={api} termId={termId} view="work" workId={id}/>{canStart?<HandoffSubmission api={api} sourceId={id} prefill={prefill} onPendingChange={onPendingChange}/>:null}</>;return bare?<div className="handoff-embed">{body}</div>:<Panel title="Pass this work on"><p className="muted">Passing work on doesn't change who owns this task.</p>{body}</Panel>}
