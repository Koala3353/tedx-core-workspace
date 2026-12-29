import {useEffect,useState} from 'react'
import {flushSync} from 'react-dom'
import {useNavigate,useParams,useRouteLoaderData,useSearchParams} from 'react-router'
import {TextField,TextAreaField,SelectField} from '../../components/TextField'
import {Button,Disclosure,SegmentedTabs,confirmSheet,toast} from '../../components/stage'
import {InlineError,NoAccessState,SectionLoader,StageEmptyState} from '../../components/stage/states'
import {addDays} from '../timeline/dates'
import {manilaToday} from '../../lib/format'
import {isGuest,type WorkspaceContext} from '../auth/gateway'
import {forgetRecordDrafts} from '../auth/draftScope'
import {useFinDecision} from '../finance/DecisionMemory'
import {validBulletin,type Announcement,type AnnouncementsApi,type AnnouncementCommand,type Bulletin,type Options,type PublisherAccess as Access,type Target} from './api'
import {PublisherAccess} from './PublisherAccess'
import './announcements.css'

const endOf=(day:string)=>day+'T15:59:59Z'
const blank=():Bulletin=>({version:2,title:'',body:'',requiredAck:false,pinned:false,expiresAt:endOf(addDays(manilaToday(),30)),attachments:[],guests:[]})
const key=(t:Pick<Target,'kind'|'id'>)=>t.kind+':'+t.id
const people=(n:number)=>n===1?'1 person':n+' people'

export function AnnouncementPublisher({api}:{api:AnnouncementsApi}){
 const c=useRouteLoaderData('workspace')as WorkspaceContext,{announcementId}=useParams()
 return isGuest(c)?<section className="ann ann--publish"><NoAccessState title="Guests can't post announcements" description="Only core team members can post here."/></section>
  :<Write key={c.termId+(announcementId??'new')} api={api} term={c.termId} self={c.termMembershipId} id={announcementId}/>
}

/** New announcement, or changes to one that is already up. PMs also choose who else can post. */
function Write({api,term,self,id}:{api:AnnouncementsApi;term:string;self:string;id?:string}){
 const[options,setOptions]=useState<Options|null>(null),[row,setRow]=useState<Announcement|null>(null),[failed,setFailed]=useState(false),[epoch,setEpoch]=useState(0)
 const[publishers,setPublishers]=useState<Access|null>(null),[params,setParams]=useSearchParams(),pane=params.get('view')==='access'?'access':'write'
 useEffect(()=>{let live=true;setFailed(false);void Promise.all([api.options(term),id?api.detail(term,id):null]).then(([o,a])=>{if(live){setOptions(o);setRow(a)}}).catch(()=>{if(live)setFailed(true)});return()=>{live=false}},[api,term,id,epoch])
 // Full admins also manage who can post; everyone else gets null and sees only the form.
 useEffect(()=>{if(id)return;let live=true;void api.publishers?.(term).then(v=>{if(live)setPublishers(v??null)});return()=>{live=false}},[api,term,id])
 const tabs=!!publishers&&!!api.setPublisher
 return <section className="ann ann--publish">
  <header className="ann-head"><h1>{id?'Edit announcement':'New announcement'}</h1></header>
  {tabs?<SegmentedTabs size="sm" label="Announcements" idPrefix="ann" value={pane} onChange={v=>setParams(v==='access'?{view:'access'}:{},{replace:true})} options={[{value:'write',label:'Write'},{value:'access',label:'Who can post'}]}/>:null}
  <div id="ann-panel-write" role={tabs?'tabpanel':undefined} aria-labelledby={tabs?'ann-tab-write':undefined} hidden={tabs&&pane!=='write'}>
   {failed?<InlineError title="Couldn't open this" description="Check your connection, then try again." onRetry={()=>setEpoch(n=>n+1)}/>
   :!options?<SectionLoader rows={3} label="Opening the form"/>
   :id&&!row?.edit?<NoAccessState title="You can't edit this announcement" description="It may have been removed. Otherwise, ask the person who posted it to make the change."/>
   :!options.targets.length?<StageEmptyState art="noAccess" title="You can't post announcements yet" description="Committee heads can post to their committee, and PMs can post to everyone. If you need to post too, ask a PM to allow it."/>
   :<Form key={row?.version} api={api} term={term} options={options} row={row}/>}
  </div>
  {tabs?<div id="ann-panel-access" role="tabpanel" aria-labelledby="ann-tab-access" hidden={pane!=='access'}><PublisherAccess api={api} term={term} self={self} initial={publishers} changed={()=>setEpoch(n=>n+1)}/></div>:null}
 </section>
}

