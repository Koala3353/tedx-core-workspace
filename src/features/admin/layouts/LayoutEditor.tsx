import {useEffect,useState} from 'react'
import {Button,Card,Checkbox,TextField,confirmSheet,toast} from '../../../components/stage'
import {useFinDecision} from '../../finance/DecisionMemory'
import {LayoutControls} from '../../overview/LayoutControls'
import {LayoutPreview} from '../../overview/LayoutPreview'
import {defaultLayout,type Layout} from '../../overview/layout'
import {widgetCatalog} from '../../../app/widgetCatalog'
import type {LayoutAdminApi,LayoutCommand,LayoutConfiguration,LayoutTarget,LayoutReview} from './api'

function Description({layout}:{layout:Layout|null}){return layout?<ol className="layout-desc">{layout.widgets.map(w=><li key={w.id}>{widgetCatalog.find(c=>c.id===w.id)?.label} · {w.size==='wide'?'Full width':'Half width'}</li>)}{!layout.widgets.length?<li>No extra views. Tasks and help still show.</li>:null}</ol>:<p className="muted">Built-in default (nothing published).</p>}

/**
 * Edit, save, review and publish the default Today layout for one group. Three steps, each with a
 * visible result: Save draft (toast), Review (the before/after panel opens and scrolls into view),
 * Publish (toast). Every disabled button says why next to it.
 */
