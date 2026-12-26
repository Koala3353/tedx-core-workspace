import {Button} from '../../../components/stage'
import {formatDateTime} from '../../shared/dates'
import {confirmSheet} from '../../../components/stage'
import {useState} from 'react'
import {Panel} from '../../../components/Page'
import type {ConfigurationApi,History,Kind} from './api'
import { StageEmptyState } from '../../../components/stage'
export function HistoryBrowser({api,type,kind,initial,locked,restore}:{api:ConfigurationApi;type:string;kind:Kind;initial:History[];locked:boolean;restore:(h:History)=>void}){
 const[items,setItems]=useState(initial),[before,setBefore]=useState<number|null>(initial.length===50?initial.at(-1)!.version:null),[busy,setBusy]=useState(false),[error,setError]=useState('')
 async function older(){if(!api.history||before===null)return;setBusy(true);setError('');try{const page=await api.history(type,before);setItems(old=>[...old,...page.items.filter(h=>!old.some(x=>x.id===h.id))]);setBefore(page.nextBefore)}catch{setError('Couldn\'t load older history. You may not have access. Your draft is still here.')}finally{setBusy(false)}}
 return <Panel title="Published versions"><p>Restoring copies an older version into your draft. Nothing changes for members until you save, check and publish it, and later versions stay in this list.</p>{items.filter(h=>h.kind===kind).length?<ol>{items.filter(h=>h.kind===kind).map(h=><li key={h.id}><p>Version {h.version} · {formatDateTime(h.publishedAt)} · {h.reason}</p><ul>{'stages'in h.definition?h.definition.stages.map(s=><li key={s.key}>{s.label}</li>):h.definition.fields.map(f=><li key={f.key}>{f.label}</li>)}</ul><Button variant="secondary" disabled={locked||busy} onClick={()=>void(async()=>{if(await confirmSheet({title:'Copy version '+h.version+' into your draft?',body:'Anything you changed and didn\'t save is lost. Members see no change until you check and publish.',confirmLabel:'Replace my draft',cancelLabel:'Keep my draft',tone:'danger'}))restore(h)})()}>Copy version {h.version} into my draft</Button></li>)}</ol>:<StageEmptyState level={3} compact title="Nothing has been published here yet" />}{before!==null&&api.history?<Button variant="secondary" disabled={busy||locked} onClick={()=>void older()}>Show older versions</Button>:null}{error?<p role="alert">{error}</p>:null}</Panel>
}