function Form({api,term,options,row}:{api:AnnouncementsApi;term:string;options:Options;row:Announcement|null}){
 const navigate=useNavigate(),record='announcement:'+(row?.id??'new')
 const start=row?.edit?{...blank(),...row.edit,version:2 as const}:blank()
 const m=useFinDecision<AnnouncementCommand,{version:number;id?:string}>(api,record,{target:options.targets.length===1?key(options.targets[0]):'',definition:JSON.stringify(start),start:JSON.stringify(start)})
 const[tried,setTried]=useState(false),[done,setDone]=useState(false)
 const value=JSON.parse(m.fields.definition)as Bulletin,target=options.targets.find(t=>key(t)===m.fields.target)
 const change=(patch:Partial<Bulletin>)=>m.change({...m.fields,definition:JSON.stringify({...value,...patch})})
 const today=manilaToday(),day=value.expiresAt.slice(0,10),marks=/[<>]/,audience=row?.audience.name??target?.name
 const posted=row?.audience.kind==='core'?options.targets.find(t=>t.kind==='term')?.telegram:undefined
 const errors={target:!row&&!target?'Choose who this is for.':'',title:!value.title.trim()?'Add a title.':marks.test(value.title)?'Take out the < and > signs.':'',body:!value.body.trim()?'Write the announcement.':marks.test(value.body)?'Take out the < and > signs.':'',day:!day?'Choose a date.':day<today?'Choose today or a later date.':''}
 const shown=(k:keyof typeof errors)=>tried&&errors[k]?errors[k]:undefined
 const dirty=m.fields.definition!==m.fields.start
 const pick=(name:'attachments'|'guests',item:string,on:boolean)=>change({[name]:on?[...(value[name]??[]),item]:value[name]?.filter(x=>x!==item)})

 // Nothing is left to save, so the "unsaved changes" question stays away.
 function leave(){flushSync(()=>setDone(true));forgetRecordDrafts(record)}
 async function send(command?:AnnouncementCommand){
  const result=await m.run(command)
  if(!result)return false
  leave()
  toast(row?'Changes saved':'Posted to '+(audience??'your team'))
  void navigate('/announcements/'+(result.id??row?.id??''),{replace:true})
  return true
 }
 async function submit(){
  setTried(true)
  const wrong=(['target','title','body','day']as const).find(k=>errors[k])
  if(wrong){document.getElementById('announcement-'+wrong)?.focus();return false}
  const definition={...value,title:value.title.trim(),body:value.body.trim()}
  if(!validBulletin(definition)){toast('Check the title and the text, then try again.',{tone:'error'});return false}
  if(row)return send({action:'edit',term,id:row.id,definition,version:row.version})
  if(!target)return false
  const reach=target.people===undefined?'':target.people?people(target.people)+' will get a notification.':'Nobody else is in this group yet, so nobody will be notified.'
  if(!await confirmSheet({title:'Post to '+target.name+'?',body:reach+(target.telegram?' It will also be posted in '+target.telegram+' on Telegram within about 15 minutes.':''),confirmLabel:'Post',cancelLabel:'Keep editing'}))return false
  return send({action:'post',term,target:{kind:target.kind,id:target.id},definition})
 }

 return <form className="ann-form" noValidate onSubmit={e=>e.preventDefault()} data-unsaved-changes={dirty&&!done} data-pending-command={m.locked}>
  <fieldset className="ann-fields" disabled={m.locked}>
   <legend className="visually-hidden">Announcement</legend>
   {row||options.targets.length===1?<p className="ann-for">For <b>{audience}</b></p>
    :<SelectField id="announcement-target" label="Who is this for?" value={m.fields.target} error={shown('target')} onChange={e=>m.change({...m.fields,target:e.target.value})}>
     <option value="">Choose a group</option>
     {options.targets.map(t=><option key={key(t)} value={key(t)}>{t.name}</option>)}
    </SelectField>}
   <TextField placeholder="Example: General assembly moved to Friday" id="announcement-title" label="Title" value={value.title} maxLength={200} error={shown('title')} onChange={e=>change({title:e.target.value})}/>
   <TextAreaField placeholder="Example: We will meet at 6 PM instead of 5 PM. Please bring your committee updates." id="announcement-body" label="Message" hint="Say what changed and what people should do." rows={6} maxLength={10000} value={value.body} error={shown('body')} onChange={e=>change({body:e.target.value})}/>
   <TextField id="announcement-day" label="Show until" type="date" min={today} value={day} error={shown('day')} onChange={e=>change({expiresAt:endOf(e.target.value)})}/>
   <div className="ann-checks">
    <label><input type="checkbox" checked={value.requiredAck} onChange={e=>change({requiredAck:e.target.checked})}/><span>Ask people to confirm they've read it</span></label>
    <label><input type="checkbox" checked={value.pinned} onChange={e=>change({pinned:e.target.checked})}/><span>Keep it at the top of the list</span></label>
   </div>
   {options.attachments.length||options.guests.length?<Disclosure title="Files and guests" meta={String((value.attachments?.length??0)+(value.guests?.length??0))}>
    {options.attachments.length?<fieldset className="ann-checks"><legend>Files</legend><p className="ann-meta">People can only open the files they already have access to.</p>{options.attachments.map(a=><label key={a.id}><input type="checkbox" checked={value.attachments?.includes(a.id)??false} onChange={e=>pick('attachments',a.id,e.target.checked)}/><span>{a.name} <span className="ann-meta-inline">from {a.workTitle}</span></span></label>)}</fieldset>:null}
    {options.guests.length?<fieldset className="ann-checks"><legend>Guests you invited</legend>{options.guests.map(g=><label key={g.id}><input type="checkbox" checked={value.guests?.includes(g.id)??false} onChange={e=>pick('guests',g.id,e.target.checked)}/><span>{g.name}</span></label>)}</fieldset>:null}
   </Disclosure>:null}
  </fieldset>
  {row?<p className="ann-meta">People won't be notified again.{value.requiredAck?' If you change the title, message or files, they\'re asked to confirm it again.':''}{posted?` The post in ${posted} on Telegram changes too.`:''}</p>:target?.kind==='unit'?<p className="ann-meta">Everyone in {target.name} and the PMs can see it.</p>:target?.telegram?<p className="ann-meta">It will also be posted in {target.telegram} on Telegram.</p>:null}
  {m.error?<p className="ann-notice" role="alert">{m.error}</p>:null}
  <div className="ann-actions">
   {m.pending?<Button disabled={m.busy} onClick={()=>send()} pendingLabel="Trying…" successLabel="Done">Try again</Button>
    :<Button disabled={m.locked||!!row&&!dirty} onClick={submit} pendingLabel={row?'Saving…':'Posting…'} successLabel={row?'Saved':'Posted'}>{row?'Save changes':'Post announcement'}</Button>}
   <Button variant="quiet" disabled={m.locked} onClick={()=>{leave();void navigate(row?'/announcements/'+row.id:'/announcements')}}>Cancel</Button>
  </div>
 </form>
}
