import { useEffect,useRef,useState } from 'react'
import { SelectField } from '../../../components/TextField'
import { Link } from 'react-router'
import { CalendarCheck } from 'lucide-react'
import { Button, Card, Disclosure } from '../../../components/stage'
import '../integrations.css'
import {formatDateTime} from '../../shared/dates'
import {RefreshButton} from '../../shared/RefreshButton'
import { CalendarSyncError,takeCalendarTerm,type CalendarColors,type CalendarSyncApi,type SyncStatus } from './api'

const failed=(error:unknown)=>error instanceof CalendarSyncError?
  ({
    stale:'This event or connection changed, so refresh the calendar and try again.',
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
  if(status.connection==='reconnect')return 'Google access needs reconnecting, so use the app calendar for the latest schedule.'
  if(status.connection==='revoking')return 'Google access is being disconnected.'
  if(status.connection==='disconnected')return 'Shared Google Calendar sync is disconnected.'
  switch(status.state){
    case 'current':return 'Published to Google Calendar, but the app calendar holds the official schedule.'
    case 'queued':return status.tombstone?'Removal from Google Calendar is pending.':'A change from the app calendar is waiting to publish.'
    case 'removed':return 'Removal from Google Calendar verified.'
    case 'retry':return 'Google Calendar could not be updated, so the change is waiting for another attempt.'
    case 'conflict':return 'Google Calendar needs a check, so ask an admin to look at the matching event.'
    case 'reconnect':return 'Google access needs reconnecting, so use the app calendar for the latest schedule.'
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
      if(!await api.process(term,event))setNotice('There is no change ready to send yet, so check again later.')
    } catch(error){setNotice(failed(error))}
    finally{refresh();setBusy(false)}
  }
  if(pending)return <p className="int-line" role="status">Checking Google Calendar…</p>
  if(error)return <p className="int-note int-note--warn" role="status">Couldn't check Google Calendar, but the app calendar has the latest schedule.</p>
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
          outcome==='retry'?'Google Calendar could not be updated, so a retry is pending.':
          outcome==='conflict'?'A calendar change needs review, so check the matching Google event.':
          outcome==='reconnect'?'Reconnect the school Google account.':'No calendar change is ready to send.')
      }
    } catch(error){popup?.close();setNotice(failed(error))}
    finally {if(action!=='connect')refresh();setBusy(false)}
  }
  if(!status?.canManage&&!status?.canColor)return null
  const counts=status.counts
  return <Card className="int-card" aria-labelledby="calendar-sync-title">
    <h2 id="calendar-sync-title">Shared Google Calendar</h2>
    <p><strong>{status.calendar}</strong> · {status.connection==='connected'?'Connected, and it updates about every 15 minutes.':label(status)}</p>
    <p>Core events and every task or deliverable the whole committee can see, once it has a due date, appear here as all-day entries titled [COMMITTEE] Name. People assigned to a task are added as guests. If anyone edits these directly in Google, the app's version replaces the edit.</p>
    {counts?<p className="int-line">{counts.published} on Google Calendar · {counts.waiting} waiting{counts.stuck?` · ${counts.stuck} need a check`:''}</p>:null}
    {notice?<p className="int-note" role="status">{notice}</p>:null}
    {status.canManage?<div className="int-actions">
      {status.connection==='disconnected'||status.connection==='reconnect'?<Button variant="secondary" disabled={busy} onClick={()=>run('connect')}>
        {status.connection==='reconnect'?'Reconnect Google Calendar':'Connect Google Calendar'}
      </Button>:null}
      {status.connection!=='disconnected'?<Button variant="danger" disabled={busy} onClick={()=>run('disconnect')}>
        {status.connection==='revoking'?'Finish disconnecting Google Calendar':'Disconnect Google Calendar'}
      </Button>:null}
      {status.connection==='connected'?<Button variant="secondary" disabled={busy} onClick={()=>run('process')}>Send next pending change</Button>:null}
      {status.connection==='connected'&&status.pausedRemoval?<Button variant="secondary" disabled={busy} onClick={()=>run('repair')}>Retry paused removal</Button>:null}
      <RefreshButton onRefresh={refresh} disabled={busy}/>
    </div>:<p className="int-line">Only the calendar's custodian can connect or disconnect Google.</p>}
    {status.canColor?<CommitteeColors api={api} term={term}/>:null}
  </Card>
}

