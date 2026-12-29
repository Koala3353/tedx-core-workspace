import {useEffect,useState} from 'react'
import {useNavigate} from 'react-router'
import {Panel} from '../../components/Page'
import {Disclosure} from '../../components/stage'
import {InlineError,SectionLoader} from '../../components/stage/states'
import type {SynergiesApi,SynergyOptions} from './api'
import {CommitteeWork} from './WorkingTogetherPage'
import {SynergyForm} from './SynergyForm'
export function ContributionsPanel({api,termId,parentId,onPendingChange}:{api:SynergiesApi;termId:string;parentId:string;onPendingChange?:(pending:boolean)=>void}){
 const [options,setOptions]=useState<SynergyOptions|null>(),[error,setError]=useState(false),[reload,setReload]=useState(0),navigate=useNavigate()
 useEffect(()=>{let live=true;void api.options(termId,parentId).then(o=>{if(live){setOptions(o);setError(false)}}).catch(()=>{if(live){setError(true)}});return()=>{live=false}},[api,termId,parentId,reload])
 return <Panel title="Help from other committees"><CommitteeWork api={api} termId={termId} parentId={parentId} view="parent" headingLevel={3}/>
  {error?<InlineError title="Couldn't load the request form" description="Nothing was sent. Please try again." onRetry={()=>setReload(n=>n+1)} noDeveloper/>:null}
  {options===undefined&&!error?<SectionLoader rows={1} label="Loading the request form"/>:null}
  {options?<Disclosure title="Request from another committee"><p className="muted">Ask another committee to do part of this deliverable. Their head can then accept, decline or suggest changes.</p><SynergyForm api={api} options={options} parentId={parentId} onPendingChange={onPendingChange} onRefresh={()=>setReload(n=>n+1)} onSaved={r=>void navigate('/working-together/'+r.agreementId)}/></Disclosure>:null}
 </Panel>
}
