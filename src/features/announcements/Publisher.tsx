import {useEffect,useRef,useState} from 'react'
import {Link,useRouteLoaderData} from 'react-router'
import {ChevronLeft} from 'lucide-react'
import {TextField,TextAreaField,SelectField} from '../../components/TextField'
import {Button,Disclosure,SegmentedTabs,confirmSheet,toast} from '../../components/stage'
import {InlineError,NoAccessState,Skeleton,StageEmptyState} from '../../components/stage/states'
import {isGuest,type WorkspaceContext} from '../auth/gateway'
import {forgetRecordDrafts} from '../auth/draftScope'
import {useFinDecision} from '../finance/DecisionMemory'
import {validBulletin,type AnnouncementsApi,type AnnouncementCommand,type Bulletin,type Configuration,type Options,type PublisherAccess as Access,type Review,type Target} from './api'
import {formatDateTime,formatDay} from '../shared/dates'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {PublisherAccess} from './PublisherAccess'
import './announcements.css'

const fresh:Bulletin={version:2,title:'',body:'',requiredAck:false,pinned:false,expiresAt:'2027-04-18T15:59:59Z',attachments:[],guests:[]}
const serialize=(v:Bulletin)=>JSON.stringify(v)

function Summary({value,title,options}:{value:Bulletin|null;title:string;options:Options}){
 return <section className="ann-summary"><h4>{title}</h4>{value?<>
  <p className="ann-summary__title">{value.title}</p>
  <p className="announcement-body">{value.body}</p>
  <p className="ann-meta">{value.requiredAck?'Readers confirm they\'ve read it':'No read confirmation'} · {value.pinned?'Pinned until it expires':'Not pinned'} · Shown until {formatDateTime(value.expiresAt)}</p>
  <p className="ann-meta">Files: {(value.attachments??[]).map(id=>options.attachments.find(a=>a.id===id)?.name??'A file you can no longer open').join(', ')||'None'}. Guests: {(value.guests??[]).map(id=>options.guests.find(g=>g.id===id)?.name??'A guest who is no longer available').join(', ')||'None'}.</p>
 </>:<p className="ann-meta">Nothing published yet.</p>}</section>
}

