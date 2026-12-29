import {useCallback,useEffect,useRef,useState} from 'react'
import {useAutoRefresh} from '../../shared/useAutoRefresh'
import {Link,useParams,useRouteLoaderData,useSearchParams} from 'react-router'
import {ArrowLeft,ArrowRight,ChevronLeft,FileText} from 'lucide-react'
import {Card,RowList,Row,SectionLoader,InlineError,StageEmptyState} from '../../../components/stage'
import type {WorkspaceContext} from '../../auth/gateway'
import type {ArchivedWork,ArchivePage as ArchiveResult,TurnoverApi} from './api'
import {formatDateTime,formatDay} from '../../shared/dates'
import './turnover.css'

export const archivePath=(term:string,id?:string)=>'/archive'+(id?'/'+id:'')+'?term='+encodeURIComponent(term)

/** The back link at the top of handover and archive pages. */
export function TurnoverBack({to,children}:{to:string;children:string}){
  return <Link className="turnover-back" to={to}><ChevronLeft size={18} strokeWidth={2} aria-hidden="true"/>{children}</Link>
}

export function ArchivePage({api}:{api:TurnoverApi}){
  const context=useRouteLoaderData('workspace')as WorkspaceContext,{archivedWorkId}=useParams()
  if(!('memberId'in context))return <div className="turnover"><StageEmptyState framed art="noAccess" title="Archive isn't available" description="Only core team members can open the archive."/></div>
  return <ArchiveBody key={context.memberId+context.termId+archivedWorkId} api={api} term={context.termId} id={archivedWorkId}/>
}
function ArchiveBody({api,term,id}:{api:TurnoverApi;term:string;id?:string}){
  const [search]=useSearchParams(),pageValue=Number(search.get('page')??1),page=Number.isSafeInteger(pageValue)&&pageValue>0?pageValue:1
  const [result,setResult]=useState<ArchiveResult|null>(null),[record,setRecord]=useState<ArchivedWork|null>(null)
  const [checking,setChecking]=useState(true),[failed,setFailed]=useState(false),sequence=useRef(0)
  const load=useCallback(async()=>{
    const current=++sequence.current;setChecking(true);setFailed(false)
    // Rechecking hides retained content immediately, including on denied/error paths.
    setRecord(null);setResult(null)
    try{const next=id?await api.record(term,id):await api.archive(term,page)
      if(current===sequence.current){if(id)setRecord(next as ArchivedWork|null);else setResult(next as ArchiveResult)}}
    catch{if(current===sequence.current)setFailed(true)}finally{if(current===sequence.current)setChecking(false)}
  },[api,term,id,page])
  useEffect(()=>{
    void load()
    return()=>{sequence.current++}
  },[load])
  useAutoRefresh(()=>void load(),{intervalMs:30_000})
  return <div className="turnover">
    {id?<TurnoverBack to={archivePath(term)}>Work archive</TurnoverBack>:<TurnoverBack to={'/?term='+term}>Overview</TurnoverBack>}
    <header className="turnover-head">
      <h1>{id?'Archived work':'Work archive'}</h1>
      <p>This is the work handed over to you from past terms.</p>
    </header>
    {checking?<SectionLoader rows={id?2:3} label="Loading archive"/>:null}
    {failed?<InlineError title="Couldn't load the archive" description="Check your connection and try again." onRetry={load}/>:null}
    {!checking&&!failed&&id?(record?<Card className="turnover-record" aria-labelledby="archived-title">
      <h2 id="archived-title">{record.title}</h2>
      <ArchiveFacts record={record}/>
      <p className="record-text">{record.body}</p>
      <p className="turnover-note">Saved from {record.sourceTerm}. To correct it, contact the handover person in charge.</p>
    </Card>:<StageEmptyState framed art="noAccess" title="Can't open this record" description="It may not have been handed over to you. Ask the handover person in charge."
      action={<Link className="button button--secondary" to={archivePath(term)}>Back to the archive</Link>}/>):null}
    {!checking&&!failed&&!id&&result?<>
      {!result.items.length?<StageEmptyState framed art="nothingAssigned" title="No archived work" description="This is where you find work handed over to you from past terms. If something is missing, ask the handover person in charge."/>:
        <RowList label="Archived work">{result.items.map(w=><Row key={w.id} icon={<FileText/>} to={archivePath(term,w.id)} title={w.title}
          meta={<>{facts(w)}<span className="turnover-row-sub">{w.summary}</span></>} label={'Open '+w.title}/>)}</RowList>}
      {page>1||result.hasMore?<nav className="turnover-pages" aria-label="Archive pages">
        {page>1?<Link className="button button--secondary" to={archivePath(term)+'&page='+(page-1)}><ArrowLeft size={18} aria-hidden="true"/>Previous</Link>:<span/>}
        <p>Page {page}</p>
        {result.hasMore?<Link className="button button--secondary" to={archivePath(term)+'&page='+(page+1)}>Next<ArrowRight size={18} aria-hidden="true"/></Link>:<span/>}
      </nav>:null}
    </>:null}
  </div>
}
const facts=(w:ArchivedWork)=>[w.reference,w.sourceTerm,w.owner,w.dueAt?'Due '+formatDateTime(w.dueAt):w.dueOn?'Due '+formatDay(w.dueOn):null].filter(Boolean).join(' · ')
export function ArchiveFacts({record:w}:{record:ArchivedWork}){
  return <p className="turnover-facts">{facts(w)}</p>
}
