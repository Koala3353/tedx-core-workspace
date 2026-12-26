import {useCallback,useEffect,useRef,useState} from 'react'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {Reveal} from '../../components/Reveal'
import {Link,useParams,useRouteLoaderData} from 'react-router'
import {ClipboardList,FileText,MessageSquare} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {EmptyState,ErrorState,LoadingState} from '../../components/FeedbackState'
import {Button,Card,Disclosure,HeroCard,Row,RowList,StatusPill,toast} from '../../components/stage'
import {forgetRecordDrafts} from '../auth/draftScope'
import type {WorkspaceContext} from '../auth/gateway'
import type {EvaluationCase,EvaluationOwnExport,EvaluationRecord,EvaluationReport,EvaluationSetup,EvaluationSummary,EvaluationWorkspace,EvaluationsApi} from './api'
import {EvaluationAction,EvaluationEditor,type EvaluationEdit} from './EvaluationEditor'
import {formatDateTime,formatDay} from '../shared/dates'
import './evaluations.css'
import { EmptyComments, NoAccess, NotSwitchedOn } from '../../components/illustrations'

const date=(v:string)=>formatDateTime(v)
const path=(term:string,id?:string,view='feedback')=>'/prism'+(id?'/'+id+'/'+view:'')+'?term='+term

export function EvaluationsLink({api,term}:{api:EvaluationsApi;term:string}){
  const [w,setW]=useState<EvaluationWorkspace|null>(null)
  useEffect(()=>{let live=true;void api.workspace(term).then(v=>{if(live)setW(v)}).catch(()=>{});return()=>{live=false}},[api,term])
  if(!w?.enabled||!w.cases.length)return null
  const own=w.cases.filter(c=>c.asAuthor),reviews=w.cases.filter(c=>c.asReviewer),released=w.cases.filter(c=>c.asSubject&&c.subjectState==='released')
  const direct=new Set([...(own.length===1?own:[]),...(reviews.length===1?reviews:[]),...(released.length===1?released:[])].map(c=>c.id))
  return <div className="auth-actions">
    {own.length===1?<Link className="button button--secondary" to={path(term,own[0].id)}>Open my feedback form</Link>:null}
    {released.length===1?<Link className="button button--secondary" to={path(term,released[0].id,'summary')}>Read my released summary</Link>:null}
    {reviews.length===1?<Link className="button button--secondary" to={path(term,reviews[0].id)}>Open my PRISM review</Link>:null}
    {w.cases.some(c=>!direct.has(c.id)||c.asCustodian)?
      <Link className="button button--secondary" to={path(term)}>Check-ins (PRISM)</Link>:null}
  </div>
}

export function EvaluationsPage({api}:{api:EvaluationsApi}){
  const c=useRouteLoaderData('workspace')as WorkspaceContext,{evaluationId,view}=useParams()
  if(!('memberId'in c))return <EmptyState illustration={<NoAccess />} title="Check-ins aren't available" description="Check-ins (PRISM) are only for organizers on this term's roster."/>
  return <EvaluationBody key={c.termId+c.memberId+evaluationId+view} api={api} term={c.termId} caseId={evaluationId} view={view}/>
}

