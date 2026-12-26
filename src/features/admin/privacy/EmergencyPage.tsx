import{useEffect,useState}from'react'
import{useRouteLoaderData}from'react-router'
import{Bell}from'lucide-react'
import{Button,Card,InlineError,NoAccessState,Row,RowList,SelectField,Skeleton,StageEmptyState,StatusPill,TextField,toast}from'../../../components/stage'
import{isGuest,type WorkspaceContext}from'../../auth/gateway'
import{forgetRecordDrafts}from'../../auth/draftScope'
import{useFinDecision}from'../../finance/DecisionMemory'
import{privacyIdentity}from'./Privacy'
import{HowThisWorks}from'../../shared/HowThisWorks'
import{useAutoRefresh}from'../../shared/useAutoRefresh'
import{formatDateTime,formatDay}from'../../shared/dates'
import{Pager,PrivacyHead,PvAlert,PvOk}from'./privacy-ui'
import type{EmergencyApi,EmergencyCommand,EmergencyHub,EmergencyPlan,EmergencyRequest}from'./emergency'
const states={pending:'Waiting for a second person in charge',approved:'Approved for the stated time',declined:'Declined',revoked:'Revoked',expired:'Expired',suspended:'Paused: the setup or person in charge changed'}
const pill:Record<EmergencyRequest['status'],{state:string;label:string}>={pending:{state:'pending',label:'Waiting for approval'},approved:{state:'approved',label:'Approved'},declined:{state:'declined',label:'Declined'},revoked:{state:'cancelled',label:'Ended'},expired:{state:'archived',label:'Expired'},suspended:{state:'paused',label:'Paused'}}
const head={back:{to:'/admin/privacy',label:'Privacy tools'},title:'Temporary Budget access',description:'Ask to see one Budget plan for a limited time. Another privacy person in charge has to approve it first.'}
export function EmergencyPage({api}:{api:EmergencyApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return isGuest(c)?<section className="pv"><PrivacyHead {...head}/><NoAccessState description="Guests can't request temporary Budget access."/></section>:<Emergency key={privacyIdentity(c)} api={api} term={c.termId}/>}
function Emergency({api,term}:{api:EmergencyApi;term:string}){
 const record='privacy-emergency-'+term,[data,setData]=useState<EmergencyHub|null>(null),[mode,setMode]=useState('loading'),[epoch,setEpoch]=useState(0),[page,setPage]=useState(1),[notice,setNotice]=useState(''),[revision,setRevision]=useState(0)
 function denied(){forgetRecordDrafts(record);setData(null);setMode('denied');setRevision(n=>n+1)}
 useEffect(()=>{let live=true;setMode('loading');void api.read(term,page).then(v=>{if(live){setData(v);setMode('ready')}}).catch(e=>{if(live){if(e?.denied)denied();else setMode('error')}});return()=>{live=false}},[api,term,page,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1))
 useEffect(()=>()=>forgetRecordDrafts(record),[record])
 const saved=()=>{setNotice('Saved.');toast('Saved');setData(null);setEpoch(n=>n+1);setRevision(n=>n+1)}
 return <section className="privacy-editor pv">
  <PrivacyHead {...head}/>
  <HowThisWorks><p>Access covers one plan version and always ends. It doesn't open attached files or Check-ins, and it doesn't let you make Budget decisions. Also, approving or requesting it needs a stronger sign-in set up by the school.</p></HowThisWorks>
  {notice?<PvOk>{notice}</PvOk>:null}
  {mode==='loading'&&!data?<Skeleton rows={3} label="Loading temporary access"/>
  :mode==='denied'?<NoAccessState title="You don't have access to this page anymore" description="Your inputs were cleared."/>
  :mode==='error'&&!data?<InlineError title="Couldn't load temporary access" description="What you typed is still here. Check your connection, then try again." onRetry={()=>setEpoch(n=>n+1)}/>
  :data?<>
   <Card className="pv-card">
    <h2 className="pv-h2">Before you start</h2>
    <ul className="pv-kv">
     <li><span className="pv-kv__k">Budget records</span><span className="pv-kv__v">{data.financeReady?<StatusPill state="done" label="Set up"/>:<StatusPill state="paused" label="Not set up yet"/>}</span>{!data.financeReady?<span className="pv-muted pv-small">An owner, reason and how long we keep them for Budget records still need approval.</span>:null}</li>
     <li><span className="pv-kv__k">Your sign-in</span><span className="pv-kv__v">{data.strongSession?<StatusPill state="done" label="Strong enough"/>:<StatusPill state="paused" label="Stronger sign-in needed"/>}</span>{!data.strongSession?<span className="pv-muted pv-small">Set up the school's stronger sign-in with your school account, then sign in again.</span>:null}</li>
    </ul>
   </Card>
   <RowList title="Your access updates" count={data.notices.length}>
    {data.notices.length?data.notices.map((n,i)=><Row key={i} icon={<Bell/>} title={states[n.state as keyof typeof states]??'Access review updated'} meta={formatDateTime(n.at)}/>):<li className="pv-empty-row"><StageEmptyState compact title="No updates yet"/></li>}
   </RowList>
  </>:null}
  {data&&mode!=='denied'?<RequestForm key={revision} api={api} term={term} record={record} data={data} disabled={mode!=='ready'} denied={denied} refresh={()=>setEpoch(n=>n+1)} saved={saved}/>:null}
  {data&&mode==='ready'?<section className="pv-section" aria-labelledby="pv-em-list"><h2 className="pv-h2" id="pv-em-list">{data.canReview?'Requests to review':'Your requests'}</h2>
   {data.requests.length?data.requests.map(r=><Card key={r.id} className="pv-card">
    <div className="pv-reply__meta"><h3 className="pv-h3">{r.reference}, version {r.revision}</h3><StatusPill state={pill[r.status].state} label={pill[r.status].label}/></div>
    <p className="pv-muted">{r.requesterName} · {states[r.status]} · Ends {formatDateTime(r.expiresAt)}</p>
    <p className="privacy-text">{r.reason}</p>
    {r.own&&r.canRead?<PlanReader api={api} term={term} request={r}/>:null}
    <DecisionForm api={api} term={term} record={record} request={r} data={data} denied={denied} refresh={()=>setEpoch(n=>n+1)} saved={saved}/>
   </Card>):<StageEmptyState compact title="No temporary access requests"/>}
   <Pager label="Request pages" page={page} hasMore={data.hasMore||data.targetsHasMore} onPage={setPage}/>
  </section>:null}
 </section>
}
function RequestForm({api,term,record,data,disabled,denied,refresh,saved}:{api:EmergencyApi;term:string;record:string;data:EmergencyHub;disabled:boolean;denied:()=>void;refresh:()=>void;saved:()=>void}){
 const m=useFinDecision({run:async(c:EmergencyCommand,key:string)=>{const r=await api.run(c,key);if(!r.ok){if(r.error.kind==='permission_denied')denied();else if(r.error.kind==='stale_version')refresh()}return r}},record+':request',{target:'',minutes:'',reason:''}),target=data.targets.find(t=>t.revisionId===m.fields.target),minutes=Number(m.fields.minutes),locked=disabled||m.locked
 async function send(c?:EmergencyCommand){const r=await m.run(c);if(r)saved();return !!r}
 return <Card raised className="pv-card" data-unsaved-changes={!!m.fields.reason||!!m.fields.minutes} data-pending-command={m.locked}>
  <h2 className="pv-h2">Request temporary access</h2>
  <p className="pv-muted">Pick a plan and say briefly why you need it. Don't copy plan details into the reason. Longest allowed: {data.maxMinutes??'not set'} minutes.</p>
  <div className="pv-form"><fieldset disabled={locked}><legend className="visually-hidden">Temporary access request</legend>
   <SelectField id="emergency-target" label="Budget plan version" value={m.fields.target} onChange={e=>m.change({...m.fields,target:e.target.value})}><option value="">Choose a plan</option>{data.targets.map(t=><option key={t.revisionId} value={t.revisionId}>{t.reference}, version {t.revision}: {t.title}</option>)}</SelectField>
   <TextField id="emergency-minutes" type="number" label="How many minutes?" min={1} max={data.maxMinutes??60} value={m.fields.minutes} onChange={e=>m.change({...m.fields,minutes:e.target.value})}/>
   <TextField id="emergency-reason" label="Why do you need it?" maxLength={2000} value={m.fields.reason} onChange={e=>m.change({...m.fields,reason:e.target.value})}/>
   <div className="pv-actions"><Button pendingLabel="Sending…" successLabel="Request sent" disabled={!target||!data.financeReady||!data.strongSession||!Number.isSafeInteger(minutes)||minutes<1||minutes>(data.maxMinutes??0)||!m.fields.reason.trim()} onClick={()=>target?send({action:'request',term,workId:target.workId,revisionId:target.revisionId,minutes,reason:m.fields.reason}):false}>Request access</Button></div>
  </fieldset></div>
  {m.pending?<div className="pv-actions"><Button variant="secondary" disabled={disabled||m.busy} pendingLabel="Sending…" onClick={()=>send()}>Try again</Button></div>:null}
  {m.error?<PvAlert>{m.error}</PvAlert>:null}
 </Card>
}
function DecisionForm({api,term,record,request:r,data,denied,refresh,saved}:{api:EmergencyApi;term:string;record:string;request:EmergencyRequest;data:EmergencyHub;denied:()=>void;refresh:()=>void;saved:()=>void}){
 const m=useFinDecision({run:async(c:EmergencyCommand,key:string)=>{const v=await api.run(c,key);if(!v.ok){if(v.error.kind==='permission_denied')denied();else if(v.error.kind==='stale_version')refresh()}return v}},record+':review:'+r.id,{reason:'',version:String(r.version),decision:r.own?'revoke':'approve'}),stale=Number(m.fields.version)!==r.version,eligible=['pending','approved'].includes(r.state)&&(r.own||data.canReview),decision=m.fields.decision as'approve'|'decline'|'revoke'
 async function act(c?:EmergencyCommand){const v=await m.run(c);if(v)saved();return !!v}
 return <div className="pv-form pv-decision" data-unsaved-changes={!!m.fields.reason} data-pending-command={m.locked}>
  <h4 className="pv-h3">{r.own?'End your temporary access':'Review this request'}</h4>
  {stale?<div className="pv-warnbox" role="alert"><p>This request changed. Your reason is kept. Check the current status above first.</p><Button variant="secondary" size="sm" disabled={m.locked} onClick={()=>m.change({...m.fields,version:String(r.version)})}>Keep my reason</Button></div>:null}
  <fieldset disabled={m.locked||!eligible}><legend className="visually-hidden">{r.own?'End your access':'Your decision'}</legend>
   {!r.own?<SelectField id={'emergency-decision-'+r.id} label="Decision" value={m.fields.decision} onChange={e=>m.change({...m.fields,decision:e.target.value})}><option value="approve">Approve until the requested end time</option><option value="decline">Decline</option><option value="revoke">End access now</option></SelectField>:null}
   <TextField id={'emergency-review-'+r.id} label={r.own?'Why are you ending it?':'Reason for your decision'} maxLength={2000} value={m.fields.reason} onChange={e=>m.change({...m.fields,reason:e.target.value})}/>
   <div className="pv-actions"><Button variant={decision==='approve'?'secondary':'danger'} pendingLabel="Saving…" successLabel="Saved" disabled={stale||!m.fields.reason.trim()||decision!=='revoke'&&!data.strongSession||decision==='approve'&&(!data.financeReady||r.status==='expired'||r.state!=='pending')||decision==='decline'&&(r.status==='expired'||r.state!=='pending')} onClick={()=>act({action:'review',term,id:r.id,decision,version:Number(m.fields.version),reason:m.fields.reason})}>{r.own?'End my access':'Save decision'}</Button>
   {m.pending?<Button variant="secondary" disabled={m.busy} pendingLabel="Saving…" onClick={()=>act()}>Try again</Button>:null}</div>
  </fieldset>
  {m.error?<PvAlert>{m.error}</PvAlert>:null}
 </div>
}
function PlanReader({api,term,request:r}:{api:EmergencyApi;term:string;request:EmergencyRequest}){
 const[plan,setPlan]=useState<EmergencyPlan|null>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false)
 useEffect(()=>{setPlan(null);setError('');return()=>setPlan(null)},[r.id,r.expiresAt,r.status])
 useEffect(()=>{if(!plan)return;const timer=window.setTimeout(()=>{setPlan(null);setError('The plan is hidden now that your temporary access has ended.')},Math.max(0,Date.parse(plan.expiresAt)-Date.now()));return()=>window.clearTimeout(timer)},[plan])
 const php=(v:string)=>'₱'+(BigInt(v)/100n).toLocaleString('en-PH')+'.'+(BigInt(v)%100n).toString().padStart(2,'0')
 return <div className="pv-form">
  <div className="pv-actions"><Button variant="secondary" disabled={busy} pendingLabel="Opening…" onClick={()=>{setBusy(true);setPlan(null);setError('');return api.plan(term,r.id).then(p=>{setPlan(p);return false}).catch(()=>{setError('Couldn\'t open the plan. Your access may have ended or changed. Check the request status and try again.');return false}).finally(()=>setBusy(false))}}>Open Budget plan</Button></div>
  {error?<PvAlert>{error}</PvAlert>:null}
  {plan?<div className="pv-compare"><div>
   <h4 className="pv-h3">Plan version {plan.revision}</h4>
   <p className="pv-muted">Access ends {formatDateTime(plan.expiresAt)}.</p>
   <ul className="pv-kv">
    <li><span className="pv-kv__k">Purpose</span><span className="pv-kv__v">{plan.purpose}</span></li>
    <li><span className="pv-kv__k">Fund source</span><span className="pv-kv__v">{plan.fundSource}</span></li>
    <li><span className="pv-kv__k">Planned</span><span className="pv-kv__v">{plan.plannedOn?formatDay(plan.plannedOn):'Not given'}</span></li>
    <li><span className="pv-kv__k">Terms and risks</span><span className="pv-kv__v">{plan.termsRisks}</span></li>
    <li><span className="pv-kv__k">Requested total</span><span className="pv-kv__v tnum">{php(plan.requestedTotalCentavos)}</span></li>
   </ul>
   <ul className="pv-kv">{plan.lines.map((l,i)=><li key={i}><span className="pv-kv__v">{l.description}</span><span className="pv-muted pv-small tnum">{l.quantityMilli/1000} × {php(l.unitAmountCentavos)} = {php(l.totalCentavos)}</span></li>)}</ul>
  </div></div>:null}
 </div>
}