export function AnnouncementPublisher({api}:{api:AnnouncementsApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return isGuest(c)?<section className="ann ann--publish"><NoAccessState title="Guests can't publish announcements" description="Only core team members with publishing access can post here."/></section>:<PublisherHub key={c.termId+c.termMembershipId} api={api} term={c.termId} identity={c.termMembershipId} access={c}/>}

type Pane='write'|'access'

function PublisherHub({api,term,identity,access}:{api:AnnouncementsApi;term:string;identity:string;access:WorkspaceContext}){
 const[options,setOptions]=useState<Options|null>(null),[selected,setSelected]=useState(''),[data,setData]=useState<Configuration|null>(null),[state,setState]=useState('loading'),[epoch,setEpoch]=useState(0),[revision,setRevision]=useState(0),[locked,setLocked]=useState(false)
 const[publishers,setPublishers]=useState<Access|null>(null),[pane,setPane]=useState<Pane>('write')
 const target=options?.targets.find(t=>t.kind+':'+t.id===selected),record='bulletin-'+term+'-'+selected.replace(':','-'),dirtyRef=useRef(false),remount=useRef(false)
 useEffect(()=>{let live=true;setState('loading');void api.options(term).then(async o=>{if(!live)return;setOptions(o);const t=o.targets.find(t=>t.kind+':'+t.id===selected);if(selected&&!t){forgetRecordDrafts(record);setData(null);setState('denied');return}if(t){const v=await api.read(term,t);if(live){setData(v);if(remount.current){remount.current=false;setRevision(n=>n+1)}}}if(live)setState('ready')}).catch(e=>{if(!live)return;if(e?.denied){forgetRecordDrafts(record);setData(null);setOptions(null);setState('denied')}else setState('error')});return()=>{live=false}},[api,term,selected,epoch,record,access])
 // Full admins also manage who can post; everyone else gets null and sees only the writing tools.
 useEffect(()=>{let live=true;void api.publishers?.(term).then(v=>{if(live)setPublishers(v??null)});return()=>{live=false}},[api,term])
 useAutoRefresh(()=>setEpoch(n=>n+1),{paused:locked})
 useEffect(()=>()=>forgetRecordDrafts(record),[record])
 const manageAccess=!!publishers&&!!api.setPublisher&&state!=='denied'
 function chooseAudience(next:string){
  void (async()=>{
   if(dirtyRef.current&&!await confirmSheet({title:'Switch audience?',body:'Your unsaved changes to this announcement will be lost.',confirmLabel:'Discard and switch',cancelLabel:'Keep editing',tone:'danger'}))return
   dirtyRef.current=false;setSelected(next);setData(null)
  })()
 }
 return <section className="ann ann--publish">
  <Link className="ann-back" to="/announcements"><ChevronLeft className="icon" size={18} strokeWidth={2} aria-hidden="true"/>Announcements</Link>
  <header className="ann-head"><div><h1>Write an announcement</h1><p>Write a draft and check it, then publish it to your audience.</p></div></header>
  {manageAccess?<div className="ann-panes"><SegmentedTabs size="sm" label="Publishing" idPrefix="ann" value={pane} onChange={setPane} options={[{value:'write',label:'Write'},{value:'access',label:'Who can post'}]}/></div>:null}

  <div id="ann-panel-write" role={manageAccess?'tabpanel':undefined} aria-labelledby={manageAccess?'ann-tab-write':undefined} hidden={pane!=='write'}>
   {state==='error'?<InlineError title="Couldn't load publishing" description="What you typed is still here. Check your connection and then try again." onRetry={()=>setEpoch(n=>n+1)}/>:null}
   {state==='denied'?<p className="ann-notice" role="alert">Your unsaved draft was cleared because your publishing access changed.</p>:null}
   {!options&&state==='loading'?<Skeleton rows={3} variant="lines" label="Loading publishing"/>:null}
   {options&&state!=='denied'?options.targets.length?<div className="ann-audience">
    <SelectField id="bulletin-audience" label="Who is this for?" value={selected} disabled={locked||state!=='ready'&&!data} onChange={e=>chooseAudience(e.target.value)}>
     <option value="">Choose an audience</option>{options.targets.map(t=><option key={t.kind+t.id} value={t.kind+':'+t.id}>{t.name}</option>)}
    </SelectField>
   {!selected?<StageEmptyState compact title="Choose an audience to start" description="Pick who it's for to open the draft, check and publish steps."/>:null}</div>:<StageEmptyState art="noAccess" title="You can't post announcements yet" description="Ask a PM to give you publishing access."/>:null}
   {target&&data&&options&&state!=='denied'?<PublisherDraft key={selected+':'+revision} api={api} term={term} identity={identity} record={record} target={target} data={data} options={options} disabled={state==='error'} onLock={setLocked} onDirty={value=>{dirtyRef.current=value}} refresh={()=>setEpoch(n=>n+1)} denied={()=>{forgetRecordDrafts(record);setData(null);setState('denied');setLocked(false)}} saved={published=>{toast(published?'Announcement published':'Draft saved. Readers still see the published version.');remount.current=true;setEpoch(n=>n+1)}}/>:null}
  </div>

  {manageAccess?<div id="ann-panel-access" role="tabpanel" aria-labelledby="ann-tab-access" hidden={pane!=='access'}>
   <PublisherAccess api={api} term={term} self={identity} initial={publishers} changed={()=>setEpoch(n=>n+1)}/>
  </div>:null}
 </section>
}

function PublisherDraft({api,term,identity,record,target,data,options,disabled,onLock,onDirty,refresh,denied,saved}:{api:AnnouncementsApi;term:string;identity:string;record:string;target:Target;data:Configuration;options:Options;disabled:boolean;onLock:(v:boolean)=>void;onDirty:(v:boolean)=>void;refresh:()=>void;denied:()=>void;saved:(v:boolean)=>void}){
 const draft=data.drafts[0],privateDraft=draft&&!draft.publishedVersionId?draft:null,initial=serialize(privateDraft?.definition??data.definition??fresh),alive=useRef(true)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 const runner={run:async(command:AnnouncementCommand,key:string)=>{const r=await api.run(command,key);if(alive.current&&!r.ok){if(r.error.kind==='permission_denied')denied();else if(r.error.kind==='stale_version')refresh()}return r}}
 const m=useFinDecision(runner,record+':'+identity,{definition:initial,baseline:initial,base:String(privateDraft?.baseVersion??data.version),version:String(draft?.version??0),baselineBase:String(privateDraft?.baseVersion??data.version),baselineVersion:String(draft?.version??0),rollback:privateDraft?.rollbackVersionId??'',baselineRollback:privateDraft?.rollbackVersionId??'',reason:''}),value=JSON.parse(m.fields.definition)as Bulletin
 const[review,setReview]=useState<{value:Review;signature:string}|null>(null),[confirm,setConfirm]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[history,setHistory]=useState(data.history),[before,setBefore]=useState(data.nextBefore)
 const dirty=m.fields.definition!==m.fields.baseline||m.fields.base!==m.fields.baselineBase||m.fields.version!==m.fields.baselineVersion||m.fields.rollback!==m.fields.baselineRollback,stale=Number(m.fields.base)!==data.version||Number(m.fields.version)!==(draft?.version??0),valid=validBulletin(value),signature=JSON.stringify([m.fields.definition,m.fields.base,m.fields.version,m.fields.rollback,draft?.draftId,data.version]),current=review?.signature===signature?review.value:null,locked=disabled||m.locked||busy
 useEffect(()=>onLock(m.locked||busy),[m.locked,busy,onLock])
 useEffect(()=>onDirty(dirty||!!m.fields.reason),[dirty,m.fields.reason,onDirty])
 function replace(next:Bulletin,rollback=''){m.change({...m.fields,definition:serialize(next),rollback});setReview(null);setConfirm(false)}
 /** Resolves false when nothing was saved, so the button skips its success beat. */
 async function run(command?:AnnouncementCommand):Promise<boolean>{const kind=m.pending?.command.action??command?.action;const r=await m.run(command);if(r&&alive.current){saved(kind==='publish');return true}return false}
 async function inspect(){if(!privateDraft||dirty||stale)return false;setBusy(true);setReview(null);setConfirm(false);setError('');try{const r=await api.preview(privateDraft.draftId);if(alive.current){setReview({value:r,signature});window.setTimeout(()=>document.getElementById('bulletin-review')?.scrollIntoView({block:'start',behavior:window.matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'}),0)}return true}catch(e){if(alive.current){setError('Couldn\'t load the review. Try again.');if((e as{denied?:boolean}).denied)denied()}return false}finally{if(alive.current)setBusy(false)}}
 const change=(patch:Partial<Bulletin>)=>replace({...value,...patch})
 const save=()=>run({action:'save',term,target,definition:value,baseVersion:Number(m.fields.base),version:Number(m.fields.version),rollbackVersionId:m.fields.rollback||null})
 return <div className="ann-draft" data-unsaved-changes={dirty||!!m.fields.reason} data-pending-command={m.locked||busy}>
  <fieldset className="ann-fields card" disabled={locked}>
   <legend className="visually-hidden">Draft for {target.name}</legend>
   <p className="ann-fields__for">Draft for <b>{target.name}</b></p>
   <TextField id="bulletin-title" label="Title" value={value.title} maxLength={200} onChange={e=>change({title:e.target.value})}/>
   <TextAreaField id="bulletin-body" label="Announcement text" hint="Use plain text and keep it short. Say what changed and what people should do." rows={7} maxLength={10000} value={value.body} onChange={e=>change({body:e.target.value})}/>
   <div className="ann-checks">
    <label><input type="checkbox" checked={value.requiredAck} onChange={e=>change({requiredAck:e.target.checked})}/><span>Ask readers to confirm they've read it</span></label>
    <label><input type="checkbox" checked={value.pinned} onChange={e=>change({pinned:e.target.checked})}/><span>Pin it until it expires</span></label>
   </div>
   <TextField id="bulletin-expiry" label="Show until" hint="It stays up until the end of that day, Manila time." type="date" value={value.expiresAt.slice(0,10)} onChange={e=>change({expiresAt:e.target.value+'T15:59:59Z'})}/>
   <Disclosure title="Files and guests" meta={String((value.attachments?.length??0)+(value.guests?.length??0))}>
    <p className="ann-meta">Attaching a file doesn't change who can open it. Also, you can only add guests you've invited.</p>
    <fieldset className="ann-checks"><legend>Files</legend>{options.attachments.length?options.attachments.map(a=><label key={a.id}><input type="checkbox" checked={value.attachments?.includes(a.id)??false} onChange={e=>change({version:2,guests:value.guests??[],attachments:e.target.checked?[...(value.attachments??[]),a.id]:(value.attachments??[]).filter(id=>id!==a.id)})}/><span>{a.name} <span className="ann-meta-inline">({a.workTitle})</span></span></label>):<p className="ann-meta">No files available to attach.</p>}{(value.attachments??[]).filter(id=>!options.attachments.some(a=>a.id===id)).map(id=><Button key={id} variant="quiet" size="sm" onClick={()=>change({version:2,guests:value.guests??[],attachments:value.attachments?.filter(x=>x!==id)})}>Remove a file you can no longer open</Button>)}</fieldset>
    <fieldset className="ann-checks"><legend>Your guests</legend>{options.guests.length?options.guests.map(g=><label key={g.id}><input type="checkbox" checked={value.guests?.includes(g.id)??false} onChange={e=>change({version:2,attachments:value.attachments??[],guests:e.target.checked?[...(value.guests??[]),g.id]:(value.guests??[]).filter(id=>id!==g.id)})}/><span>{g.name} <span className="ann-meta-inline">(invite ends {formatDay(g.expiresAt)})</span></span></label>):<p className="ann-meta">You haven't invited any guests.</p>}{(value.guests??[]).filter(id=>!options.guests.some(g=>g.id===id)).map(id=><Button key={id} variant="quiet" size="sm" onClick={()=>change({version:2,attachments:value.attachments??[],guests:value.guests?.filter(x=>x!==id)})}>Remove a guest who is no longer available</Button>)}</fieldset>
   </Disclosure>
  </fieldset>
  {!valid?<p className="ann-meta ann-hint">Add a title, plain text (no formatting codes) and a date. You can attach up to 10 files and 20 guests.</p>:null}
  {stale?<section className="ann-stale card" role="alert"><h3>Someone changed this announcement while you were editing</h3><p className="ann-meta">Compare the versions before you continue.</p><Summary title="Published now" value={data.definition} options={options}/><Summary title="Saved draft" value={draft?.definition??null} options={options}/><Summary title="Your version" value={value} options={options}/><Button variant="secondary" disabled={locked} onClick={()=>{m.change({...m.fields,base:String(data.version),version:String(draft?.version??0),rollback:''});setReview(null);setConfirm(false)}}>Keep my version</Button></section>:null}
  <div className="ann-actions">
   <Button variant="secondary" disabled={locked||stale||!valid} onClick={save} pendingLabel="Saving…" successLabel="Saved">Save draft</Button>
   <Button variant="secondary" disabled={locked||stale||dirty||!privateDraft||!valid} onClick={inspect} pendingLabel="Loading…">Check before publishing</Button>
  </div>
  {dirty&&privateDraft?<p className="ann-meta ann-hint">Save your changes, then check them before publishing.</p>:null}
  {current?<section className="ann-review card card--raised" id="bulletin-review" aria-labelledby="bulletin-review-title">
   <h3 id="bulletin-review-title">Check and publish</h3>
   <p className="ann-meta">Audience: {target.name}. If you changed the text, readers are asked to confirm again.</p>
   <div className="ann-compare"><Summary title="Before" value={current.previous} options={options}/><Summary title="After" value={current.proposed} options={options}/></div>
   <TextField id="bulletin-reason" label="Why are you publishing this?" maxLength={2000} disabled={locked} value={m.fields.reason} onChange={e=>m.change({...m.fields,reason:e.target.value})}/>
   <div className="ann-checks"><label><input type="checkbox" disabled={locked} checked={confirm} onChange={e=>setConfirm(e.target.checked)}/><span>I've checked the announcement and who it goes to</span></label></div>
   <Button disabled={locked||stale||dirty||current.stale||!confirm||!m.fields.reason.trim()} pendingLabel="Publishing…" successLabel="Published" onClick={()=>privateDraft?run({action:'publish',draftId:privateDraft.draftId,version:privateDraft.version,reviewHash:current.reviewHash,reason:m.fields.reason}):undefined}>Publish announcement</Button>
  </section>:null}
  {m.pending?<Button variant="secondary" disabled={m.busy||disabled} onClick={()=>run()} pendingLabel="Trying…" successLabel="Done">Try again</Button>:null}
  {m.error||error?<p className="ann-notice" role="alert">{m.error||error} What you typed is still here.</p>:null}
  <Disclosure title="Past versions" meta={String(history.length)}>
   <p className="ann-meta">Restoring copies an old version into your draft. To make it live, save it, check it and publish it.</p>
   {history.map(h=><section className="ann-version" key={h.id}><h4>Version {h.version}</h4><p className="ann-meta">{h.reason}</p>{h.supported?<Summary title="This version" value={h.definition} options={options}/>:<p className="ann-meta">This version is too old to restore.</p>}<Button variant="secondary" disabled={locked||!h.supported} onClick={()=>{replace(h.definition,h.id);toast('Version '+h.version+' copied into your draft')}}>Restore version {h.version}</Button></section>)}
   {before?<Button variant="quiet" disabled={locked} pendingLabel="Loading…" onClick={()=>{setBusy(true);return api.read(term,target,before).then(v=>{if(alive.current){setHistory([...history,...v.history]);setBefore(v.nextBefore)}return true}).catch(()=>{setError('Couldn\'t load older versions. Try again.');return false}).finally(()=>{if(alive.current)setBusy(false)})}}>Show older versions</Button>:null}
  </Disclosure>
 </div>
}
