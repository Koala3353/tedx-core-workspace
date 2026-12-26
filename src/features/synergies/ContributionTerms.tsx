import {useEffect,useState} from 'react'
import {Link} from 'react-router'
import {Panel} from '../../components/Page'
import {InlineError,Skeleton} from '../../components/stage/states'
import {formatDay} from '../shared/dates'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import type {ContributionView,SynergiesApi} from './api'
import './synergies.css'
export function ContributionTerms({api,id}:{api:SynergiesApi;id:string}){
 const [item,setItem]=useState<ContributionView|null>(),[error,setError]=useState(false),[reload,setReload]=useState(0)
 useEffect(()=>{let live=true;void api.contribution(id).then(c=>{if(live){setItem(c);setError(false)}}).catch(()=>{if(live){setError(true);setItem(undefined)}});return()=>{live=false}},[api,id,reload])
 useAutoRefresh(()=>setReload(n=>n+1))
 return <Panel title="What was agreed">{error?<InlineError title="Couldn't load what was agreed" description="Check your connection and try again." onRetry={()=>setReload(n=>n+1)}/>:item===undefined?<Skeleton rows={2} variant="lines" label="Loading what was agreed"/>:item?<>
  <p className="record-text">{item.output}</p>
  <dl className="synergy-facts"><div><dt>Agreed deadline</dt><dd>{formatDay(item.dueOn)}</dd></div><div><dt>Who does it</dt><dd>{item.ownerName}</dd></div><div><dt>Size</dt><dd>{item.effort==='small'?'Small':item.effort==='medium'?'Medium':'Large'}</dd></div></dl>
  {item.task.dependencyBlocked?<p>Another task has to be finished before this one. You'll see which under "Needs first" on this task.</p>:null}
  <h3>Done when</h3><p className="record-text">{item.criteria}</p>
  <p className="muted">Agreed version {item.revision}. New terms only apply once both heads agree.</p>
  {item.parentId?<div className="synergy-links"><Link className="button button--secondary button--sm" to={'/deliverables/'+item.parentId}>Open the deliverable</Link></div>:<p className="muted">The deliverable isn't shared with you.</p>}
 </>:<p>This request is no longer shared with you.</p>}</Panel>
}
