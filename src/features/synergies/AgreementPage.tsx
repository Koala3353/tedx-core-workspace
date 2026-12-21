import {useEffect,useState} from 'react'
import {Link,useParams,useRouteLoaderData} from 'react-router'
import {History,PencilLine} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {Card,Disclosure,StatusPill,toast} from '../../components/stage'
import {InlineError,Skeleton,StageEmptyState} from '../../components/stage/states'
import type {WorkspaceContext} from '../auth/gateway'
import {formatDay,formatDateTime} from '../shared/dates'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {HowThisWorks} from '../shared/HowThisWorks'
import {agreementStateLabel,type AgreementView,type SynergiesApi} from './api'
import {SynergyForm} from './SynergyForm'
import './synergies.css'

const tone=(state:string)=>state==='accepted'?'ok' as const:state==='countered'?'warn' as const:state==='proposed'?'info' as const:'neutral' as const
const effort=(e:string)=>e==='small'?'Small':e==='medium'?'Medium':e==='large'?'Large':e
const side=(s:string)=>s==='requester'?'Asking committee':'Committee asked'

/** One request between committees (stored as an agreement). */
export function AgreementPage({api}:{api:SynergiesApi}){
 const {agreementId=''}=useParams(),context=useRouteLoaderData('workspace') as WorkspaceContext
 return <AgreementBody key={context.termId+('memberId'in context?context.memberId:context.guestAccessId)+agreementId} api={api} id={agreementId}/>
}
function AgreementBody({api,id}:{api:SynergiesApi;id:string}){
 const [item,setItem]=useState<AgreementView|null>(),[error,setError]=useState(false),[reload,setReload]=useState(0),[savingEpoch,setSavingEpoch]=useState(0),[pendingForm,setPendingForm]=useState(''),[responseSeen,setResponseSeen]=useState(false)
 useEffect(()=>{let live=true;void api.read(id).then(a=>{if(live){setItem(a);if(a?.interface.actions.length)setResponseSeen(true);setError(false)}}).catch(()=>{if(live){setError(true)}});return()=>{live=false}},[api,id,reload])
 const refresh=()=>setReload(n=>n+1)
 useAutoRefresh(refresh,{paused:!!pendingForm})
 const ui=item?.interface,active=item?.revisions.find(r=>r.revision===item.activeRevision)
 const waiting=ui?.pendingWith?`Waiting on the ${ui.pendingWith==='requester'?ui.requesterUnitName:ui.receiverUnitName} head to answer.`:item?.state==='accepted'?(item.contributionId?'Agreed, and the person doing it has a task for it.':'Agreed.'):item?.state==='declined'?'Declined, so there is nothing more to do.':'Not waiting on anyone.'
 if(item===undefined&&!error)return <div className="synergy-detail"><h1 className="visually-hidden">Request</h1><Skeleton rows={4} variant="lines" label="Loading this request"/></div>
 if(item===undefined)return <div className="synergy-detail"><PageHeading title="Request"/><InlineError title="Couldn't load this request" description="Check your connection and try again." onRetry={pendingForm?undefined:refresh}/></div>
 if(!item)return <div className="synergy-detail"><PageHeading title="Request"/><StageEmptyState framed art="noAccess" title="You can't open this request" description="It may have been removed, or it isn't shared with you." action={<Link className="button button--secondary" to="/working-together">Requests between committees</Link>}/></div>
 return <div className="synergy-detail">
  {error?<InlineError title="Couldn't refresh this request" description="This shows what you last saw." onRetry={pendingForm?undefined:refresh}/>:null}
  <Card raised className="synergy-title">
   <div className="synergy-title__top"><StatusPill state={item.state} label={agreementStateLabel(item.state)} tone={tone(item.state)}/><span className="muted">Version {item.revision}</span></div>
   <h1>{item.terms.output}</h1>
   <p className="synergy-title__route">{ui?.requesterUnitName??'A committee'} asked {ui?.receiverUnitName??'another committee'} · from {item.requesterName}</p>
   <p className="synergy-next" role="status"><b>What happens next</b>{waiting}</p>
  </Card>
  <Card className="synergy-card" aria-labelledby="synergy-latest"><h2 id="synergy-latest">{active&&item.activeRevision===item.revision?'What was agreed':'What they asked for'}</h2>
   <dl className="synergy-facts"><div><dt>{active&&item.activeRevision===item.revision?'Agreed deadline':'Deadline asked for'}</dt><dd>{formatDay(item.terms.dueOn)}</dd></div><div><dt>Who does it</dt><dd>{ui?.ownerName??'Not picked yet. The other head will pick someone.'}</dd></div><div><dt>Size</dt><dd>{effort(item.terms.effort)}</dd></div></dl>
   <h3>Done when</h3><p className="record-text">{item.terms.criteria}</p>
   {active&&item.activeRevision!==item.revision?<p className="muted">New terms (version {item.revision}) are being discussed. Version {item.activeRevision}, due {formatDay(active.dueOn)}, still applies until both heads agree.</p>:null}
   {item.sources.length?<p>Shared files: {item.sources.map(id=>ui?.sourceOptions.find(s=>s.id===id)?.name??'Finished files').join('; ')}</p>:null}
   <div className="synergy-links">{item.contributionId?<Link className="button button--secondary button--sm" to={'/tasks/'+item.contributionId}>Open the task</Link>:null}{item.parentId?<Link className="button button--quiet button--sm" to={'/deliverables/'+item.parentId}>Open the deliverable</Link>:<span className="muted">The deliverable isn't shared with you.</span>}</div>
  </Card>
  {responseSeen?<Card className="synergy-card" aria-labelledby="synergy-answer"><h2 id="synergy-answer">Your answer</h2><SynergyForm key={'response'+savingEpoch} api={api} agreement={item} blocked={!!pendingForm&&pendingForm!=='response'} onPendingChange={p=>setPendingForm(p?'response':'')} onRefresh={refresh} onSaved={r=>{setResponseSeen(false);toast(r.state==='accepted'?'Agreed. They\'ll see it right away.':r.state==='declined'?'Declined. They\'ll see your note.':'Changes sent. They\'ll see your suggestion.');setSavingEpoch(n=>n+1);refresh()}}/></Card>:null}
  {ui?.canAmend&&item.parentId?<Disclosure title="Suggest new terms" icon={<PencilLine size={18} strokeWidth={1.75}/>}><SynergyForm key={'amend'+savingEpoch} api={api} parentId={item.parentId} agreement={item} amend blocked={!!pendingForm&&pendingForm!=='amend'} onPendingChange={p=>setPendingForm(p?'amend':'')} onRefresh={refresh} onSaved={r=>{toast(`New terms sent as version ${r.revision}.`);setSavingEpoch(n=>n+1);refresh()}}/></Disclosure>:null}
  <HowThisWorks><p>One head asks, and then the other committee's head accepts, declines or suggests changes. Once it's agreed, the person named gets a task for the work.</p><p>If new terms are being discussed, the earlier agreed version still applies until both heads accept the new one.</p></HowThisWorks>
  <Disclosure title="History" icon={<History size={18} strokeWidth={1.75}/>} meta={item.revisions.length+item.confirmations.length}>
   <ol className="synergy-history">{item.revisions.map(r=><li key={r.revision}><h3>Version {r.revision} · {side(r.side)}</h3><p className="record-text">{r.output}</p><p className="record-text">{r.criteria}</p><p className="muted">Due {formatDay(r.dueOn)} · {effort(r.effort)} · sent {formatDateTime(r.recordedAt)}</p>{r.reason?<p className="record-text muted">Why: {r.reason}</p>:null}</li>)}</ol>
   {item.confirmations.length?<><h3>Answers</h3><ol className="synergy-history">{item.confirmations.map((c,i)=><li key={i}><p>Version {c.revision} · {side(c.side)} · {c.decision==='accept'?'Agreed':c.decision==='decline'?'Declined':c.decision==='counter'?'Suggested changes':'Asked'}</p><p className="muted">{formatDateTime(c.recordedAt)}</p>{c.reason?<p className="record-text">{c.reason}</p>:null}</li>)}</ol></>:null}
  </Disclosure>
 </div>
}
