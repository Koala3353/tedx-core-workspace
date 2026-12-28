import {useCallback,useEffect,useRef,useState} from 'react'
import{followRead}from '../../lib/readCache'
import {ChevronLeft,FileText,Pin,SquarePen} from 'lucide-react'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {Link,useParams,useRouteLoaderData} from 'react-router'
import {TextField} from '../../components/TextField'
import {isGuest,type WorkspaceContext} from '../auth/gateway'
import {forgetRecordDrafts} from '../auth/draftScope'
import {useFinDecision} from '../finance/DecisionMemory'
import type {FilesApi} from '../files/api'
import type {Announcement,AnnouncementPage,AnnouncementsApi} from './api'
import {formatDateTime} from '../shared/dates'
import {Pager} from '../shared/Pager'
import {Button,RowList,Row,StatusPill,Skeleton,announce,toast} from '../../components/stage'
import {EmptyState,ErrorState} from '../../components/FeedbackState'
import {EmptyAnnouncements,EmptySearch,NoAccess} from '../../components/illustrations'
import './announcements.css'
import { StageEmptyState } from '../../components/stage'

const date=(v:string)=>formatDateTime(v)
const needsRead=(row:Announcement)=>row.requiredAck&&!row.acknowledged&&!row.expired
function identity(c:WorkspaceContext){return c.termId+':'+(isGuest(c)?c.guestAccessId:c.termMembershipId)}

/** "Logistics · Posted by Ramon Ilagan · 28 Nov 2026, 9:00 AM". */
function Byline({row}:{row:Announcement}){
 return <p className="ann-meta">{row.audience.name}<span aria-hidden="true"> · </span>Posted by {row.publisherName}<span aria-hidden="true"> · </span>{date(row.publishedAt)}</p>
}

/** The pills on a card: pinned, whether you still need to confirm, expired. */
function Tags({row}:{row:Announcement}){
 const tags=[
  row.pinned?<StatusPill key="pin" state="pinned" label="Pinned" tone="neutral" icon={Pin}/>:null,
  row.requiredAck?row.acknowledged?<StatusPill key="ack" state="done" label="You've read this"/>:row.expired?null:<StatusPill key="ack" state="pending" label="Please confirm you've read it"/>:null,
  row.expired?<StatusPill key="exp" state="archived" label="Expired"/>:null,
 ].filter(Boolean)
 return tags.length?<div className="ann-tags">{tags}</div>:null
}

/**
 * Acknowledge one announcement in place. A retry of the same announcement reuses its key, so a
 * slow network never records two acknowledgements. Resolves to an error message, or null when saved.
 */
function useAcknowledge(api:AnnouncementsApi,term:string){
 const keys=useRef(new Map<string,string>())
 return useCallback(async(row:Announcement):Promise<string|null>=>{
  const key=keys.current.get(row.id)??crypto.randomUUID()
  keys.current.set(row.id,key)
  const result=await api.run({action:'ack',term,id:row.id,materialRevisionId:row.materialRevisionId,version:row.version},key)
  if(result.ok){keys.current.delete(row.id);return null}
  if(!result.error.retryable)keys.current.delete(row.id)
  return result.error.kind==='stale_version'?'This announcement changed. Open it to read the latest version.':result.error.message
 },[api,term])
}

