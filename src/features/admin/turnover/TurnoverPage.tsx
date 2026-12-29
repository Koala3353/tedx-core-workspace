import {useAutoRefresh} from '../../shared/useAutoRefresh'
import {useCallback,useEffect,useRef,useState} from 'react'
import {EmptyResults,ListToolbar,useListFilter} from '../../../components/list'
import {Link,useParams,useRouteLoaderData} from 'react-router'
import {Archive,CircleCheck,ClipboardList,Users} from 'lucide-react'
import {Button,Card,Disclosure,HeroCard,InlineError,Row,RowList,SectionLoader,StageEmptyState,StatusPill} from '../../../components/stage'
import type {WorkspaceContext} from '../../auth/gateway'
import {forgetRecordDrafts} from '../../auth/draftScope'
import type {ArchivedCustody,TurnoverApi,TurnoverSetup,TurnoverState,TurnoverWorkspace} from './api'
import {TurnoverEditor,categoryName,type TurnoverEdit} from './TurnoverEditor'
import {archivePath,ArchiveFacts,TurnoverBack} from './ArchivePage'
import {HowThisWorks} from '../../shared/HowThisWorks'
import {formatDateTime,formatDay} from '../../shared/dates'
import './turnover.css'
const stateName:Record<TurnoverState,string>={preparing:'Review unit and item outcomes',frozen:'Frozen. Name who keeps the archive, then export it',exporting:'Archive export needs attention',verified:'Archive checked. Waiting for the next people in charge to accept',rehearsal_verified:'Practice run checked. Waiting for the next people in charge to accept',complete:'Handover complete',rehearsal_complete:'Practice run complete'}
export function TurnoverLinks({api,term}:{api:TurnoverApi;term:string}){
  const [w,setW]=useState<TurnoverWorkspace|null>(null),sequence=useRef(0)
  useEffect(()=>{let live=true;const check=()=>{const n=++sequence.current;setW(null);void api.workspace(term).then(v=>{if(live&&sequence.current===n)setW(v)}).catch(()=>{})};check();window.addEventListener('focus',check);return()=>{live=false;window.removeEventListener('focus',check)}},[api,term])
  return <div className="turnover-actions">{w&&(w.case||w.approvals.length)?<Link className="button button--secondary" to={'/handover'+(w.case?'/'+w.case.id:'')+'?term='+term}>Term handover</Link>:null}
    {w?.hasArchive?<Link className="button button--secondary" to={archivePath(term)}>Archived work</Link>:null}</div>
}
export function TurnoverPage({api}:{api:TurnoverApi}){
  const c=useRouteLoaderData('workspace')as WorkspaceContext,{turnoverCaseId}=useParams()
  if(!('memberId'in c))return <div className="turnover"><StageEmptyState framed art="noAccess" title="Handover isn't available" description="Only core team members can open the term handover."/></div>
  return <TurnoverBody key={c.memberId+c.termId+turnoverCaseId} api={api} term={c.termId} membership={c.termMembershipId} caseId={turnoverCaseId}/>
}
function TurnoverBody({api,term,membership,caseId}:{api:TurnoverApi;term:string;membership:string;caseId?:string}){
  const [w,setW]=useState<TurnoverWorkspace|null>(null),[setup,setSetup]=useState<TurnoverSetup|null>(null),[custody,setCustody]=useState<ArchivedCustody|null>(null)
  const [checking,setChecking]=useState(true),[failed,setFailed]=useState(false),[edit,setEdit]=useState<TurnoverEdit|null>(null),[notice,setNotice]=useState(''),[opening,setOpening]=useState('')
  const outcome=(x:TurnoverWorkspace['work'][number])=>x.resolution==='carry'?'Carry forward':x.resolution==='resolved'?'Resolved':x.resolution==='cancelled'?'Cancelled':'Outcome needed'
  const items=useListFilter(w?.work??[],{storageKey:'turnover-work',text:x=>[x.title,x.reference,w?.people.find(p=>p.id===x.owner)?.name,categoryName(x.classification)],filters:[{key:'outcome',label:'Outcome',get:x=>x.recordedVersion!==x.version&&x.resolution?'Check again':outcome(x),options:['Outcome needed','Check again','Carry forward','Resolved','Cancelled'].map(value=>({value,label:value}))},{key:'kind',label:'Kind',get:x=>categoryName(x.classification)}]})
  const sequence=useRef(0),previous=useRef<{caseId:string|null;canManage:boolean;records:string[];managerRecords:string[]}|null>(null),choice=useRef<TurnoverEdit|null>(null),focus=useRef<HTMLDivElement>(null),completed=useRef(false)
  const load=useCallback(async()=>{
    if(completed.current)return
    const n=++sequence.current;setChecking(true);setFailed(false)
    try{
      const next=await api.workspace(term,caseId)
      const settings=next.canManage||next.approvals.length?await api.setup(term):null
      const q=choice.current,details=q?.kind==='custodyAction'&&next.custody.some(x=>x.id===q.id&&x.recipient===membership&&x.qualified)?await api.custody(term,q.id):null
      if(sequence.current!==n)return
      const old=previous.current,visible=new Set([...next.transfers,...next.custody].map(x=>x.id))
      for(const id of old?.records??[])if(!visible.has(id))forgetRecordDrafts(id)
      if(old?.caseId&&(!next.case||old.canManage&&!next.canManage)){forgetRecordDrafts(old.caseId);old.managerRecords.forEach(forgetRecordDrafts);choice.current=null;setEdit(null)}
      if(q&&'id'in q&&!next.canManage&&!visible.has(q.id)){choice.current=null;setEdit(null);setNotice('What you can see in this handover changed. Ask the handover person in charge if something is missing.')}
      previous.current={caseId:next.case?.id??null,canManage:next.canManage,records:[...visible],managerRecords:[...next.units,...next.work].map(r=>r.id)};setW(next);setSetup(settings);setCustody(details)
    }catch{if(sequence.current===n){setFailed(true);setW(null);setSetup(null);setCustody(null)}}finally{if(sequence.current===n)setChecking(false)}
  },[api,term,caseId,membership])
  useEffect(()=>{void load();return()=>{sequence.current++}},[load])
  useAutoRefresh(()=>{void load()},{intervalMs:30000})
  useEffect(()=>{if(edit||notice)focus.current?.focus()},[edit,notice])
  async function open(q:TurnoverEdit){setNotice('');choice.current=q;if(q.kind==='custodyAction'){
    setChecking(true);setOpening(q.id+q.action);setCustody(null);try{const d=await api.custody(term,q.id);if(choice.current===q){setCustody(d);setEdit(q)}}catch{setFailed(true);setW(null)}finally{setChecking(false);setOpening('')}
  }else setEdit(q)}
  function close(){choice.current=null;setEdit(null);setCustody(null)}
  function saved(message:string){
    if(choice.current?.kind==='complete'){
      const synthetic=w?.case?.scope==='synthetic';completed.current=true;sequence.current++;close();setW(null);setSetup(null);setCustody(null);setChecking(false)
      setNotice(synthetic?'Practice handover complete. The term is archived, but this was only a practice run.':'Handover complete. The term is archived and outgoing members\' access was removed as planned.');return
    }
    close();setNotice(message);void load()
  }
  const acceptedCurrent=(v:{accepted:boolean;acceptedRun:string|null})=>v.accepted&&v.acceptedRun===w?.runs[0]?.id
  const c=w?.case,done=c?.state==='complete'||c?.state==='rehearsal_complete',verified=c?.state==='verified'||c?.state==='rehearsal_verified'
  const primaryAccept=!w?.canManage||!verified
  const outcomePill=(x:TurnoverWorkspace['work'][number])=>x.recordedVersion!==x.version&&x.resolution?<StatusPill state="pending" label="Check again"/>:x.resolution?<StatusPill state={x.resolution==='cancelled'?'cancelled':'done'} label={outcome(x)}/>:<StatusPill state="todo" label="Outcome needed"/>
  return <div className="turnover">
    <TurnoverBack to={completed.current?'/':'/?term='+term}>Overview</TurnoverBack>
    <header className="turnover-head">
      <h1>Term handover</h1>
      <p>Pass each committee's work to next term's team, archive the rest, and have the next people in charge accept it.</p>
      {w?.hasArchive?<Link className="button button--secondary" to={archivePath(term)}><Archive size={18} aria-hidden="true"/>Archived work</Link>:null}
    </header>
    {completed.current?<Card raised className="turnover-done"><h2><CircleCheck size={22} aria-hidden="true"/>Handover recorded</h2><p role="status">{notice}</p></Card>:null}
    {checking&&!w&&!failed?<SectionLoader rows={4} label="Loading handover"/>:null}
    {failed?<InlineError title="Couldn't load the handover" description="Check your connection and try again. What you typed is still here." onRetry={load}/>:null}
    {!checking&&!failed&&w&&!c&&!w.approvals.length?<StageEmptyState framed art="nothingAssigned" title="No handover for you yet" description="You'll see the handover here when someone names you in it. Ask an admin if you expected one."/>:null}
    {w?<div className="turnover" hidden={failed}>
      {c?<HeroCard label={<>{c.term}{c.scope==='synthetic'?' · Practice run':''}</>} title={stateName[c.state]} subtitle={'Handover person in charge: '+c.custodian}>
        {c.scope==='synthetic'?<p className="turnover-note" role="note">Practice run with sample data. Nothing real is handed over.</p>:null}
        {w.runs[0]?.failure&&!w.runs[0].restored?<p className="turnover-alert" role="alert">Archive operator: the {w.runs[0].failure.phase==='files'?'file checks':w.runs[0].failure.phase==='restore'?'restore rehearsal':'record checks'} need attention. Check the source, then resume the archive export. The archive can't be checked until this is fixed.</p>:null}
      </HeroCard>:null}
      <div ref={focus} tabIndex={-1} className="turnover-focus">{notice&&!completed.current?<p className="turnover-notice" role="status"><CircleCheck size={18} aria-hidden="true"/>{notice}</p>:null}
        {edit?<TurnoverEditor key={edit.kind+('id'in edit?edit.id:'')+('action'in edit?edit.action:'')} api={api} term={term} workspace={w} setup={setup} custody={custody} edit={edit} checking={checking} refresh={()=>void load()} saved={saved} close={close}/>:null}</div>
      {!edit&&!c&&w.approvals.length?<Card className="turnover-start"><h2>Ready to start</h2><p>An approval for this term's handover is recorded. Start when you're ready to review each committee.</p><div className="turnover-actions"><Button onClick={()=>void open({kind:'prepare'})}>Start term handover</Button></div></Card>:null}
      {w.canManage&&c?<>
        <RowList title="1. Check each committee" count={w.units.filter(u=>!u.checked).length||undefined}>{w.units.map(u=><Row key={u.id} icon={<Users/>} title={u.name}
          meta={w.people.find(p=>p.id===u.owner)?.name??'No one responsible yet'} value={<StatusPill state={u.checked?'done':'todo'} label={u.checked?'Checked':'Needs a check'}/>}
          onClick={c.state==='preparing'&&!edit?()=>void open({kind:'unit',id:u.id}):undefined} label={c.state==='preparing'&&!edit?'Check '+u.name:undefined}/>)}</RowList>
        <section className="turnover-section" aria-labelledby="turnover-items">
          <h2 id="turnover-items" className="turnover-h2">2. Close or carry over each item</h2>
          {w.work.length>10?<ListToolbar filter={items} label="Search handover items" placeholder="Search title, reference or person" noun={['item','items']}/>:null}
          {w.work.length>10&&!items.results.length?<EmptyResults query={items.query} noun="items" onClear={items.clear}/>:null}
          {(w.work.length>10?items.results:w.work).length?<RowList label="Handover items">{(w.work.length>10?items.results:w.work).map(x=><Row key={x.id} icon={<ClipboardList/>}
            title={(x.reference?x.reference+' · ':'')+x.title}
            meta={[categoryName(x.classification),'Responsible: '+(w.people.find(p=>p.id===x.owner)?.name??'Not yet recorded'),x.successor?'Next: '+(w.successors.find(p=>p.id===x.successor)?.name??'Next person in charge needs checking'):null].filter(Boolean).join(' · ')}
            value={outcomePill(x)} onClick={c.state==='preparing'&&!edit?()=>void open({kind:'obligation',id:x.id}):undefined} label={c.state==='preparing'&&!edit?'Record outcome for '+(x.reference??x.title):undefined}/>)}</RowList>:null}
        </section>
        <Card className="turnover-section" aria-labelledby="turnover-plan">
          <h2 id="turnover-plan" className="turnover-h2">3. Plan access and check the archive</h2>
          {!edit?<div className="turnover-actions">
            {c.state==='preparing'?<><Button onClick={()=>void open({kind:'freeze'})}>Freeze the term</Button><Button variant="secondary" onClick={()=>void open({kind:'transfer'})}>Plan a handover</Button></>:null}
            {['preparing','frozen'].includes(c.state)?<Button variant="secondary" onClick={()=>void open({kind:'nominate'})}>Name a person in charge of private records</Button>:null}
            {['frozen','exporting','verified','rehearsal_verified'].includes(c.state)?<Button variant={verified?'secondary':'primary'} onClick={()=>void open({kind:'archive'})}>{c.state==='exporting'?'Resume archive export':'Export the archive'}</Button>:null}
            {c.state==='exporting'?<Button variant="secondary" onClick={()=>void open({kind:'verify'})}>Check the archive</Button>:null}
            {verified?<Button onClick={()=>void open({kind:'complete'})}>Complete handover</Button>:null}
          </div>:<p className="turnover-note">Finish or cancel the open step above first.</p>}
          <HowThisWorks><p>The archive operator exports records and files and checks they can be restored. Starting next term and giving new roles happen separately in Administration.</p></HowThisWorks>
          <Disclosure title="Archive details" meta={w.categories.length+w.runs.length}><ul className="turnover-facts-list">
            {w.categories.map((r,i)=><li key={i}><strong>{categoryName(r.category)}</strong><span>{r.disposition==='hold'?'Held':r.disposition==='carry'?'Carried forward':r.disposition==='dispose'?'Disposal review':'Archived'} · {r.rows} rows · Review {formatDay(r.reviewOn)}</span></li>)}
            {w.runs.map(r=><li key={r.id}><strong>Export {formatDateTime(r.at)}</strong><span>{r.restored?'Restore checked':'Checks pending'}</span></li>)}
          </ul></Disclosure>
        </Card>
      </>:null}
      {c?<Card className="turnover-section" aria-labelledby="turnover-accept">
        <h2 id="turnover-accept" className="turnover-h2">4. The next people in charge accept their work</h2>
        {!w.transfers.length&&!w.custody.length?<StageEmptyState compact level={3} title="No one named yet" description="You haven't planned a handover for anyone yet."/>:null}
        {w.transfers.map(t=><section className="turnover-party" key={t.id} aria-label={t.name}>
          <div className="turnover-party__head"><h3>{t.name} · {t.term}</h3><StatusPill state={acceptedCurrent(t)?'accepted':'pending'} label={acceptedCurrent(t)?'Accepted':'Waiting for acceptance'}/></div>
          <p className="turnover-note">{t.reference}</p>
          <div className="turnover-records">{t.work.map(x=><Disclosure key={x.id} title={x.title} meta={x.reference??undefined}><ArchiveFacts record={x}/><p className="record-text">{x.body}</p></Disclosure>)}</div>
          {!edit&&verified&&!acceptedCurrent(t)&&t.successor===membership?<div className="turnover-actions"><Button variant={primaryAccept?'primary':'secondary'} onClick={()=>void open({kind:'acceptRecords',id:t.id})}>Accept these records</Button></div>:null}
        </section>)}
        {w.custody.map(n=><section className="turnover-party" key={n.id} aria-label={n.name+', '+categoryName(n.category)}>
          <div className="turnover-party__head"><h3>{n.name} · {categoryName(n.category)}</h3><StatusPill state={acceptedCurrent(n)?'accepted':'pending'} label={acceptedCurrent(n)?'Accepted':'Waiting for acceptance'}/></div>
          <p className="turnover-note">{n.reference} · {n.qualified?'Eligible':'Eligibility needs checking'} · Until {formatDay(n.expiresAt)}</p>
          <ul className="turnover-chips" aria-label="Records">{n.records.map((r,i)=><li key={r.id}>{r.reference??'Record '+(i+1)}</li>)}</ul>
          {!edit&&verified&&!acceptedCurrent(n)&&n.qualified&&n.recipient===membership?<div className="turnover-actions"><Button variant={primaryAccept?'primary':'secondary'} onClick={()=>void open({kind:'acceptCustody',id:n.id})}>Accept {categoryName(n.category)} records</Button></div>:null}
          {!edit&&done&&n.recipient===membership&&n.qualified?<div className="turnover-actions">{(['hold','correction','release_hold']as const).map(action=><Button key={action} variant="secondary" disabled={!!opening&&opening!==n.id+action} pending={opening===n.id+action} pendingLabel="Opening…" onClick={()=>open({kind:'custodyAction',id:n.id,action})}>{action==='hold'?'Place a hold':action==='correction'?'Add a correction':'Release a hold'}</Button>)}</div>:null}
        </section>)}
      </Card>:null}
    </div>:null}
  </div>
}
