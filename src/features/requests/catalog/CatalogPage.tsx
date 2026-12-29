import {CurrentPhase} from '../../admin/process/ProcessPage'
import type {ProcessApi} from '../../admin/process/api'
import {useEffect,useId,useState} from 'react'
import {Link,useParams,useRouteLoaderData} from 'react-router'
import {Clock,FileText,HelpCircle,MessageCircle,Search,Send,Users} from 'lucide-react'
import {PageHeading} from '../../../components/Page'
import {Button,Card,Disclosure,Row,RowList,StatusPill} from '../../../components/stage'
import {InlineError,SectionLoader,StageEmptyState} from '../../../components/stage/states'
import {useAutoRefresh} from '../../shared/useAutoRefresh'
import {refreshKey,settled} from '../../shared/settled'
import {useListEnter} from '../../../components/useListEnter'
import '../../shared/shared.css'
import '../requests.css'
import type {WorkspaceContext} from '../../auth/gateway'
import {useShellServices} from '../../../app/shellServices'
import {useBoard} from '../../committee-pages/useBoard'
import {findUnit} from '../../committee-pages/board'
import {askFor,groupRole,joinNames,leadGroup,type AskPerson} from '../../who-to-ask/askPerson'
import {MessageLinks} from '../../who-to-ask/MessageLinks'
import {useProjectManagers} from '../../who-to-ask/useAsk'
import type {CatalogApi,CatalogEntry} from './api'

/*
 * "Request from another committee": every service as a card. An open service starts a request; a
 * service that isn't open yet names the committee's head so the person can message them instead
 * (round 9 fix 5). Nothing ends at "Not open yet" on its own.
 */
