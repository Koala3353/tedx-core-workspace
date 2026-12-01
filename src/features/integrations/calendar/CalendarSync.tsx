import { useEffect,useRef,useState } from 'react'
import { Link } from 'react-router'
import { CalendarCheck } from 'lucide-react'
import { Button, Card, Disclosure } from '../../../components/stage'
import '../integrations.css'
import {formatDateTime} from '../../shared/dates'
import {RefreshButton} from '../../shared/RefreshButton'
import { CalendarSyncError,takeCalendarTerm,type CalendarSyncApi,type SyncStatus } from './api'

const failed=(error:unknown)=>error instanceof CalendarSyncError?
  ({
    stale:'This event or connection changed. Refresh the calendar and try again.',
    denied:'You don\'t have permission to use this calendar.',
    reconnect:'Ask an admin to reconnect the school Google account.',
  } as Record<string,string>)[error.code]??'Couldn\'t reach Google Calendar. The app calendar has the latest schedule.'
  :'Couldn\'t reach Google Calendar. The app calendar has the latest schedule.'

function useStatus(api:CalendarSyncApi,term:string,event?:string) {
  const [reading,setReading]=useState<{key:string;status:SyncStatus|null;error:boolean}|null>(null)
  const [revision,setRevision]=useState(0)
  const key=JSON.stringify([term,event,revision])
  useEffect(()=>{
    let live=true
    void api.status(term,event).then(status=>{if(live)setReading({key,status,error:false})})
      .catch(()=>{if(live)setReading({key,status:null,error:true})})
    return()=>{live=false}
  },[api,event,key,term])
  const current=reading?.key===key?reading:null
  return {...current,pending:current===null,refresh:()=>setRevision(n=>n+1)}
}

const label=(status:SyncStatus)=>{
  if(status.connection==='reconnect')return 'Google access needs reconnecting. Use the app calendar for the latest schedule.'
  if(status.connection==='revoking')return 'Google access is being disconnected.'
  if(status.connection==='disconnected')return 'Shared Google Calendar sync is disconnected.'
  switch(status.state){
    case 'current':return 'Published to Google Calendar. The app calendar holds the official schedule.'
    case 'queued':return status.tombstone?'Removal from Google Calendar is pending.':'A change from the app calendar is waiting to publish.'
    case 'removed':return 'Removal from Google Calendar verified.'
    case 'retry':return 'Google Calendar could not be updated. The change is waiting for another attempt.'
    case 'conflict':return 'Google Calendar needs a check. Ask an admin to look at the matching event.'
    case 'reconnect':return 'Google access needs reconnecting. Use the app calendar for the latest schedule.'
    default:return 'Ready to publish to Google Calendar.'
  }
}

export function CalendarSyncEvent({api,term,event,version,confirmed}:{
  api:CalendarSyncApi;term:string;event:string;version:number;confirmed:boolean
}) {
  const [open,setOpen]=useState(false)
  return <div className="calendar-sync-event">
    <Disclosure title="Google Calendar sync" icon={<CalendarCheck size={18} aria-hidden="true"/>} open={open} onOpenChange={setOpen}>
      {open?<CalendarSyncDetails api={api} term={term} event={event} version={version} confirmed={confirmed}/>:null}
    </Disclosure>
  </div>
}

function CalendarSyncDetails({api,term,event,version,confirmed}:{
  api:CalendarSyncApi;term:string;event:string;version:number;confirmed:boolean
}) {
  const {status,pending,error,refresh}=useStatus(api,term,event)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  async function run(queue:boolean){
    setBusy(true)
    setNotice('')
    try {
      if(queue)await api.queue(term,event,version)
      if(!await api.process(term,event))setNotice('There is no change ready to send. Check again later.')
    } catch(error){setNotice(failed(error))}
    finally{refresh();setBusy(false)}
  }
  if(pending)return <p className="int-line" role="status">Checking Google Calendar…</p>
  if(error)return <p className="int-note int-note--warn" role="status">Couldn't check Google Calendar. The app calendar has the latest schedule.</p>
  if(!status)return <p className="int-line" role="status">This event isn't on the shared Google Calendar.</p>
  const previous=status.lastVerifiedAt
  return <div className="int-block">
    <div role="status" className="int-block">
      <p><strong>{status.calendar}</strong> · {busy?'Checking the latest result with Google…':label(status)}</p>
      {previous?<p>Last verified with Google <time dateTime={previous}>{formatDateTime(previous)}</time></p>:null}
      {notice?<p className="int-note">{notice}</p>:null}
    </div>
    {status.canManage&&status.connection==='connected'&&(confirmed||status.state!==null)?<div className="int-actions">
      {status.state==='queued'||status.state==='retry'
        ?<Button variant="secondary" disabled={busy} pendingLabel="Sending…" onClick={()=>run(false)}>Send pending change to Google</Button>
        :<Button variant="secondary" disabled={busy} pendingLabel="Checking…" onClick={()=>run(true)}>
          {status.state===null?`Publish to ${status.calendar}`:'Verify with Google again'}
        </Button>}
    </div>:null}
  </div>
}

