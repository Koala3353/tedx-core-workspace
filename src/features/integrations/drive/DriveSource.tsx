import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import {RefreshButton} from '../../shared/RefreshButton'
import { Cloud } from 'lucide-react'
import { Button, StatusPill } from '../../../components/stage'
import '../integrations.css'
import { type DriveApi, type DriveState, DriveUiError, takeDriveConsentTerm } from './api'

const messages: Record<string,string> = {
  denied:'Drive access was declined or blocked, but you can still paste a link or upload a file.',
  reconnect:'Connect Drive again to continue, or paste a link or upload a file instead.',
  file_unavailable:'Google couldn\'t confirm you can open that file. Choose another, or ask its owner for access.',
  stale:'The work or your selection changed, so reload the page and then choose again.',
  unavailable:'Drive isn\'t responding right now, but you can still paste a link or upload a file.',
}

function driveMessage(error: unknown) {
  return error instanceof DriveUiError ? messages[error.code]??messages.unavailable : messages.unavailable
}

export function DriveSource({api,term,work,version,onSaved}: {
  api: DriveApi; term: string; work: string; version: number; onSaved: ()=>void
}) {
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const [manage,setManage]=useState(false)
  const [retry,setRetry]=useState<string|null>(null)
  const operation=useRef<AbortController|null>(null)
  useEffect(()=>()=>operation.current?.abort(),[])

  async function run(checked?: string) {
    if (operation.current) return
    const active=new AbortController()
    operation.current=active
    setBusy(true);setError('');setNotice('');setManage(false)
    try {
      const selection=checked??(await api.select(term,work,version,active.signal))?.selection
      if (active.signal.aborted || !selection) return
      setRetry(selection)
      const saved=await api.attach(term,work,selection)
      if (active.signal.aborted) return
      setRetry(null);setNotice('Link saved · '+saved.name);onSaved()
    } catch (cause) {
      if (active.signal.aborted) return
      const code=cause instanceof DriveUiError?cause.code:'unavailable'
      if (code!=='unavailable') setRetry(null)
      setManage(code==='reconnect' || code==='denied')
      setError(driveMessage(cause))
    } finally {
      operation.current=null
      if (!active.signal.aborted) setBusy(false)
    }
  }

  return <div className="int-block">
    <div className="int-actions"><Button variant="secondary" icon={<Cloud/>} disabled={!busy&&!!retry} pending={busy} pendingLabel="Checking the file…" onClick={()=>{void run()}}>Choose a file from Drive</Button></div>
    {busy?<p className="int-line" role="status">Checking the file…</p>:null}
    {notice?<p className="int-note int-note--ok" role="status">{notice}</p>:null}
    {error?<p className="int-note int-note--warn" role="alert">{error}</p>:null}
    {retry&&!busy?<div className="int-actions"><Button onClick={()=>run(retry)} pendingLabel="Trying again…">Try again</Button>
      <Button variant="quiet" onClick={()=>{setRetry(null);setError('')}}>Clear selection</Button></div>:null}
    {manage?<div className="int-actions"><Link className="button button--secondary" to={'/account?term='+encodeURIComponent(term)+'#drive-connection'}>Manage your Drive connection</Link></div>:null}
  </div>
}

const pill: Record<DriveState,{state:string;label:string}> = {
  disconnected:{state:'not_started',label:'Not connected'},
  awaiting_consent:{state:'pending',label:'Waiting for Google'},
  consent_saved:{state:'done',label:'Connected'},
  revocation_pending:{state:'paused',label:'Paused'},
}

const states: Record<DriveState,string> = {
  disconnected:'Drive isn\'t connected this term.',
  awaiting_consent:'Still waiting for Google consent, but you can start again.',
  consent_saved:'Drive is connected.',
  revocation_pending:'Drive is paused here, so disconnect again to finish removing access at Google.',
}

export function DriveConnection({api,term}: {api: DriveApi; term: string}) {
  const [state,setState]=useState<DriveState>()
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')

  async function refresh() {
    setBusy(true);setError('')
    try {setState(await api.status(term))}
    catch(cause){setError(driveMessage(cause));setState(undefined)}
    finally {setBusy(false)}
  }

  async function start() {
    const tab=window.open('about:blank','_blank')
    if (!tab) {setError('Allow a new tab to open Google consent, then try again.');return}
    setBusy(true);setError('')
    try {await api.connect(term,tab);setState('awaiting_consent')}
    catch(cause){tab.close();setError(driveMessage(cause))}
    finally{setBusy(false)}
  }

  async function disconnect() {
    setBusy(true);setError('')
    try {await api.disconnect(term);setState('disconnected')}
    catch(cause){setState(await api.status(term).catch(()=>undefined));setError(driveMessage(cause))}
    finally{setBusy(false)}
  }

  // Lives in the Settings "Connections" sheet: load the status when it opens.
  useEffect(()=>{void refresh()},[term])
  return <div className="int-block" aria-busy={busy||undefined}>
    <p>This is optional. If you connect Drive, you can pick files directly. You still choose each file, and Google still controls who can open it.</p>
    <div className="int-status"><span className="int-status__name">Google Drive</span>{state?<span role="status"><StatusPill state={pill[state].state} label={pill[state].label}/></span>:busy?<span className="int-line" role="status">Checking…</span>:null}</div>
    {state?<p className="int-line">{states[state]}</p>:null}
    {error?<p className="int-note int-note--warn" role="alert">{error}</p>:null}
    <div className="int-actions">
      {state!=='consent_saved'&&state!=='revocation_pending'?<Button disabled={busy} onClick={()=>start()} pendingLabel="Opening Google…">Connect Drive in a new tab</Button>:null}
      {state==='consent_saved'||state==='revocation_pending'?<Button variant="danger" disabled={busy} onClick={()=>disconnect()} pendingLabel="Disconnecting…">Disconnect Drive</Button>:null}
      <RefreshButton onRefresh={()=>void refresh()} disabled={busy}/>
    </div>
  </div>
}

export function DriveCallback({api}: {api: DriveApi}) {
  const [result,setResult]=useState('')
  const attempt=useRef<Promise<void>|null>(null)
  useEffect(()=>{
    if (!attempt.current) {
      attempt.current=(async()=>{
        const params=new URLSearchParams(location.search)
        history.replaceState(history.state,'',location.pathname)
        const term=takeDriveConsentTerm(),state=params.get('state')
        if (!term || !state || params.getAll('state').length!==1) throw new DriveUiError('stale')
        await api.finish(term,state,params.get('code'),params.get('error'))
      })()
    }
    let live=true
    void attempt.current.then(
      ()=>{if(live)setResult('Drive is connected, so go back to the workspace tab to choose a file.')},
      error=>{if(live)setResult(error instanceof DriveUiError&&error.code==='stale'
        ?'This connection attempt ended, so go back to the workspace tab to try again.':driveMessage(error))},
    )
    return ()=>{live=false}
  },[api])
  return <main className="int-callback"><div className="int-callback__card">
    <h1>Connect Google Drive</h1>
    <p role="status">{result||'Connecting Drive…'}</p>
    {result?<Button variant="secondary" onClick={()=>window.close()}>Close this tab</Button>:null}
  </div></main>
}