export function CatalogPage({api,process}:{api:CatalogApi;process?:ProcessApi}){
 const context=useRouteLoaderData('workspace') as WorkspaceContext,{typeId}=useParams(),[retry,setRetry]=useState(0),[search,setSearch]=useState('');
 const identity=context.termId+('memberId'in context?context.memberId:context.guestAccessId),key=refreshKey(identity+':'+(typeId??''),retry);
 const[state,setState]=useState<{key:string;rows:CatalogEntry[]|null;error:boolean}|null>(null);
 useAutoRefresh(()=>setRetry(n=>n+1));
 useEffect(()=>{let live=true;void api.read(context.termId,typeId).then(rows=>{if(live)setState({key,rows,error:false})}).catch(()=>{if(live)setState({key,rows:null,error:true})});return()=>{live=false}},[api,context.termId,typeId,key]);
 const current=settled(state,key),rows=current?.rows?.filter(r=>typeId||[r.label,r.need,r.receivingUnit??''].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
 const admin=context.capabilities.some(c=>c==='admin.configure'),searchId=useId();
 const entry=typeId?rows?.[0]:undefined,enter=useListEnter(!typeId&&!!rows?.length);
 const anyClosed=!!current?.rows?.some(r=>!ready(r)),heads=useHeads(anyClosed&&!('audience'in context)?context.termId:null,'memberId'in context?context.memberId:null);
 return <div className="request-page">
  <PageHeading title={typeId?entry?.label??'Service':'Request from another committee'} description={typeId?entry?.need:'Pick what you need, and each one shows who handles it and how long it usually takes.'}/>
  <nav className="request-nav" aria-label="Requests">{typeId?<Link className="button button--quiet button--sm" to="/requests">All services</Link>:null}<Link className="button button--secondary button--sm" to="/requests/mine"><FileText size={16} strokeWidth={1.75} aria-hidden="true"/>My requests</Link></nav>
  {!typeId&&current?.rows?.length?<div className="request-search"><label className="visually-hidden" htmlFor={searchId}>What do you need help with?</label><Search className="request-search__ic" size={18} strokeWidth={1.75} aria-hidden="true"/><input id={searchId} type="search" maxLength={100} value={search} onChange={e=>setSearch(e.target.value)} placeholder="Search: room, mics, budget" autoComplete="off"/></div>:null}
  {!current?<SectionLoader rows={3} label="Loading services"/>
  :current.error?<InlineError title="Couldn't load services" description="Check your connection and try again." onRetry={()=>setRetry(n=>n+1)}/>
  :current.rows===null?<StageEmptyState framed art="noAccess" title="Requests aren't open to you" description="Only organizers on this term's roster can send requests. Ask your committee head." action={<Link className="button button--secondary" to="/team/ask">Who do I ask?</Link>}/>
  :!rows?.length?(search
   ?<StageEmptyState framed art="noMatches" title="No services match" description={`Nothing mentions "${search.trim()}". Try another word, or find out who handles it.`} action={<><Button variant="secondary" onClick={()=>{setSearch('');document.getElementById(searchId)?.focus()}}>Clear search</Button><Link className="button button--quiet" to={'/team/ask?q='+encodeURIComponent(search.trim())}>Who do I ask?</Link></>}/>
   :<StageEmptyState framed art="noRequests" title="No committee is taking requests yet" description="You can still reach the right person. Pick what you need, and we'll show you the head to message." action={<Link className="button button--secondary" to="/team/ask">Who do I ask?</Link>}/>)
  :typeId&&entry?<ServiceDetail r={entry} admin={admin} head={headFor(heads,entry)}/>
  :<ul className={('request-services '+enter).trim()}>{rows.map(r=><li key={r.id}><ServiceCard r={r} head={headFor(heads,r)}/></li>)}</ul>}
  {!typeId&&current&&!current.error&&current.rows!==null?<div className="request-more"><RowList title="Not sure who to ask?"><Row to="/team/ask" icon={<HelpCircle size={18} strokeWidth={1.75}/>} title="Who do I ask?" meta="Pick what you need and we'll show you the committee and the person"/></RowList></div>:null}
  {admin&&!typeId?<div className="request-admin-note"><CurrentPhase api={process}/></div>:null}
 </div>
}
/** Who to message about a closed service: never the viewer; a PM when the committee lists no one. */
type Head={people:AskPerson[];mine:boolean}
type Heads={find:(unit:string|null)=>Head|null}|null
/** Committee heads from the coordination board, loaded only when a service isn't open. */
function useHeads(termId:string|null,viewerId:string|null):Heads{
 const {gateway}=useShellServices(),state=useBoard(termId?gateway?.whoToAsk?.board:undefined,termId),pms=useProjectManagers(termId,viewerId);
 if(!state.board)return null;const units=state.board.units;
 return {find:unit=>{if(!unit)return null;const hit=findUnit(units,[unit]);if(!hit)return null;const a=askFor(hit,viewerId,pms);return {people:leadGroup(a),mine:a.viewerLeads}}}
}
const headFor=(heads:Heads,r:CatalogEntry)=>ready(r)?null:heads?.find(r.receivingUnit)??null
const ready=(r:CatalogEntry)=>r.liveEnabled&&r.serviceReady
const leadTime=(r:CatalogEntry)=>r.leadTimeDays===null?null:r.leadTimeDays===0?'Same day':r.leadTimeDays===1?'Usually 1 day':`Usually ${r.leadTimeDays} days`
const first=(name:string)=>name.split(/\s+/)[0]
function Who({r}:{r:CatalogEntry}){
 return r.primaryContact?r.primaryContactId?<Link to={'/people?contact='+r.primaryContactId}>{r.primaryContact}</Link>:<>{r.primaryContact}</>:null
}
/** What to do when the service isn't open: message every head, the listed contact, or find who handles it. */
function ClosedNext({r,head,primary}:{r:CatalogEntry;head:Head|null;primary?:boolean}){
 const cls='button '+(primary?'':'button--secondary ')+'button--sm'
 if(head?.people.length)return <MessageLinks people={head.people} primary={primary} plain small/>
 if(r.primaryContactId&&r.primaryContact)return <Link className={cls} to={'/people?contact='+r.primaryContactId}><MessageCircle size={16} strokeWidth={1.75} aria-hidden="true"/>Contact {first(r.primaryContact)}</Link>
 return <Link className={cls} to="/team/ask"><Users size={16} strokeWidth={1.75} aria-hidden="true"/>Who do I ask?</Link>
}
function closedLine(r:CatalogEntry,head:Head|null){
 const unit=r.receivingUnit??'This committee',people=head?.people??[],p=people[0],names=joinNames(people,{conj:'or'})
 if(head?.mine)return `${unit} is your committee. It isn't taking requests here yet.${p?` Ask ${names}${p.role==='pm'?`, ${groupRole(people)},`:''} if you need to change that.`:''}`
 if(p)return `${unit} isn't taking requests here yet. Message ${names}, ${groupRole(people)}, instead.`
 if(r.primaryContact)return `${unit} isn't taking requests here yet. Ask ${r.primaryContact}${r.backupContact?` or ${r.backupContact}`:''} directly.`
 return `${unit} isn't taking requests here yet. We'll help you find the right person.`
}
function ServiceCard({r,head}:{r:CatalogEntry;head:Head|null}){
 const open=ready(r),time=leadTime(r)
 return <Card className="request-service" aria-label={r.label}>
  <div className="request-service__top"><h2 className="request-service__title"><Link to={'/requests/services/'+r.id}>{r.label}</Link></h2>{open?null:<StatusPill state="paused" label="Not open yet" tone="neutral"/>}</div>
  <p className="request-service__need">{r.need}</p>
  <p className="request-service__meta"><span>{r.receivingUnit??'Committee not set'}</span>{time?<span><Clock size={14} strokeWidth={1.75} aria-hidden="true"/>{time}</span>:null}{open&&r.primaryContact?<span>Contact: {r.primaryContact}{r.backupContact?` or ${r.backupContact}`:''}</span>:null}</p>
  {open?<div className="request-service__acts"><Link className="button button--secondary button--sm" to={'/requests/services/'+r.id+'/new'}><Send size={16} strokeWidth={1.75} aria-hidden="true"/>Start request</Link></div>
  :<><p className="request-service__closed">{closedLine(r,head)}</p><div className="request-service__acts"><ClosedNext r={r} head={head}/></div></>}
 </Card>
}
function ServiceDetail({r,admin,head}:{r:CatalogEntry;admin:boolean;head:Head|null}){
 const open=ready(r),time=leadTime(r)
 return <>
  <Card raised className="request-hero">
   {open?<><p className="request-hero__line">{r.receivingUnit??'A committee'} handles this.{time?` ${time}.`:''}</p><div className="request-service__acts"><Link className="button button--primary" to={'/requests/services/'+r.id+'/new'}><Send size={16} strokeWidth={1.75} aria-hidden="true"/>Start request</Link>{r.form?<Link className="button button--quiet" to={'/requests/services/'+r.id+'/preview'}>Preview the form</Link>:null}</div></>
   :<><p className="request-hero__line">{closedLine(r,head)}</p><div className="request-service__acts"><ClosedNext r={r} head={head} primary/>{r.form?<Link className="button button--quiet" to={'/requests/services/'+r.id+'/preview'}>Preview the form</Link>:null}</div>{admin?<p className="request-admin-note">Admins: <Link to="/admin/config">finish setting up this service</Link>.</p>:null}</>}
  </Card>
  <dl className="request-facts"><div><dt>Handled by</dt><dd>{r.receivingUnit??'Not set yet'}</dd></div><div><dt>Contact</dt><dd>{r.primaryContact?<Who r={r}/>:'Not named yet'}{r.backupContact?<> · Backup: {r.backupContactId?<Link to={'/people?contact='+r.backupContactId}>{r.backupContact}</Link>:r.backupContact}</>:null}</dd></div><div><dt>How long it takes</dt><dd>{time??'Ask the committee'}{r.leadTimeText?<> · {r.leadTimeText}</>:null}</dd></div></dl>
  {r.form?<Card className="request-asked" aria-labelledby="request-asked-h"><h2 id="request-asked-h">What you'll be asked</h2>{r.form.sections.map(s=><section key={s.key} aria-label={s.label}>{r.form!.sections.length>1?<h3>{s.label}</h3>:null}<ul>{r.form?.fields.filter(f=>f.section===s.key).map(f=><li key={f.key}><strong>{f.label}</strong>{f.required?'':f.requiredWhen?' (sometimes needed)':' (optional)'}{f.help?<p className="muted">{f.help}</p>:null}{f.options?<p className="muted">Choices: {f.options.map(o=>o.label).join(', ')}</p>:null}</li>)}</ul></section>)}</Card>:null}
  <Disclosure title="More about this service">{r.processNote?<p className="record-text">{r.processNote}</p>:null}{r.officialUrl?<p><a className="button button--secondary button--sm" href={r.officialUrl} target="_blank" rel="noopener noreferrer">Official process page</a></p>:null}<p>{r.guestEligible?'Guests can request this too.':'Only core members can request this.'}</p><p className="muted">Form version {r.formVersion}.</p></Disclosure>
 </>
}