export function CalendarSyncSettings({api,term}:{api:CalendarSyncApi;term:string}) {
  const {status,refresh}=useStatus(api,term)
  const [busy,setBusy]=useState(false)
  const [notice,setNotice]=useState('')
  async function run(action:'connect'|'disconnect'|'process'|'repair') {
    setBusy(true)
    setNotice('')
    const popup=action==='connect'?window.open('about:blank','_blank'):null
    try {
      if(action==='connect'){
        if(!popup){setNotice('Allow the Google consent window, then try again.');return}
        await api.connect(term,popup)
        setNotice('Complete consent in the Google window, then check the connection here.')
      } else if(action==='disconnect') await api.disconnect(term)
      else {
        const outcome=await (action==='repair'?api.repairRemoval(term):api.process(term))
        setNotice(outcome==='verified'?'One calendar change verified with Google.':
          outcome==='retry'?'Google Calendar could not be updated. A retry is pending.':
          outcome==='conflict'?'A calendar change needs review. Check the matching Google event.':
          outcome==='reconnect'?'Reconnect the school Google account.':'No calendar change is ready to send.')
      }
    } catch(error){popup?.close();setNotice(failed(error))}
    finally {if(action!=='connect')refresh();setBusy(false)}
  }
  if(!status?.canManage)return null
  return <Card className="int-card" aria-labelledby="calendar-sync-title">
    <h2 id="calendar-sync-title">Shared Google Calendar</h2>
    <p><strong>{status.calendar}</strong> · {status.connection==='connected'?'Connection ready.':label(status)}</p>
    <p>Optional. Publish events one at a time from each event's sync status. The app calendar is the official schedule.</p>
    {notice?<p className="int-note" role="status">{notice}</p>:null}
    <div className="int-actions">
      {status.connection==='disconnected'||status.connection==='reconnect'?<Button variant="secondary" disabled={busy} onClick={()=>run('connect')}>
        {status.connection==='reconnect'?'Reconnect Google Calendar':'Connect Google Calendar'}
      </Button>:null}
      {status.connection!=='disconnected'?<Button variant="danger" disabled={busy} onClick={()=>run('disconnect')}>
        {status.connection==='revoking'?'Finish disconnecting Google Calendar':'Disconnect Google Calendar'}
      </Button>:null}
      {status.connection==='connected'?<Button variant="secondary" disabled={busy} onClick={()=>run('process')}>Send next pending change</Button>:null}
      {status.connection==='connected'&&status.pausedRemoval?<Button variant="secondary" disabled={busy} onClick={()=>run('repair')}>Retry paused removal</Button>:null}
      <RefreshButton onRefresh={refresh} disabled={busy}/>
    </div>
  </Card>
}

export function CalendarSyncCallback({api}:{api:CalendarSyncApi}) {
  const [message,setMessage]=useState('Connecting Google Calendar…')
  const attempt=useRef<Promise<void>|null>(null)
  useEffect(()=>{
    attempt.current??=(async()=>{
      const query=new URLSearchParams(window.location.search)
      window.history.replaceState(window.history.state,'',window.location.pathname)
      const term=takeCalendarTerm(),state=query.get('state')
      if(!term||!state||query.getAll('state').length!==1)throw new CalendarSyncError('stale')
      await api.finish(term,state,query.get('code'),query.get('error'))
    })()
    let live=true
    void attempt.current.then(
      ()=>{if(live)setMessage('Google Calendar connected. Return to the workspace calendar to publish selected events.')},
      error=>{if(live)setMessage(failed(error))},
    )
    return()=>{live=false}
  },[api])
  return <main className="int-callback"><div className="int-callback__card"><h1>Google Calendar connection</h1><p role="status">{message}</p><Link className="button button--secondary" to="/calendar">Open workspace calendar</Link></div></main>
}
