import {useEffect,useState} from 'react'
import {useRouteLoaderData} from 'react-router'
import {Clock} from 'lucide-react'
import {Card,Disclosure,InlineError,NoAccessState,Row,RowList,Skeleton,StatusPill} from '../../../components/stage'
import {isGuest,type WorkspaceContext} from '../../auth/gateway'
import {categoryNames,type DispositionReview,type RetentionApi} from './retention'
import {privacyIdentity} from './Privacy'
import {HowThisWorks} from '../../shared/HowThisWorks'
import {useAutoRefresh} from '../../shared/useAutoRefresh'
import {formatDateTime} from '../../shared/dates'
import {Pager,PrivacyHead} from './privacy-ui'
const head={back:{to:'/admin/privacy',label:'Privacy tools'},title:'Data sources and recovery log',description:'See where information is stored and whether restored backups match the deletion log. Nothing is deleted from this page.'}
export function DispositionPage({api}:{api:RetentionApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return isGuest(c)?<section className="pv"><PrivacyHead {...head}/><NoAccessState description="Only the privacy person in charge can open this page."/></section>:<SourceReview key={privacyIdentity(c)} api={api} term={c.termId}/>}
function SourceReview({api,term}:{api:RetentionApi;term:string}){
 const[data,setData]=useState<DispositionReview|null>(null),[state,setState]=useState('loading'),[page,setPage]=useState(1),[epoch,setEpoch]=useState(0)
 useEffect(()=>{let live=true;setData(null);setState('loading');if(!api.readSources){setState('error');return}void api.readSources(term,page).then(v=>{if(live){setData(v);setState('ready')}}).catch(e=>{if(live){setData(null);setState(e?.denied?'denied':'error')}});return()=>{live=false}},[api,term,page,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 return <section className="privacy-editor pv">
  <PrivacyHead {...head}/>
  <HowThisWorks><p>Archiving keeps information instead of erasing it. Legal holds stay in place until someone removes them, even after their review date. Sources shared across terms also need their own review.</p><p>The deletion log lists erasures and redactions recorded outside the app. The app can't delete records, edit the log or prove a backup was erased. Restoring a backup needs the full log, the real keys and provider access, and a separate test copy. After that, restored records that were erased are held back.</p></HowThisWorks>
  {state==='loading'?<Skeleton rows={4} label="Loading data sources"/>
  :state==='denied'?<NoAccessState title="Only the privacy person in charge can see this page" description="Ask an admin to assign the role in Roles and access." contact={{name:'Roles and access',href:'/admin/access'}}/>
  :state==='error'?<InlineError title="Couldn't load data sources" description="Check your connection, then try again." onRetry={()=>setEpoch(n=>n+1)}/>
  :data?<>
   {data.replayRequired?<Card raised className="pv-card" role="alert"><div className="pv-actions"><StatusPill state="blocked" label="Mismatch found"/></div><h2 className="pv-h2">Restored data doesn't match the deletion log</h2><p className="pv-muted">Private workspace data stays locked until whoever handles recovery fixes the mismatch and checks the restored copy.</p></Card>
    :<Card className="pv-card"><div className="pv-actions"><StatusPill state="done" label="No mismatch found"/></div><p className="pv-muted">Restored data matches the deletion log. This doesn't check backup age, missing log entries or file erasure.</p></Card>}
   <Card className="pv-card">
    <h2 className="pv-h2">Information sources</h2>
    <div className="pv-actions">{data.catalogCurrent?<StatusPill state="done" label="All sources listed"/>:<StatusPill state="paused" label="Locked for review"/>}</div>
    {!data.catalogCurrent?<p className="pv-muted">The app's data structure changed. The source list is locked until the new or changed sources are reviewed.</p>:null}
    <ul className="pv-kv pv-kv--two">{Object.entries(categoryNames).map(([key,label])=>{const sources=data.sources.filter(s=>s.category===key),scoped=sources.filter(s=>s.scope==='term');return sources.length?<li key={key}><span className="pv-kv__k">{label}</span><span className="pv-kv__v tnum">{sources.length} sources, {scoped.reduce((n,s)=>n+(s.count??0),0)} records this term</span><span className="pv-muted pv-small">{scoped.reduce((n,s)=>n+s.held,0)} on hold{sources.some(s=>s.scope==='shared')?'. Shared sources not counted':''}</span></li>:null})}</ul>
    <Disclosure title="Technical details" meta={data.sources.length}>
     <div className="pv-form">
      <p className="pv-muted">Labels and fingerprints only, no record contents.</p>
      <ul className="pv-kv">{data.sources.map(s=><li key={s.source}><span className="pv-mono">{s.source}</span><span className="pv-muted pv-small">{categoryNames[s.category]} · {s.count===null?'Shared source (review separately)':s.count+' records this term'} · {s.held} on hold{s.preserve?' · minimal log and settings kept':''}</span></li>)}</ul>
      <h3 className="pv-h3">Records on this page</h3>
      <ul className="pv-kv">{data.items.map((i,n)=><li key={i.source+i.targetHash+n}><span className="pv-kv__v">{categoryNames[i.category]}: {i.held?'On legal hold':i.action==='retain_ledger'?'Keep in log':'Needs review'}</span><span className="pv-mono">{i.source}</span><span className="pv-mono">{i.targetHash}</span></li>)}</ul>
     </div>
    </Disclosure>
   </Card>
   <RowList title="Copies outside the app">
    {data.externalSources.map(s=><Row key={s} title={s} meta="The app can't check whether this was recovered or erased"/>)}
   </RowList>
   <Card className="pv-card">
    <h2 className="pv-h2">Deletion log</h2>
    <p className="pv-muted">{data.head.sequence===0?'No deletion receipts imported yet. That doesn\'t mean nothing was ever erased.':data.head.sequence+' deletion receipts recorded.'}</p>
    <Disclosure title="Technical details" meta={data.ledger.length}>
     <div className="pv-form">
      <p className="pv-muted">Log entries: {data.head.sequence}</p><span className="pv-mono">{data.head.entryHash}</span>
      {data.ledger.length?<RowList label="Deletion receipts" plain>{data.ledger.map(e=><Row key={e.sequence} icon={<Clock/>} title={`Receipt ${e.sequence}: ${e.action==='erase'?'Erasure':'Redaction'}`} meta={<>{categoryNames[e.category]} · Effective {formatDateTime(e.effectiveAt)}<br/><span className="pv-mono">{e.source} {e.targetHash}</span></>}/>)}</RowList>:null}
      {data.ledgerHasMore?<p className="pv-muted">More receipts on the next page.</p>:null}
     </div>
    </Disclosure>
   </Card>
   <Pager label="Review pages" page={page} hasMore={data.hasMore||data.ledgerHasMore} onPage={setPage}/>
  </>:null}
  <RowList title="Related"><Row title="How long we keep things" meta="Rules and legal holds" to="/admin/privacy/retention"/></RowList>
 </section>
}
