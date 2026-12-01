import {useEffect,useMemo,useRef,useState} from 'react'
import {Link,useRouteLoaderData} from 'react-router'
import {PageHeading} from '../../../components/Page'
import {Button,InlineError,SelectField,Skeleton,StageEmptyState} from '../../../components/stage'
import {isGuest,type WorkspaceContext} from '../../auth/gateway'
import {forgetRecordDrafts} from '../../auth/draftScope'
import {LayoutEditor} from './LayoutEditor'
import type {LayoutAdminApi,LayoutConfiguration,LayoutTarget} from './api'
import {HowThisWorks} from '../../shared/HowThisWorks'
import {useAutoRefresh} from '../../shared/useAutoRefresh'
import '../../overview/overview.css'
import './layouts.css'

export function LayoutsPage({api}:{api:LayoutAdminApi}){const c=useRouteLoaderData('workspace')as WorkspaceContext;return isGuest(c)?<p>Guests can't set layouts. <Link to="/shared">Open shared work</Link></p>:<LayoutsHub key={c.termId+c.termMembershipId} api={api} term={c.termId} identity={c.termMembershipId}/>}

/** Targets grouped the way people think of them: the whole workspace, then each committee with its roles, then other roles. */
function groupTargets(targets:LayoutTarget[]){
 const units=targets.filter(t=>t.kind==='unit').sort((a,b)=>a.label.localeCompare(b.label))
 const roles=targets.filter(t=>t.kind==='role')
 const owner=(role:LayoutTarget)=>units.filter(u=>role.label.toLowerCase().startsWith(u.label.toLowerCase())).sort((a,b)=>b.label.length-a.label.length)[0]
 const groups:{label:string;items:{target:LayoutTarget;text:string}[]}[]=[]
 const whole=targets.filter(t=>t.kind!=='unit'&&t.kind!=='role')
 if(whole.length)groups.push({label:'Whole workspace',items:whole.map(t=>({target:t,text:t.label}))})
 for(const u of units)groups.push({label:u.label,items:[{target:u,text:'Everyone in '+u.label},...roles.filter(r=>owner(r)?.id===u.id).sort((a,b)=>a.label.localeCompare(b.label)).map(r=>({target:r,text:r.label}))]})
 const loose=roles.filter(r=>!owner(r)).sort((a,b)=>a.label.localeCompare(b.label))
 if(loose.length)groups.push({label:'Leadership and other roles',items:loose.map(t=>({target:t,text:t.label}))})
 return groups
}

function LayoutsHub({api,term,identity}:{api:LayoutAdminApi;term:string;identity:string}){
 const[targets,setTargets]=useState<LayoutTarget[]|null>(null),[selected,setSelected]=useState(''),[data,setData]=useState<{key:string;value:LayoutConfiguration}|null>(null),[error,setError]=useState(false),[epoch,setEpoch]=useState(0),[locked,setLocked]=useState(false),generation=useRef(0)
 const target=targets?.find(t=>t.kind+':'+t.id===selected)
 // A background refresh keeps the current layout on screen; only a new choice shows the loading state.
 useEffect(()=>{let live=true;generation.current++;setError(false);void api.targets(term).then(async list=>{if(!live)return;setTargets(list);const current=list.find(t=>t.kind+':'+t.id===selected);if(current){const value=await api.read(term,current);if(live)setData({key:selected,value})}else if(selected){forgetRecordDrafts('layout-'+term);setLocked(false);setSelected('')}}).catch(e=>{if(live){if(e?.denied){forgetRecordDrafts('layout-'+term);setLocked(false)}setError(true)}});return()=>{live=false;generation.current++}},[api,term,selected,epoch])
 useAutoRefresh(()=>setEpoch(n=>n+1),{paused:locked})
 const value=data?.key===selected?data.value:null
 async function history():Promise<boolean>{if(!target||!value?.nextBefore)return false;const requested=generation.current;try{const next=await api.read(term,target,value.nextBefore);if(requested===generation.current)setData({key:selected,value:{...value,history:[...value.history,...next.history],nextBefore:next.nextBefore}});return true}catch(e){if(requested===generation.current){if((e as {denied?:boolean})?.denied)forgetRecordDrafts('layout-'+term);setError(true)}return false}}
 const groups=useMemo(()=>groupTargets(targets??[]),[targets])
 return <div className="layouts-page"><PageHeading title="Today layouts" description="Choose what Today shows by default for everyone in a committee or role."/>
 <HowThisWorks><p>Members see their committee's layout first, then their role's, then the term default. If two layouts at the same level apply to someone, they get the next broader one. Members can still rearrange their own Today, and layouts never change what anyone can access.</p></HowThisWorks>
 {error&&!targets?<InlineError title="Couldn't load layout settings" description="Check your connection and try again. Your inputs are kept unless you've lost access." onRetry={()=>setEpoch(n=>n+1)}/>
  :targets===null?<Skeleton rows={4} label="Loading layouts"/>
  :!targets.length?<StageEmptyState compact title="No groups to set up yet" description="Layouts are set per committee or role. Once committees and roles exist for this term, they show up here." action={<Link className="button button--secondary" to="/admin?view=committees">Open committees</Link>}/>
  :<>
   <div className="layouts-pick"><SelectField id="layout-target" label="Whose default layout" hint={locked?'Save or discard your changes before switching.':'Grouped by committee, with each committee\'s roles under it.'} disabled={locked} value={selected} onChange={e=>setSelected(e.target.value)}>
    <option value="">Choose a committee, role or the whole workspace</option>
    {groups.map(g=><optgroup key={g.label} label={g.label}>{g.items.map(i=><option key={i.target.kind+':'+i.target.id} value={i.target.kind+':'+i.target.id}>{i.text}</option>)}</optgroup>)}
   </SelectField></div>
   {error?<InlineError title="Couldn't refresh this layout" description="What you see may be out of date. Your inputs are kept." onRetry={()=>setEpoch(n=>n+1)}/>:null}
   {target&&value?<LayoutEditor key={selected+':'+(value.drafts[0]?.version??0)+':'+value.version} api={api} term={term} identity={identity} target={target} data={value} refreshed={()=>setEpoch(n=>n+1)} onLock={setLocked}/>:target?<Skeleton rows={3} label="Loading this layout"/>:<p className="muted">Pick a group above to see and change its layout.</p>}
   {value?.nextBefore?<Button variant="secondary" disabled={locked} pendingLabel="Loading…" onClick={history}>Show older versions</Button>:null}
  </>}
 </div>
}