function EvaluationBody({api,term,caseId,view}:{api:EvaluationsApi;term:string;caseId?:string;view?:string}){
  const [w,setW]=useState<EvaluationWorkspace|null>(null),[r,setR]=useState<EvaluationRecord|null>(null)
  const [summary,setSummary]=useState<EvaluationSummary|null>(null),[grants,setGrants]=useState<EvaluationOwnExport[]>([])
  const [help,setHelp]=useState<{complaintsUrl:string}|null>(null)
  const [checking,setChecking]=useState(true),[failed,setFailed]=useState(false)
  const [mode,setMode]=useState<EvaluationEdit['kind']|null>(null),[draftId,setDraftId]=useState<string|null>(null)
  const [page,setPage]=useState(1),sequence=useRef(0),previous=useRef<EvaluationRecord|null>(null),focus=useRef<HTMLDivElement>(null)
  const editorRef=useRef<HTMLDivElement>(null)
  const priorCases=useRef<string[]>([])
  const load=useCallback(async()=>{
    const current=++sequence.current;setChecking(true);setFailed(false)
    try{
      const next=await api.workspace(term,page)
      const record=next.enabled&&caseId&&view==='feedback'?await api.record(term,caseId):null
      const result=next.enabled&&caseId&&view==='summary'?await api.summary(term,caseId):null
      const exports=record?await api.exports(term,record.caseId):[]
      const guidance=next.enabled?await api.help(term):null
      if(sequence.current!==current)return
      const visible=new Set(next.enabled?next.cases.map(c=>c.id):[])
      for(const old of priorCases.current)if(!visible.has(old))forgetRecordDrafts(old)
      priorCases.current=[...visible]
      if(caseId&&(!record&&view==='feedback'||previous.current&&record&&previous.current.reviewer!==record.reviewer||!next.enabled)){
        forgetRecordDrafts(caseId);setMode(null);setDraftId(null)
      }
      if(record&&!record.reviewer&&!previous.current)setMode('submit')
      previous.current=record;setW(next);setR(record);setSummary(result);setGrants(exports);setHelp(guidance)
    }catch{if(sequence.current===current)setFailed(true)}
    finally{if(sequence.current===current)setChecking(false)}
  },[api,term,caseId,view,page])
  useEffect(()=>{
    void load()
    return()=>{sequence.current++}
  },[load])
  useAutoRefresh(()=>void load(),{intervalMs:30_000})
  useEffect(()=>{if(mode)editorRef.current?.focus({preventScroll:true})},[mode,draftId])
  function saved(message:string){setMode(null);setDraftId(null);toast(message);focus.current?.focus({preventScroll:true});void load()}
  const actions={api,term,checking,saved,refresh:()=>void load()}
  const draft=r?.releaseDrafts.find(d=>d.id===draftId)
  const edit:EvaluationEdit|null=r&&mode&&mode!=='grantExport'?(mode==='publishRelease'?draft?{kind:mode,record:r,draft}:null:{kind:mode,record:r}):null
  const item=w?.cases.find(c=>c.id===caseId)
  const own=r?.submissions.find(s=>s.own)
  const releasable=r?.releaseDrafts.find(d=>r.canRelease&&d.current&&!d.published&&!d.own)
  return <div className="evaluations">
    <div ref={focus} tabIndex={-1} className="prism-anchor">
      <PageHeading title={view==='summary'?'My released summary':view==='feedback'?'My feedback form':'Check-ins (PRISM)'}
        description="This is private feedback to help each other grow, and it's separate from tasks and from formal complaints."/>
    </div>
    {checking&&!w?<LoadingState title="Opening check-ins"/>:null}
    {failed?<ErrorState title="Couldn't load check-ins" description="Check your connection and try again. What you typed is still here."
      action={<Button variant="secondary" pending={checking} pendingLabel="Trying again…" onClick={()=>load()}>Try again</Button>}/>:null}
    {w?<div className="prism-stack" hidden={failed} inert={checking}>
      {!w.enabled?<EmptyState illustration={<NotSwitchedOn />} title="Not switched on yet" description="Check-ins (PRISM) aren't switched on for this term yet. Ask a workspace admin when they'll open. Nothing is lost while they're off."/>:<>
        {caseId?view==='summary'?summary?<HeroCard label={summary.round} title={summary.state==='released'?'Your summary is ready':summary.state==='awaiting_updated_summary'?'Waiting for an updated summary':'Waiting for release'}
          subtitle={summary.purpose}>
          {summary.summary?<p className="record-text">{summary.summary}</p>:<p>No summary to read yet. You'll see a summary, not the individual feedback.</p>}
          {summary.releasedAt?<p className="prism-muted">Released {date(summary.releasedAt)}</p>:null}
        </HeroCard>:<Unavailable/>:view==='feedback'&&r?<>
          <HeroCard label={r.round} title={r.subject} subtitle={r.purpose}>
            <p>{r.reviewer?'You\'re reviewing this. Keep it confidential.':'Only you and the assigned reviewers can read your feedback.'}</p>
            <p className="prism-muted">Submit by {date(r.closesAt)}. You can make changes until {date(r.appealUntil)}.</p>
          </HeroCard>
          {edit?<Reveal key={edit.kind+draftId}><div ref={editorRef} tabIndex={-1}><EvaluationEditor edit={edit} {...actions} close={()=>setMode(null)}/></div></Reveal>:null}
          {!r.reviewer?<section className="prism-section" aria-labelledby="prism-own">
            <div className="st-group__head"><h2 id="prism-own">{own?'Your submitted feedback':'Write your feedback'}</h2></div>
            <Card>
              <div className="prism-line">{own?<><StatusPill state={own.state}/><span className="prism-muted">Version {own.revision}</span></>:<p>You haven't submitted feedback yet.</p>}</div>
              {!edit?<div className="prism-actions"><Button onClick={()=>setMode('submit')}>{own?'Update my feedback':'Write feedback'}</Button>
                {own?.state==='submitted'?<EvaluationAction {...actions} id={r.caseId} command={{term,kind:'submit',caseId:r.caseId,revision:own.revision,answers:null,withdraw:true}}
                  label="Withdraw my feedback" notice="Feedback withdrawn, but earlier versions are still kept." danger
                  confirm={{title:'Withdraw your feedback?',body:'Reviewers stop seeing it, but earlier versions are still kept for the retention period.'}}/>:null}</div>:null}
            </Card>
            {own?.history?.length?<Disclosure title="Earlier versions" meta={own.history.length}>{own.history.map(h=><article className="prism-entry" key={h.revision}>
              <h3>Version {h.revision} <StatusPill state={h.state}/></h3><p className="prism-muted">{date(h.at)}</p>
              {r.template.map(p=>h.answers?.[p.key]?<p className="record-text" key={p.key}><strong>{p.label}</strong><br/>{h.answers[p.key]}</p>:null)}
            </article>)}</Disclosure>:null}
          </section>:<>
            <section className="prism-section" aria-labelledby="prism-review">
              <div className="st-group__head"><h2 id="prism-review">Feedback to review</h2><span className="st-group__n">{r.submissions.length}</span></div>
              <Card>
                <p className="prism-muted">If you have a conflict of interest, stop and ask through Privacy rights and requests for this to be reassigned.</p>
                {!edit?<div className="prism-actions"><Button variant="secondary" onClick={()=>setMode('note')}>Add reviewer note</Button>
                  {r.canPrepare?<Button variant={releasable?'secondary':'primary'} onClick={()=>setMode('prepareRelease')}>Write a summary</Button>:null}</div>:null}
                {!r.submissions.length?<p>No feedback submitted yet.</p>:null}
                {r.submissions.map(s=><article className="prism-entry" key={s.id}><h3>{s.author} <span className="prism-muted">· version {s.revision}</span></h3>
                  {r.template.map(p=>s.answers?.[p.key]?<p className="record-text" key={p.key}><strong>{p.label}</strong><br/>{s.answers[p.key]}</p>:null)}</article>)}
              </Card>
            </section>
            <Disclosure title="Reviewer notes" meta={r.notes.length}>{r.notes.length?r.notes.map(n=><article className="prism-entry" key={n.id}>
              <h3>{n.author}</h3><p className="prism-muted">{date(n.at)}</p><p className="record-text">{n.body}</p></article>):<p>No notes yet.</p>}</Disclosure>
            <section className="prism-section" aria-labelledby="prism-release">
              <div className="st-group__head"><h2 id="prism-release">Summary and release</h2></div>
              <Card>
                <p className="prism-muted">Summaries can be released from {date(r.releaseAfter)}. Another reviewer has to check a summary before it's released.</p>
                {!r.releaseDrafts.length?<p>No summary written yet.</p>:null}
                {r.releaseDrafts.map(d=><article className="prism-entry" key={d.id}>
                  <h3>{d.published?'Released summary':d.current?'Summary draft':'Older draft'} {d.published?<StatusPill state="published" label="Released"/>:null}</h3>
                  <p className="record-text">{d.summary}</p>
                  <p className="prism-muted">{d.own?'You wrote this one. Another reviewer has to release it.':'Written by another reviewer'}</p>
                  {releasable?.id===d.id&&!edit?<Button onClick={()=>{setDraftId(d.id);setMode('publishRelease')}}>Review and release to {r.subject}</Button>:null}
                </article>)}
              </Card>
            </section>
          </>}
          <Disclosure title="How long this is kept">
            <p>Kept for {r.retention.days} days after the change deadline, unless it has to be held longer. Owner: {r.retention.owner}. Basis: {r.retention.basis}.</p>
            <p>{w.anonymity}</p>
          </Disclosure>
          <ExportRecord api={api} term={term} caseId={r.caseId} grants={grants} checking={checking}/>
        </>:<Unavailable/>:<>
          {!w.cases.length?<EmptyState illustration={<EmptyComments />} title="Nothing here yet" description="You'll see it here when someone asks you for feedback or your summary is ready. Giving feedback is optional."/>:null}
          {w.cases.some(c=>c.asAuthor)?<DeskList title="Feedback I'm giving" cases={w.cases.filter(c=>c.asAuthor)} term={term}/>:null}
          {w.cases.some(c=>c.asReviewer)?<DeskList title="Feedback I'm reviewing" cases={w.cases.filter(c=>c.asReviewer)} term={term}/>:null}
          {w.cases.some(c=>c.asSubject)?<DeskList title="My summaries" cases={w.cases.filter(c=>c.asSubject)} term={term} subject/>:null}
          {w.hasMore||page>1?<div className="prism-actions prism-pager"><Button variant="secondary" disabled={page===1} onClick={()=>setPage(p=>p-1)}>Previous</Button>
            <Button variant="secondary" disabled={!w.hasMore} onClick={()=>setPage(p=>p+1)}>Next</Button></div>:null}
          {w.cases.some(c=>c.asCustodian)?<Custody {...actions}/>:null}
        </>}
        <Disclosure title="Privacy and complaints">
          <p>{w.anonymity}</p><p>Feedback is optional. It isn't a disciplinary finding. If you ask to see or correct your record, other people's feedback stays private.</p>
          {item?<Retention item={item}/>:null}
          <p>For allegations or formal complaints, use the school's complaint process instead of this form.</p>
          <div className="prism-actions">
            <Link className="button button--secondary" to={'/privacy?term='+term}>Privacy rights and requests</Link>
            {help?<a className="button button--quiet" href={help.complaintsUrl} target="_blank" rel="noreferrer">School complaint process</a>:null}
          </div>
          {!help?<p className="prism-muted">The link for school complaints isn't set up yet. For now, ask through Privacy rights and requests.</p>:null}
        </Disclosure>
      </>}
    </div>:null}
  </div>
}
function Unavailable(){return <EmptyState illustration={<NoAccess />} title="You can't open this" description="It isn't assigned to you. Go back to Check-ins to see what is."/>}
function Retention({item}:{item:EvaluationCase}){return <p>Kept for {item.retention.days} days after the round's change deadline, unless it has to be held longer. Owner: {item.retention.owner}. Basis: {item.retention.basis}.</p>}
function caseStatus(c:EvaluationCase,subject:boolean){
  if(subject)return c.subjectState==='released'?<StatusPill state="published" label="Summary ready"/>:<StatusPill state="pending" label="Waiting for release"/>
  if(c.asAuthor)return c.authorState==='submitted'?<StatusPill state="submitted" tone="ok" label="Submitted"/>:c.authorState==='withdrawn'?<StatusPill state="withdrawn"/>:<StatusPill state="todo" label="Not started"/>
  return <StatusPill state="in_review" label="Your review"/>
}
function DeskList({title,cases,term,subject=false}:{title:string;cases:EvaluationCase[];term:string;subject?:boolean}){
  return <RowList title={title} count={cases.length}>{cases.map(c=><Row key={c.id} to={path(term,c.id,subject?'summary':'feedback')}
    icon={subject?<FileText/>:c.asAuthor?<MessageSquare/>:<ClipboardList/>}
    title={!subject&&c.subject?c.subject:c.round} meta={(!subject&&c.subject?c.round+' · ':'')+'Due '+formatDay(c.closesAt)} value={caseStatus(c,subject)}
    label={(subject?'Read summary, ':c.asAuthor?'Open feedback form, ':'Open review, ')+c.round+(c.subject?', '+c.subject:'')}/>)}</RowList>
}
function ExportRecord({api,term,caseId,grants,checking}:{api:EvaluationsApi;term:string;caseId:string;grants:EvaluationOwnExport[];checking:boolean}){
  const [error,setError]=useState(''),live=useRef(true)
  useEffect(()=>{live.current=true;return()=>{live.current=false}},[])
  async function download(grant:string){
    setError('')
    try{const record=await api.exportRecord(term,grant);if(!record||record.caseId!==caseId)throw Error()
      if(!live.current)return false
      const url=URL.createObjectURL(new Blob([JSON.stringify(record,null,2)+'\n'],{type:'application/json;charset=utf-8'}))
      const link=document.createElement('a');link.href=url;link.download='approved-prism-record.json';link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
      return true
    }catch{if(live.current){setError('Couldn\'t download your copy. The approval may have changed. Reload the page and try again.');toast('Couldn\'t download your copy.',{tone:'error'})}return false}
  }
  return <Disclosure title="Download a copy" meta={grants.length||undefined}><p>You can download a copy of your record after the person who runs PRISM approves it. Keep the copy private.</p>
    {!grants.length?<p className="prism-muted">No download is approved yet. Ask through Privacy rights and requests.</p>:grants.map(g=><div className="prism-line" key={g.id}>
      <span>Approved · available until {date(g.expiresAt)}</span><Button variant="secondary" size="sm" disabled={checking} pendingLabel="Preparing…" successLabel="Downloaded" onClick={()=>download(g.id)}>Download my copy</Button></div>)}
    {error?<p role="alert" className="field-error">{error}</p>:null}</Disclosure>
}
type Actions={api:EvaluationsApi;term:string;checking:boolean;saved:(n:string)=>void;refresh:()=>void}
function Custody(actions:Actions){
  const [open,setOpen]=useState(false),[setup,setSetup]=useState<EvaluationSetup|null>(null),[report,setReport]=useState<EvaluationReport|null>(null)
  const [error,setError]=useState(''),[revision,setRevision]=useState(0),[chosen,setChosen]=useState<string|null>(null)
  const {api,term}=actions
  useEffect(()=>{if(!open)return;let live=true
    void Promise.all([api.setup(term),api.report(term)]).then(([s,r])=>{if(live){setSetup(s);setReport(r);setError('')}})
      .catch(()=>{if(live){setSetup(null);setReport(null);setError('Couldn\'t load these controls. Sign in again, then try again.')}})
    return()=>{live=false}
  },[api,term,open,revision,actions.checking])
  const saved=(n:string)=>{setChosen(null);setRevision(v=>v+1);actions.saved(n)}
  const current=setup?.rounds.flatMap(r=>r.cases).find(c=>c.id===chosen)
  return <Disclosure title="Download approvals and term report" meta="PRISM custodian" onOpenChange={setOpen}>
    {open?<>{error?<p role="alert" className="field-error">{error}</p>:null}
      {!setup&&!error?<LoadingState title="Loading controls" rows={2}/>:null}
      {current&&setup?<EvaluationEditor {...actions} saved={saved} edit={{kind:'grantExport',caseRecord:current,people:setup.people}} close={()=>setChosen(null)}/>:null}
      {setup?.rounds.map(r=><section className="prism-section" key={r.id} aria-label={r.label}><h3>{r.label}</h3>{r.cases.map(c=><article className="prism-entry" key={c.id}>
        <h4>{setup.people.find(p=>p.id===c.subjectId)?.name??'Person being reviewed'}</h4>
        {!chosen?<Button variant="secondary" size="sm" onClick={()=>setChosen(c.id)}>Approve download for this person</Button>:null}
        {c.exports.filter(g=>!g.revoked).map(g=><div key={g.id}><p className="prism-muted">Export for {setup.people.find(p=>p.id===g.memberId)?.name??'Participant'} · ends {date(g.expiresAt)}</p>
          <EvaluationAction {...actions} saved={saved} id={g.id} command={{kind:'revokeExport',term,grant:g.id,version:g.version}} danger
            label="Revoke download approval" notice="Download approval revoked."
            confirm={{title:'Revoke this download approval?',body:'The person can no longer download their copy. You can approve a new download later.'}}/></div>)}
      </article>)}</section>)}
      {report?<section className="prism-section" aria-label="Term report"><h3>Term report</h3><p className="prism-muted">This only shows whether at least five people received a summary this term. It has no themes, scores, names or exact counts.</p>
        <p>{report.state==='published'?'Published, because 5 or more people received a summary. Locked on '+date(report.at!):report.state==='suppressed'?
          'Not published, because fewer than five people received a summary. No smaller count is shown.':report.state==='not_ready'?'This opens when every round has closed and its release date has passed.':'Ready to publish. You can publish this once.'}</p>
        {report.state==='ready'?<EvaluationAction {...actions} saved={saved} id="cohort-report" command={{term,kind:'report'}} label="Publish term report"
          notice="Term report published and locked." confirm={{title:'Publish the term report?',body:'You can only publish it once, and after that it is locked.'}}/>:null}
      </section>:null}
    </>:null}
  </Disclosure>
}
