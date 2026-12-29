import {useRef,useState} from 'react'
import {PersonPicker,personOptions} from '../../components/list'
import {formatDateTime} from '../shared/dates'
import {labelPeople,usePeopleOptions} from '../people/peopleOptions'
import {Avatar,Button,SelectField,confirmSheet,toast} from '../../components/stage'
import type {AnnouncementsApi,PublisherAccess as Access,PublisherCommand} from './api'

/**
 * Full admins only: allow someone to post announcements to an audience, or stop it. The page
 * loads `initial` (null for everyone else, so nothing renders) and this keeps it current.
 */
export function PublisherAccess({api,term,self,initial,changed}:{api:AnnouncementsApi;term:string;self:string;initial:Access|null;changed:()=>void}){
 const[access,setAccess]=useState<Access|null>(initial),[person,setPerson]=useState(''),[audience,setAudience]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
 const pending=useRef<{signature:string;key:string}|null>(null)
 const labels=usePeopleOptions(term).people
 if(!access||!api.setPublisher)return null
 const people=access.people.filter(p=>p.membershipId!==self),chosenPerson=people.find(p=>p.membershipId===person),chosenAudience=access.audiences.find(a=>a.kind+':'+a.id===audience)
 const already=!!chosenPerson&&!!chosenAudience&&access.publishers.some(p=>p.membershipId===chosenPerson.membershipId&&p.targetKind===chosenAudience.kind&&p.targetId===chosenAudience.id)
 /** Same command, same key: a retry after a timeout never applies twice. Resolves false on failure. */
 async function run(command:PublisherCommand,done:string):Promise<boolean>{
  if(!api.setPublisher)return false
  const signature=JSON.stringify(command),request=pending.current?.signature===signature?pending.current:{signature,key:crypto.randomUUID()};pending.current=request
  setBusy(true);setError('')
  const result=await api.setPublisher(command,request.key)
  setBusy(false)
  if(!result.ok){setError(result.error.message);toast(result.error.message,{tone:'error'});if(!result.error.retryable)pending.current=null;return false}
  pending.current=null;setAccess(result.value);toast(done);changed()
  return true
 }
 function stop(p:Access['publishers'][number]){
  void (async()=>{
   if(!await confirmSheet({title:`Stop ${p.name} posting to ${p.audience}?`,body:'Announcements they already posted stay up, and you can allow them again later.',confirmLabel:'Stop posting',cancelLabel:'Keep',tone:'danger'}))return
   await run({term,membershipId:p.membershipId,targetKind:p.targetKind,targetId:p.targetId,allow:false},p.name+' can no longer post to '+p.audience+'.')
  })()
 }
 return <section className="publisher-access" aria-labelledby="publisher-access-title">
  <h2 id="publisher-access-title">Who can post</h2>
  <p className="ann-meta">PMs can post to everyone, and heads can post to their own committee. You can allow anyone else here and stop it any time.</p>
  {access.publishers.length?<ul className="st-list publisher-access__list">{access.publishers.map(p=><li key={p.membershipId+p.targetKind+p.targetId}><div className="st-row">
   <span className="st-row__ic"><Avatar name={p.name} size="sm"/></span>
   <span className="st-row__txt"><span className="st-row__title">{p.name} posts to {p.audience}</span><span className="st-row__meta">Allowed by {p.allowedBy}{p.allowedAt?', '+formatDateTime(p.allowedAt):''}</span></span>
   <Button variant="danger" size="sm" disabled={busy} onClick={()=>stop(p)} aria-label={`Stop ${p.name} posting to ${p.audience}`}>Stop</Button>
  </div></li>)}</ul>:<p className="publisher-access__none">Nobody else has been allowed yet.</p>}
  <div className="publisher-access__form card">
   <h3>Allow someone to post</h3>
   <div className="form-field"><label htmlFor="publisher-person">Person</label>
    <PersonPicker id="publisher-person" value={person} disabled={busy} onChange={value=>setPerson(value)} options={personOptions(labelPeople(people.map(p=>({id:p.membershipId,name:p.name})),labels,'membershipId'))}/></div>
   <SelectField id="publisher-audience" label="Audience" value={audience} disabled={busy} onChange={e=>setAudience(e.target.value)} hint={already?`${chosenPerson?.name} can already post to ${chosenAudience?.name}.`:undefined}>
    <option value="">Choose an audience</option>{access.audiences.map(a=><option key={a.kind+a.id} value={a.kind+':'+a.id}>{a.name}</option>)}
   </SelectField>
   <Button disabled={busy||!chosenPerson||!chosenAudience||already} pendingLabel="Allowing…" successLabel="Allowed"
    onClick={()=>chosenPerson&&chosenAudience?run({term,membershipId:chosenPerson.membershipId,targetKind:chosenAudience.kind,targetId:chosenAudience.id,allow:true},chosenPerson.name+' can now post to '+chosenAudience.name+'.').then(ok=>{if(ok){setPerson('');setAudience('')}return ok}):undefined}>
    {chosenPerson&&chosenAudience?'Allow '+chosenPerson.name.split(' ')[0]+' to post':'Allow posting'}
   </Button>
   {error?<p className="ann-notice" role="alert">{error} Your choices are kept.</p>:null}
  </div>
 </section>
}