export function LayoutEditor({api,term,identity,target,data,refreshed,onLock}:{api:LayoutAdminApi;term:string;identity:string;target:LayoutTarget;data:LayoutConfiguration;refreshed:()=>void;onLock:(locked:boolean)=>void}){
 const draft=data.drafts[0],initial=JSON.stringify(draft?.definition??data.definition??defaultLayout('member'))
 const mem=useFinDecision<LayoutCommand,{version:number}>(api,'layout:layout-'+term+':'+target.kind+':'+target.id+':'+identity,{layout:initial,baseline:initial,reason:'',rollback:draft?.rollbackVersionId??'',baselineRollback:draft?.rollbackVersionId??''})
 const layout=JSON.parse(mem.fields.layout)as Layout,[review,setReview]=useState<LayoutReview|null>(null),[ack,setAck]=useState(false),[error,setError]=useState(''),dirty=mem.fields.layout!==mem.fields.baseline||mem.fields.rollback!==mem.fields.baselineRollback
 const unpublishedDraft=!!draft&&!draft.publishedVersionId
 // Hold background refreshes while there is anything on screen they would wipe (edits, an open review).
 useEffect(()=>onLock(mem.locked||dirty||!!review),[mem.locked,dirty,review,onLock])
 function change(next:Layout,rollback=''){mem.change({...mem.fields,layout:JSON.stringify(next),rollback});setReview(null);setAck(false)}
 async function save():Promise<boolean>{
  setReview(null);setAck(false);setError('')
  const r=await mem.run({action:'save',term,target,definition:layout,baseVersion:data.version,version:draft?.version??0,rollbackVersionId:mem.fields.rollback||null})
  if(!r)return false
  toast('Draft saved. Review it next, then publish.');refreshed();return true
 }
 async function inspect():Promise<boolean>{
  if(!draft||dirty)return false
  setError('');setAck(false)
  try{setReview(await api.preview(draft.draftId));requestAnimationFrame(()=>document.getElementById('layout-review')?.scrollIntoView({block:'start',behavior:'smooth'}));return true}
  catch{setError('Couldn\'t load the review. Your layout is kept. Try again.');return false}
 }
 async function publish():Promise<boolean>{
  if(!review||review.stale||!ack||!draft||dirty||!mem.fields.reason.trim())return false
  const r=await mem.run({action:'publish',draftId:draft.draftId,version:draft.version,reviewHash:review.reviewHash,reason:mem.fields.reason})
  if(!r)return false
  setReview(null);setAck(false);toast('Layout published for '+target.label+'.');refreshed();return true
 }
 const publishBlock=!review?null:review.stale?'The published layout changed since you saved. Save again, then review.':!ack?'Tick "I\'ve checked this layout" to publish.':!mem.fields.reason.trim()?'Say why you\'re publishing.':null
 return <div className="layout-editor" data-edit-form data-pending-command={mem.locked} data-unsaved-changes={dirty||!!mem.fields.reason}>
 {data.repaired?<p role="alert" className="layout-note">The saved or published layout uses views that no longer exist, so the editor starts from the default. Save, review and publish it to fix the layout.</p>:null}
 <Card raised className="layout-card">
  <h2 className="layout-card__title">Draft for {target.label}</h2>
  <p className="muted">Only you see this draft until you publish it. Tasks and help always stay at the top.</p>
  {mem.fields.rollback?<p className="layout-note">You're editing a copy of an older version. Save and review it to publish it again.</p>:null}
  <LayoutControls disabled={mem.locked} audience="member" layout={layout} message="This is the default for everyone in this group, not just you." onChange={change} onReset={()=>change(defaultLayout('member'))}/>
  <div className="layout-steps">
   <Button variant="secondary" pendingLabel="Saving…" successLabel="Saved" disabled={mem.locked&&!mem.busy} onClick={save}>{dirty?'Save draft':'Save draft again'}</Button>
   {unpublishedDraft?<Button variant="secondary" pendingLabel="Loading review…" disabled={dirty||mem.locked} onClick={inspect}>Review before publishing</Button>:null}
  </div>
  <p className="layout-hint" role="status">{dirty?'You have unsaved changes. Save the draft, then review it.':!unpublishedDraft?(data.definition?'This is the published layout. Change something and save to start a new draft.':'Save a draft first. Then you can review and publish it.'):review?'Check the review below, then publish.':'Saved. Review it to publish.'}</p>
  <LayoutPreview layout={layout}/>
 </Card>
 {review?<Card raised className="layout-card" id="layout-review" aria-labelledby="layout-review-title">
  <h2 className="layout-card__title" id="layout-review-title">Review before publishing</h2>
  <div className="layout-compare"><div><h3>Now</h3>{review.previousUnsupported?<p>An old layout that no longer works. Publishing replaces it.</p>:<Description layout={review.previous}/>}</div><div><h3>After you publish</h3><Description layout={review.proposed}/></div></div>
  <TextField id="layout-reason" label="Why are you publishing this?" hint="Shown in Past versions" maxLength={2000} disabled={mem.locked} value={mem.fields.reason} onChange={e=>mem.change({...mem.fields,reason:e.target.value})}/>
  <Checkbox label="I've checked this layout" checked={ack} disabled={mem.locked||review.stale} onChange={e=>setAck(e.target.checked)}/>
  <Button pendingLabel="Publishing…" successLabel="Published" disabled={!!publishBlock} onClick={publish}>Publish layout</Button>
  {publishBlock?<p className="layout-hint">{publishBlock}</p>:null}
 </Card>:null}
 {mem.pending?<div className="layout-retry"><p role="alert">{mem.error||'That didn\'t go through.'} Your layout is kept.</p><Button variant="secondary" pendingLabel="Trying again…" onClick={async()=>{const r=await mem.run();if(!r)return false;toast('Done.');refreshed();return true}}>Try again</Button></div>:error||mem.error?<p role="alert" className="layout-error">{error||mem.error} Your layout is kept. If someone else changed it, check it before saving again.</p>:null}
 <Card className="layout-card">
  <h2 className="layout-card__title">Past versions</h2>
  {data.history.length?<ol className="layout-history">{data.history.map(h=><li key={h.id}><p className="layout-history__head">Version {h.version} · {h.reason}{h.rollbackVersionId?' · Restored from an earlier version':''}</p>{h.supported===false?<p className="muted">Uses views that no longer exist, so it can't be restored.</p>:<Description layout={h.definition}/>}{h.supported===false?null:<Button size="sm" variant="quiet" disabled={mem.locked} onClick={()=>void(async()=>{if(dirty&&!await confirmSheet({title:'Replace your draft with version '+h.version+'?',body:'Your unsaved changes to this layout are lost. Nothing changes for anyone until you publish.',confirmLabel:'Replace my draft',cancelLabel:'Keep my draft',tone:'danger'}))return;change(h.definition,h.id);toast('Version '+h.version+' copied into your draft. Save it to keep it.',{tone:'info'})})()}>Copy version {h.version} into my draft</Button>}</li>)}</ol>:<p className="muted">No layout published for this group yet.</p>}
 </Card>
 </div>
}
