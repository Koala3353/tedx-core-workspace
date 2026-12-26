import {useEffect,useRef,useState} from 'react'
import {useRouteLoaderData} from 'react-router'
import {Database,Lock,ShieldCheck} from 'lucide-react'
import {Button,Card,Checkbox,Disclosure,InlineError,NoAccessState,Row,RowList,SelectField,Skeleton,StageEmptyState,StatusPill,TextField,toast} from '../../../components/stage'
import {isGuest,type WorkspaceContext} from '../../auth/gateway'
import {forgetRecordDrafts} from '../../auth/draftScope'
import {useFinDecision} from '../../finance/DecisionMemory'
import {privacyIdentity} from './Privacy'
import {HowThisWorks} from '../../shared/HowThisWorks'
import {useAutoRefresh} from '../../shared/useAutoRefresh'
import {formatDateTime,formatDay} from '../../shared/dates'
import {actionNames,categoryNames,validRetention,type Category,type RetentionApi,type RetentionCommand,type RetentionConfiguration,type RetentionDefinition,type RetentionImpact,type RetentionReview,type RetentionRule} from './retention'
import {Pager,PrivacyHead,PvAlert,PvOk} from './privacy-ui'
const categories=Object.keys(categoryNames)as Category[]
type EditableRule=Omit<RetentionRule,'days'>&{days:number|null}
const back={to:'/admin/privacy',label:'Privacy tools'}
const messages:Record<RetentionCommand['action']|'discard',string>={discard:'Your unsaved changes were discarded.',hold:'Legal hold added.',release:'Legal hold released.',save:'Draft rules saved, but they still need approval before publishing.',publish:'Your rules for how long we keep things are published.'}
export function RetentionPage({api}:{api:RetentionApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return isGuest(c)?<section className="pv"><PrivacyHead title="How long we keep things"/><NoAccessState description="Guests can't use privacy admin tools."/></section>:<Retention key={privacyIdentity(c)} api={api} term={c.termId}/>}
function Retention({api,term}:{api:RetentionApi;term:string}){
 const record='privacy-retention-'+term,[impact,setImpact]=useState<RetentionImpact|null>(null),[config,setConfig]=useState<RetentionConfiguration|null>(null),[state,setState]=useState('loading'),[epoch,setEpoch]=useState(0),[page,setPage]=useState(1),[revision,setRevision]=useState(0),[notice,setNotice]=useState(''),[locked,setLocked]=useState(false)
 useEffect(()=>{let live=true;setState('loading');void Promise.all([api.read(term,page),api.config(term)]).then(([i,c])=>{if(live){setImpact(i);setConfig(c);setState('ready')}}).catch(e=>{if(!live)return;if(e?.denied){forgetRecordDrafts(record);setImpact(null);setConfig(null);setRevision(n=>n+1);setLocked(false);setState('denied')}else setState('error')});return()=>{live=false}},[api,term,page,epoch,record])
 useAutoRefresh(()=>setEpoch(n=>n+1),{paused:locked})
 useEffect(()=>()=>forgetRecordDrafts(record),[record])
 return <section className="privacy-editor pv">
  <PrivacyHead back={back} title="How long we keep things" description="Set how long each kind of record is kept, and put holds on records that must not be removed. Nothing is deleted from this page."/>
  <HowThisWorks><p>This covers work records, uploaded files, optional profiles, guest invites, privacy requests and work activity logs. It doesn't cover copies outside the app, provider storage or backups. Archiving keeps records read-only instead of erasing them.</p><p>A hold stays until someone releases it, so its review date is only a reminder. Category rules need an owner, a reason and a period because there are no defaults. They also need approval recorded outside the app before publishing.</p></HowThisWorks>
  {notice?<PvOk>{notice}</PvOk>:null}
  {state==='loading'&&!impact?<Skeleton rows={4} label="Loading retention rules"/>
  :state==='denied'?<NoAccessState title="Only the privacy person in charge can use this page" description="Your inputs were cleared. Ask an admin to assign the role in Roles and access." contact={{name:'Roles and access',href:'/admin/access'}}/>
  :state==='error'&&!impact?<InlineError title="Couldn't load how long we keep things" description="What you typed is still here. Check your connection, then try again." onRetry={()=>setEpoch(n=>n+1)}/>
  :impact?<>
   {state==='error'?<InlineError title="Couldn't refresh" description="What you typed is still here." onRetry={()=>setEpoch(n=>n+1)}/>:null}
   <Card className="pv-card">
    <h2 className="pv-h2">1. What would be affected</h2>
    <div className="pv-actions">{impact.policyApproved?<StatusPill state="approved" label="Rules approved"/>:<StatusPill state="paused" label="No approved rules"/>}</div>
    {!impact.policyApproved?<p className="pv-muted">Nothing can be reviewed for deletion yet, because there are no approved rules or the last ones expired.</p>:null}
    {impact.counts.length?<ul className="pv-kv pv-kv--two">{impact.counts.map(c=><li key={c.category}><span className="pv-kv__k">{categoryNames[c.category]}</span><span className="pv-kv__v tnum">{c.records-c.files} records, {c.files} files</span></li>)}</ul>:null}
    <Disclosure title="Affected records and files" meta={impact.items.length}>
     {impact.items.length?<ul className="pv-kv">{impact.items.map((i,n)=><li key={i.kind+i.id}><span className="pv-kv__v">{categoryNames[i.category]}, {i.kind==='file'?'file':'record'} {n+1+(page-1)*50}</span><span className="pv-muted pv-small">{actionNames[i.action]} · Review {i.reviewOn?formatDay(i.reviewOn):'once rules are set'}</span><span className="pv-mono">{i.id}</span></li>)}</ul>:<p className="pv-muted">Nothing on this page.</p>}
     <Pager label="Affected record pages" page={page} hasMore={impact.hasMore} disabled={locked} onPage={setPage}/>
    </Disclosure>
   </Card>
  </>:null}
  {impact&&config&&state!=='denied'?<RetentionEditor key={revision} api={api} term={term} record={record} config={config} impact={impact} disabled={state!=='ready'} onLock={setLocked} refresh={()=>setEpoch(n=>n+1)} denied={()=>{forgetRecordDrafts(record);setImpact(null);setConfig(null);setRevision(n=>n+1);setState('denied');setLocked(false)}} saved={action=>{setNotice(messages[action]);toast(messages[action]);setConfig(null);setRevision(n=>n+1);setEpoch(n=>n+1)}}/>:null}
  <RowList title="Related"><Row icon={<Database/>} title="Data sources and recovery log" meta="Where information is stored, and erased records" to="/admin/privacy/disposition"/></RowList>
 </section>
}
function RuleText({definition}:{definition:RetentionDefinition|null}){return definition?<ul className="pv-kv">{definition.rules.map(r=><li key={r.category}><span className="pv-kv__v"><strong>{categoryNames[r.category]}</strong></span><span className="pv-muted pv-small">Owner: {r.owner}. Reason: {r.basis}. Review {r.days} days after the term ends, then {r.action==='archive_review'?'review for archiving':'review for deletion'}.</span></li>)}</ul>:<p className="pv-muted">No rules published yet.</p>}
function RetentionEditor({api,term,record,config,impact,disabled,onLock,refresh,denied,saved}:{api:RetentionApi;term:string;record:string;config:RetentionConfiguration;impact:RetentionImpact;disabled:boolean;onLock:(v:boolean)=>void;refresh:()=>void;denied:()=>void;saved:(action:RetentionCommand['action']|'discard')=>void}){
 const draft=config.drafts[0],privateDraft=draft&&!draft.publishedVersionId?draft:null,initial=JSON.stringify(privateDraft?.definition??config.definition??{version:1,rules:[]}),alive=useRef(true)
 useEffect(()=>{alive.current=true;return()=>{alive.current=false}},[])
 const runner={run:async(c:RetentionCommand,key:string)=>{const r=await api.run(c,key);if(alive.current&&!r.ok){if(r.error.kind==='permission_denied')denied();else if(r.error.kind==='stale_version')refresh()}return r}},m=useFinDecision(runner,record,{definition:initial,baseline:initial,base:String(privateDraft?.baseVersion??config.version),version:String(draft?.version??0),rollback:privateDraft?.rollbackVersionId??'',category:'operational',holdCategory:'term',holdObject:'',holdReason:'',holdReview:'',release:'',releaseReason:'',reason:''})
 const[review,setReview]=useState<{value:RetentionReview;signature:string}|null>(null),[confirmed,setConfirmed]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState(''),[history,setHistory]=useState(config.history),[before,setBefore]=useState(config.nextBefore)
 const value=JSON.parse(m.fields.definition)as{version:1;rules:EditableRule[]},category=m.fields.category as Category,rule=value.rules.find(r=>r.category===category)??{category,owner:'',basis:'',days:null,action:'review_disposal'},completeRules=value.rules.filter(r=>r.owner||r.basis||r.days!==null),definition={version:1,rules:completeRules},valid=validRetention(definition),dirty=m.fields.definition!==m.fields.baseline,stale=Number(m.fields.base)!==config.version||Number(m.fields.version)!==(draft?.version??0),signature=JSON.stringify([m.fields.definition,m.fields.base,m.fields.version,m.fields.rollback,draft?.draftId,config.version]),current=review?.signature===signature?review.value:null,holdEdits=!!(m.fields.holdReason||m.fields.holdReview||m.fields.releaseReason),locked=disabled||m.locked||busy
 useEffect(()=>onLock(m.locked||busy),[m.locked,busy,onLock])
 function change(fields:Record<string,string>){m.change({...m.fields,...fields})}
 function replace(v:RetentionDefinition,rollback=''){change({definition:JSON.stringify(v),rollback});setReview(null);setConfirmed(false)}
 function updateRule(patch:Partial<EditableRule>){change({definition:JSON.stringify({...value,rules:[...value.rules.filter(r=>r.category!==category),{...rule,...patch}]})});setReview(null);setConfirmed(false)}
 async function execute(command?:RetentionCommand){const action=m.pending?.command.action??command?.action,r=await m.run(command);if(r&&alive.current&&action)saved(action);return !!r}
 async function inspect(){if(!privateDraft||dirty||stale)return false;setBusy(true);setError('');try{const r=await api.preview(privateDraft.draftId);if(alive.current){setReview({value:r,signature});setConfirmed(false)}return true}catch(e){if(alive.current){setError('Couldn\'t load the review. What you typed is still here.');if((e as{denied?:boolean}).denied)denied()}return false}finally{if(alive.current)setBusy(false)}}
 const selectedHold=impact.holds.find(h=>h.id===m.fields.release),reviewAt=new Date(m.fields.holdReview).getTime()
 return <div className="pv-section" data-unsaved-changes={dirty||!!m.fields.holdReason||!!m.fields.releaseReason||!!m.fields.reason} data-pending-command={m.locked||busy}>
 <Card className="pv-card">
  <h2 className="pv-h2">2. Put records on hold</h2>
  <p className="pv-muted">Finish or discard one form before starting another. Keep the reason short and leave out private case details.</p>
  <div className="pv-form"><fieldset disabled={locked}><legend>New legal hold</legend>
   <SelectField id="hold-category" label="What to hold" value={m.fields.holdCategory} onChange={e=>change({holdCategory:e.target.value,holdObject:''})}><option value="term">Entire term</option>{categories.map(k=><option key={k} value={k}>{categoryNames[k]}</option>)}</SelectField>
   {m.fields.holdCategory!=='term'?<SelectField id="hold-object" label="Records" hint="Use the pages above to find other records. Holding the whole category covers every page." value={m.fields.holdObject} onChange={e=>change({holdObject:e.target.value})}><option value="">Everything in this category</option>{impact.items.filter(i=>i.category===m.fields.holdCategory).map((i,n)=><option key={i.kind+i.id} value={i.id}>{i.kind==='file'?'File':'Record'} {n+1} on this page</option>)}</SelectField>:null}
   <TextField id="hold-reason" label="Reason for the hold" maxLength={2000} value={m.fields.holdReason} onChange={e=>change({holdReason:e.target.value})}/>
   <TextField id="hold-review" type="datetime-local" label="Review the hold on" hint="Your device's time." value={m.fields.holdReview} onChange={e=>change({holdReview:e.target.value})}/>
   <div className="pv-actions"><Button variant="secondary" pendingLabel="Adding…" successLabel="Hold added" disabled={dirty||!!m.fields.reason||!!m.fields.releaseReason||!m.fields.holdReason.trim()||!Number.isFinite(reviewAt)||reviewAt<=Date.now()} onClick={()=>execute({action:'hold',term,category:m.fields.holdCategory==='term'?null:m.fields.holdCategory as Category,objectId:m.fields.holdObject||null,reason:m.fields.holdReason,reviewAt:new Date(reviewAt).toISOString()})}>Add hold</Button></div>
  </fieldset></div>
 </Card>
 <RowList title="Current holds" count={impact.holds.length}>
  {impact.holds.length?impact.holds.map(h=><Row key={h.id} icon={<Lock/>} title={h.category?categoryNames[h.category]:'Entire term'} meta={`${h.objectId?'One record and its files':'Everything in it'} · ${h.reason} · Review ${formatDateTime(h.reviewAt)}`} value={h.overdue?<StatusPill state="overdue" label="Review overdue"/>:<StatusPill state="active" label="On hold"/>}/>)
   :<li className="pv-empty-row"><StageEmptyState compact title="No holds yet"/></li>}
 </RowList>
 {impact.holds.length?<Card className="pv-card"><div className="pv-form"><fieldset disabled={locked}><legend>Release a hold</legend>
  <SelectField id="release-hold" label="Hold" value={m.fields.release} onChange={e=>change({release:e.target.value})}><option value="">Choose a hold</option>{impact.holds.map((h,n)=><option key={h.id} value={h.id}>Hold {n+1}: {h.category?categoryNames[h.category]:'Entire term'}, {h.reason}</option>)}</SelectField>
  <TextField id="release-reason" label="Reason for releasing it" hint="Other holds and rules still apply. Releasing doesn't delete anything." maxLength={2000} value={m.fields.releaseReason} onChange={e=>change({releaseReason:e.target.value})}/>
  <div className="pv-actions"><Button variant="secondary" pendingLabel="Releasing…" successLabel="Hold released" disabled={dirty||!!m.fields.reason||!!m.fields.holdReason||!!m.fields.holdReview||!selectedHold||!m.fields.releaseReason.trim()} onClick={()=>selectedHold?execute({action:'release',term,id:selectedHold.id,reason:m.fields.releaseReason,version:selectedHold.version}):false}>Release hold</Button></div>
 </fieldset></div></Card>:null}
 <Card className="pv-card">
  <Disclosure title="3. Set how long we keep things" icon={<ShieldCheck size={18} aria-hidden="true"/>} defaultOpen={dirty||!!privateDraft}>
   <div className="pv-form">
    <p className="pv-muted">For each category, give the person responsible, the approved reason for keeping it and how long after the term ends to review it. Categories without a rule stay blocked.</p>
    <fieldset disabled={locked}><legend>Category rule</legend>
     <SelectField id="retention-category" label="Category" value={category} onChange={e=>change({category:e.target.value})}>{categories.map(k=><option key={k} value={k}>{categoryNames[k]}</option>)}</SelectField>
     <TextField id="retention-owner" label="Person responsible" maxLength={200} value={rule.owner} onChange={e=>updateRule({owner:e.target.value})}/>
     <TextField id="retention-basis" label="Approved reason for keeping it" maxLength={2000} value={rule.basis} onChange={e=>updateRule({basis:e.target.value})}/>
     <TextField id="retention-days" type="number" min={0} max={365000} label="Days after the term ends before review" value={rule.days===null?'':String(rule.days)} onChange={e=>updateRule({days:e.target.value===''?null:Number(e.target.value)})}/>
     <SelectField id="retention-action" label="Then" value={rule.action} onChange={e=>updateRule({action:e.target.value as RetentionRule['action']})}><option value="review_disposal">Review for deletion</option><option value="archive_review">Review for archiving</option></SelectField>
    </fieldset>
    {!valid?<p className="pv-muted">Each category you fill in needs a person, a reason and a whole number of days.</p>:null}
    {stale?<div className="pv-warnbox" role="alert"><p>Someone changed the rules while you were editing. What you typed is still here. Compare the versions first.</p><div className="pv-compare"><div><p className="pv-compare__label">Published</p><RuleText definition={config.definition}/></div>{draft?<div><p className="pv-compare__label">Latest draft</p><RuleText definition={draft.definition}/></div>:null}</div><Button variant="secondary" size="sm" disabled={locked} onClick={()=>{change({base:String(config.version),version:String(draft?.version??0),rollback:''});setReview(null);setConfirmed(false)}}>Keep my version</Button></div>:null}
    <div className="pv-actions">
     <Button variant="secondary" pendingLabel="Saving…" successLabel="Draft saved" disabled={locked||stale||!valid||holdEdits} onClick={()=>valid?execute({action:'save',term,definition,baseVersion:Number(m.fields.base),version:Number(m.fields.version),rollbackVersionId:m.fields.rollback||null}):false}>Save draft</Button>
     <Button variant="secondary" pendingLabel="Loading…" disabled={locked||dirty||stale||!privateDraft} onClick={()=>inspect().then(()=>false)}>Review before publishing</Button>
    </div>
    {current?<Card raised className="pv-card"><h3 className="pv-h3">Review and publish</h3>
     <div className="pv-compare"><div><p className="pv-compare__label">Before</p><RuleText definition={current.previous}/></div><div><p className="pv-compare__label">After</p><RuleText definition={current.proposed}/></div></div>
     <p className="pv-muted">You can't publish until the outside approval for these exact rules is recorded.</p>
     <TextField id="retention-publication-reason" label="Reason for publishing" maxLength={2000} disabled={locked} value={m.fields.reason} onChange={e=>change({reason:e.target.value})}/>
     <Checkbox disabled={locked} checked={confirmed} onChange={e=>setConfirmed(e.target.checked)} label="I've checked these rules, including categories without one"/>
     <div className="pv-actions"><Button pendingLabel="Publishing…" successLabel="Published" disabled={locked||holdEdits||dirty||stale||current.stale||!confirmed||!m.fields.reason.trim()} onClick={()=>privateDraft?execute({action:'publish',draftId:privateDraft.draftId,version:privateDraft.version,reviewHash:current.reviewHash,reason:m.fields.reason}):false}>Publish rules</Button></div>
    </Card>:null}
    <Disclosure title="Past versions" meta={history.length}>
     <div className="pv-form">{history.length?history.map(h=><div key={h.id} className="pv-version"><h4 className="pv-h3">Version {h.version}</h4>{h.reason?<p className="pv-muted">{h.reason}</p>:null}<RuleText definition={h.definition}/><div className="pv-actions"><Button variant="quiet" size="sm" disabled={locked} onClick={()=>replace(h.definition,h.id)}>Restore version {h.version}</Button></div></div>):<p className="pv-muted">No past versions.</p>}
     {before?<Button variant="secondary" size="sm" disabled={locked} pendingLabel="Loading…" onClick={()=>{setBusy(true);return api.config(term,before).then(v=>{if(alive.current){setHistory([...history,...v.history]);setBefore(v.nextBefore)}return false}).catch(e=>{if(alive.current){setError('Couldn\'t load older versions. Try again.');if(e?.denied)denied()}return false}).finally(()=>{if(alive.current)setBusy(false)})}}>Show older versions</Button>:null}</div>
    </Disclosure>
   </div>
  </Disclosure>
 </Card>
 {m.error||error?<PvAlert>{m.error||error} Nothing was deleted. What you typed is still here.</PvAlert>:null}
 <div className="pv-actions">
  {m.pending?<Button variant="secondary" disabled={disabled||m.busy} pendingLabel="Trying again…" onClick={()=>execute()}>Try again</Button>:null}
  <Button variant="quiet" disabled={m.busy||busy} data-discard-edits onClick={()=>{forgetRecordDrafts(record);saved('discard')}}>Discard unsaved changes</Button>
 </div>
 </div>
}