// Google Calendar's fixed event colours (colorId 1-11).
const googleColors:[string,string,string][]=[
  ['1','Lavender','#7986cb'],['2','Sage','#33b679'],['3','Grape','#8e24aa'],['4','Flamingo','#e67c73'],
  ['5','Banana','#f6bf26'],['6','Tangerine','#f4511e'],['7','Peacock','#039be5'],['8','Graphite','#616161'],
  ['9','Blueberry','#3f51b5'],['10','Basil','#0b8043'],['11','Tomato','#d50000'],
]
const swatch=(id:string|undefined)=>googleColors.find(c=>c[0]===id)?.[2]

function CommitteeColors({api,term}:{api:CalendarSyncApi;term:string}) {
  const [loaded,setLoaded]=useState<CalendarColors|null|'error'>(null)
  const [draft,setDraft]=useState<Record<string,string>>({})
  const [saving,setSaving]=useState(false)
  const [notice,setNotice]=useState('')
  useEffect(()=>{
    let live=true
    api.colors(term).then(value=>{if(live){setLoaded(value);setDraft(value?.colors??{})}},()=>{if(live)setLoaded('error')})
    return()=>{live=false}
  },[api,term])
  if(loaded===null)return <p className="int-line" role="status">Loading committee colours…</p>
  if(loaded==='error')return <p className="int-note int-note--warn" role="status">Couldn't load committee colours, so refresh to try again.</p>
  const rows=[{id:'core',label:'Core-wide'},...loaded.units.map(u=>({id:u.id,label:`${u.name} (${u.code})`}))]
  const changed=JSON.stringify(Object.entries(draft).sort())!==JSON.stringify(Object.entries(loaded.colors).sort())
  async function save(){
    if(loaded===null||loaded==='error')return
    setSaving(true);setNotice('')
    try{const next=await api.saveColors(term,draft);setLoaded(next);setDraft(next.colors);setNotice('Colours saved. Google Calendar picks them up on the next update.')}
    catch(error){setNotice(failed(error))}
    finally{setSaving(false)}
  }
  return <div className="int-block cal-colors">
    <h3>Committee colours</h3>
    <p className="int-line">Match these to the colours the Core calendar already uses. If you leave one on "Calendar default", it uses the calendar's own colour.</p>
    <div className="cal-colors__grid">
      {rows.map(row=><div key={row.id} className="cal-colors__row">
        <span className="cal-colors__dot" aria-hidden="true" style={{background:swatch(draft[row.id])??'var(--fill-2)'}}/>
        <SelectField id={'cal-color-'+row.id} label={row.label} value={draft[row.id]??''} disabled={saving}
          onChange={e=>{const value=e.target.value;setDraft(d=>{const next={...d};if(value)next[row.id]=value;else delete next[row.id];return next})}}>
          <option value="">Calendar default</option>
          {googleColors.map(([id,name])=><option key={id} value={id}>{name}</option>)}
        </SelectField>
      </div>)}
    </div>
    {notice?<p className="int-note" role="status">{notice}</p>:null}
    <div className="int-actions">
      <Button variant="primary" disabled={!changed||saving} pendingLabel="Saving…" onClick={save}>Save colours</Button>
      {changed?<Button variant="secondary" disabled={saving} onClick={()=>setDraft(loaded.colors)}>Undo changes</Button>:null}
    </div>
  </div>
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
      ()=>{if(live)setMessage('Google Calendar is connected, so return to the workspace calendar to publish selected events.')},
      error=>{if(live)setMessage(failed(error))},
    )
    return()=>{live=false}
  },[api])
  return <main className="int-callback"><div className="int-callback__card"><h1>Google Calendar connection</h1><p role="status">{message}</p><Link className="button button--secondary" to="/calendar">Open workspace calendar</Link></div></main>
}