export function Announcements({api}:{api:AnnouncementsApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return <AnnouncementList key={identity(c)} api={api} context={c}/>}

function AnnouncementList({api,context}:{api:AnnouncementsApi;context:WorkspaceContext}){
 const[page,setPage]=useState(1),[query,setQuery]=useState(''),[epoch,setEpoch]=useState(0),[result,setResult]=useState<AnnouncementPage|null>(null),[error,setError]=useState(false),term=context.termId
 // Required reads from the unfiltered first page; kept while you search or page through older posts.
 const[toRead,setToRead]=useState<Announcement[]>([]),[read,setRead]=useState<Set<string>>(()=>new Set())
 const acknowledge=useAcknowledge(api,term)
 useEffect(()=>{const q=query.trim();let stop=()=>{};const start=()=>{setError(false);stop=followRead('announcements.search',[term,page,q],()=>api.list(term,page,q),v=>{setResult(v);if(page===1&&!q)setToRead(v.items.filter(needsRead))},()=>setError(true),epoch)};if(!q){start();return()=>stop()}const timer=setTimeout(start,200);return()=>{clearTimeout(timer);stop()}},[api,term,page,query,epoch,context])
 // Background refresh: the list stays on screen until the new one arrives.
 useAutoRefresh(()=>setEpoch(n=>n+1))
 const canManage=!isGuest(context)&&context.capabilities.some(c=>['admin.configure','committee.manage'].includes(c)),[canPublish,setCanPublish]=useState(false)
 useEffect(()=>{if(!canManage)return;return followRead('announcements.options',[term],()=>api.options(term),o=>setCanPublish(o.targets.length>0),()=>setCanPublish(false))},[api,term,canManage])
 const search=(value:string)=>{setResult(null);setPage(1);setQuery(value)}
 const pending=toRead.filter(row=>!read.has(row.id)),top=pending[0]
 async function readTop(row:Announcement){
  const failure=await acknowledge(row)
  if(failure){toast(failure,{tone:'error'});if(/changed/.test(failure))setEpoch(n=>n+1);return false}
  announce('Marked as read')
  // Let the button show "Read" before the card moves on to the next one.
  window.setTimeout(()=>{setRead(prev=>new Set(prev).add(row.id));setEpoch(n=>n+1)},1100)
  return true
 }
 const rows=result?.items.map(row=>read.has(row.id)?{...row,acknowledged:true}:row)??[]
 return <section className="ann">
  <header className="ann-head">
   <div><h1>Announcements</h1><p>Team decisions, deadlines and updates are posted here.</p></div>
   {canPublish?<Link className="button button--quiet button--sm ann-head__write" to="/admin/announcements"><SquarePen className="icon" size={16} strokeWidth={1.9} aria-hidden="true"/>Write an announcement</Link>:null}
  </header>

  {top?<section className="st-hero ann-toread" aria-labelledby="ann-toread-title">
   <p className="ann-toread__label" id="ann-toread-title">To read<span className="ann-count">{pending.length}</span></p>
   <article className="ann-toread__top" key={top.id}>
    <h2><Link to={'/announcements/'+top.id}>{top.title}</Link></h2>
    <Byline row={top}/>
    {top.body?<p className="ann-excerpt">{top.body}</p>:null}
    <div className="ann-toread__acts">
     <Button onClick={()=>readTop(top)} pendingLabel="Saving…" successLabel="Read">I've read this</Button>
     <Link className="button button--quiet" to={'/announcements/'+top.id}>Open</Link>
    </div>
   </article>
   {pending.length>1?<ul className="ann-toread__more">{pending.slice(1).map(row=><li key={row.id}><Link className="press press--row" to={'/announcements/'+row.id}><span className="ann-toread__dot" aria-hidden="true"/><span>{row.title}</span></Link></li>)}</ul>:null}
  </section>:null}

  <div className="ann-search"><TextField id="announcement-search" label="Find an announcement" type="search" maxLength={120} value={query} onChange={e=>search(e.target.value)}/></div>

  {error&&!result?<ErrorState title="Couldn't load announcements" description="Check your connection, then try again." action={<button type="button" className="button button--secondary" onClick={()=>{setError(false);setEpoch(n=>n+1)}}>Try again</button>}/>
  :!result?<Skeleton label="Loading announcements" rows={3} variant="lines"/>
  :<>
   {result.total?<p className="ann-total" role="status">{result.total} {result.total===1?'announcement':'announcements'}{query.trim()?' match':''}</p>:null}
   {rows.length?<ul className="ann-list">{rows.map(row=><li key={row.id}><article className="ann-card">
    <Tags row={row}/>
    <h2 className="ann-card__title"><Link to={'/announcements/'+row.id}>{row.title}</Link></h2>
    <Byline row={row}/>
    {row.body?<p className="ann-excerpt">{row.body}</p>:null}
   </article></li>)}</ul>
   :<EmptyState illustration={query.trim()?<EmptySearch/>:<EmptyAnnouncements/>} title={query.trim()?'No announcements match':'No announcements yet'} description={query.trim()?'Try fewer words, or clear the search to see every announcement.':'The PMs and committee heads post decisions, deadlines and reminders here, and anything you need to confirm shows up on Today too.'} action={query.trim()?<button type="button" className="button button--secondary" onClick={()=>search('')}>Clear search</button>:undefined}/>}
   <Pager label="Announcement pages" page={page} total={result.total} onMove={p=>{setResult(null);setPage(p)}}/>
  </>}
 </section>
}

export function AnnouncementDetail({api,files}:{api:AnnouncementsApi;files?:FilesApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext,{announcementId=''}=useParams();return <Detail key={identity(c)+announcementId} api={api} files={files} term={c.termId} id={announcementId} access={c}/>}

function Detail({api,files,term,id,access}:{api:AnnouncementsApi;files?:FilesApi;term:string;id:string;access:WorkspaceContext}){
 const[row,setRow]=useState<Announcement|null>(null),[state,setState]=useState('loading'),[epoch,setEpoch]=useState(0),[fileBusy,setFileBusy]=useState('')
 const m=useFinDecision(api,'announcement-ack:'+id,{})
 // A refresh keeps the page on screen; only the first load shows the placeholder.
 useEffect(()=>{let live=true;void api.detail(term,id).then(v=>{if(!live)return;setRow(v);setState(v?'ready':'missing');if(!v)forgetRecordDrafts(id)}).catch(e=>{if(!live)return;setRow(null);setState('error');if(e?.denied)forgetRecordDrafts(id)});return()=>{live=false}},[api,term,id,epoch,access])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 async function acknowledge(retry=false){
  const r=await m.run(retry?undefined:row?{action:'ack',term,id,materialRevisionId:row.materialRevisionId,version:row.version}:undefined)
  if(!r)return false
  announce('Marked as read')
  window.setTimeout(()=>{setRow(prev=>prev?{...prev,acknowledged:true,acknowledgedAt:new Date().toISOString()}:prev);setEpoch(n=>n+1)},1100)
  return true
 }
 async function download(asset:Announcement['attachments'][number]){
  if(!files)return
  setFileBusy(asset.assetId)
  try{const blob=await files.download(asset.workId,asset.assetId),url=URL.createObjectURL(blob),a=document.createElement('a');a.href=url;a.download=asset.name;a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);toast('Downloading '+asset.name)}
  catch{toast("Couldn't download this file, possibly because you don't have access to it. Ask the person who posted the announcement.",{tone:'error'})}
  finally{setFileBusy('')}
 }
 return <section className="ann ann--read">
  <Link className="ann-back" to="/announcements"><ChevronLeft className="icon" size={18} strokeWidth={2} aria-hidden="true"/>All announcements</Link>
  {state==='loading'?<Skeleton label="Loading announcement" rows={3} variant="lines"/>
  :state==='missing'?<EmptyState illustration={<NoAccess/>} title="Announcement not found" description="It may have expired, or it isn't shared with you. Either way, all your announcements are on the list." action={<Link className="button button--secondary" to="/announcements">All announcements</Link>}/>
  :state==='error'?<ErrorState title="Couldn't load this announcement" description="Check your connection, then try again." action={<button type="button" className="button button--secondary" onClick={()=>{setState('loading');setEpoch(n=>n+1)}}>Try again</button>}/>
  :row?<article className="ann-article">
   <Tags row={row}/>
   <h1>{row.title}</h1>
   <Byline row={row}/>
   <p className="ann-meta">{row.expired?'Expired':'Shown until'} {date(row.expiresAt)}</p>
   <p className="announcement-body ann-body">{row.body}</p>
   {row.requiredAck?row.acknowledged?<p className="ann-confirmed" role="status">You confirmed you read this{row.acknowledgedAt?' on '+date(row.acknowledgedAt):''}.</p>
    :row.expired?null:<div className="ann-ack">
     <p>Please confirm you've read this so {row.publisherName||'the team'} knows it reached you.</p>
     {m.pending?<Button onClick={()=>acknowledge(true)} pendingLabel="Saving…" successLabel="Read">Try again</Button>
      :<Button onClick={()=>acknowledge()} disabled={m.locked} pendingLabel="Saving…" successLabel="Read">I've read this</Button>}
     {m.error?<p className="field-error ann-error" role="alert">{m.error} The announcement may have changed. Check it and try again.</p>:null}
    </div>:null}
   {row.attachments.length?<RowList title="Files" count={row.attachments.length} headingLevel={2}>
    {row.attachments.map(a=><Row key={a.assetId} icon={<FileText/>} title={a.name} value={fileBusy===a.assetId?'Downloading…':'Download'} chevron={false} disabled={!files||!!fileBusy} onClick={()=>void download(a)} label={'Download '+a.name}/>)}
   </RowList>:null}
  </article>:null}
 </section>
}

export function ContextAnnouncements({api}:{api?:AnnouncementsApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext|undefined;return c?<AnnouncementHighlights key={identity(c)} api={api} term={c.termId}/>:null}

export function AnnouncementHighlights({api,term,refresh=0}:{api?:AnnouncementsApi;term:string;refresh?:number}){
 const[data,setData]=useState<AnnouncementPage|null>(null),[error,setError]=useState(false),[epoch,setEpoch]=useState(0),context=useRouteLoaderData('workspace')
 useEffect(()=>{let live=true;setError(false);if(api)void api.list(term).then(v=>{if(live)setData(v)}).catch(()=>{if(live){setData(null);setError(true)}});return()=>{live=false}},[api,term,refresh,epoch,context])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 if(!api)return null
 const rows=data?.items.filter(r=>!r.expired&&(r.pinned||r.requiredAck&&!r.acknowledged)).slice(0,3)??[]
 return <section className="announcement-highlights" aria-label="Team announcements"><h2>Team announcements</h2>
  {error?<p className="ann-meta">Couldn't load announcements right now.</p>
  :rows.length?<ul className="st-list st-list--plain">{rows.map(r=><Row key={r.id} to={'/announcements/'+r.id} title={r.title} meta={(r.requiredAck&&!r.acknowledged?'Read and confirm':'Pinned')+' · '+r.audience.name}/>)}</ul>
  :data?<StageEmptyState level={3} compact title="Nothing pinned or waiting for you" />:null}
  <Link className="ann-back" to="/announcements">All announcements</Link></section>
}
