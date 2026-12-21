import { useCallback,useEffect,useRef,useState } from 'react'
import { telegramProofHash,telegramStartCode,type TelegramApi,type TelegramStatus } from './api'
import { Button } from '../../../components/stage'
import { announceAlertsChanged } from '../../notifications/push'
import '../../notifications/device-push.css'

const codeOf=(error:unknown)=>error&&typeof error==='object'&&'code'in error?(error as {code:unknown}).code:undefined
// The link code is valid for 8 minutes; keep checking a little less than that.
const WATCH_MS=7.5*60_000,POLL_MS=3000

/**
 * Connect Telegram in a few taps: Connect Telegram, Open Telegram, Start. The bot links the chat as soon
 * as Start is pressed and this view notices on its own. Connected shows the account, a test button and
 * Disconnect. Used in Settings > Alerts and reminders, on the Notifications page and in setup.
 */
export function TelegramConnect({api,term,hideWhenUnavailable=false,compact=false}:{api:TelegramApi;term:string;hideWhenUnavailable?:boolean
  /** In the reminder card: the card already says why, so no intro line, and Connect is the main button. */
  compact?:boolean}) {
  const [status,setStatus]=useState<TelegramStatus|null>(null)
  const [loadError,setLoadError]=useState(false)
  const [revision,setRevision]=useState(0)
  const [busy,setBusy]=useState<''|'start'|'unlink'|'test'>('')
  const [url,setUrl]=useState('')
  const [watchUntil,setWatchUntil]=useState(0)
  const [notice,setNotice]=useState('')
  const [error,setError]=useState('')
  const wasLinked=useRef<boolean|null>(null)
  const check=useCallback(()=>setRevision(n=>n+1),[])

  useEffect(()=>{
    let live=true
    void api.status(term).then(value=>{
      if(!live)return
      setStatus(value);setLoadError(false)
      if(value.state==='linked'){
        // Tell the rest of the page (the reminder card, Settings rows) that reminders changed.
        if(wasLinked.current===false){setNotice('Telegram is connected, so alerts will arrive there.');announceAlertsChanged()}
        setUrl('');setWatchUntil(0)
      }
      if(value.attempt==='expired'&&value.state!=='linked'){setUrl('');setWatchUntil(0)}
      wasLinked.current=value.state==='linked'
    }).catch(()=>{if(live)setLoadError(true)})
    return()=>{live=false}
  },[api,term,revision])

  // While a link is open in Telegram, check every few seconds and when the person comes back to this tab.
  useEffect(()=>{
    if(!watchUntil)return
    const timer=window.setInterval(()=>{if(Date.now()>watchUntil){setWatchUntil(0);check()}else check()},POLL_MS)
    const back=()=>{if(document.visibilityState==='visible')check()}
    document.addEventListener('visibilitychange',back)
    return()=>{window.clearInterval(timer);document.removeEventListener('visibilitychange',back)}
  },[watchUntil,check])

  async function connect(){
    if(busy)return
    setBusy('start');setError('');setNotice('')
    try{
      const code=telegramStartCode()
      await api.run(term,{action:'start',hash:await telegramProofHash(code),key:crypto.randomUUID()})
      setUrl(api.startUrl(code))
      setWatchUntil(Date.now()+WATCH_MS)
      wasLinked.current=false
    }catch(cause){
      const code=codeOf(cause)
      setError(code==='no_bot'?'Telegram isn\'t set up for this workspace yet.'
        :code==='permission'?'You can\'t connect Telegram with your current access.'
          :'Couldn\'t start connecting. Try again.')
    }finally{setBusy('')}
  }

  async function disconnect(){
    if(busy)return
    setBusy('unlink');setError('');setNotice('')
    try{
      await api.run(term,{action:'unlink',hash:null,key:crypto.randomUUID()})
      setNotice('Telegram is disconnected, so you won\'t get alerts there anymore.')
      check()
    }catch{setError('Couldn\'t disconnect Telegram. Try again.')}
    finally{setBusy('')}
  }

  async function test(){
    if(busy)return
    setBusy('test');setError('');setNotice('')
    try{
      const {sentNow}=await api.sendTest(term)
      setNotice(sentNow?'Test message sent. Check Telegram.':'Test message queued, and it should arrive within 15 minutes.')
      check()
    }catch(cause){
      const code=codeOf(cause)
      setError(code==='rate_limited'?'You just sent one, so wait a minute and then try again.'
        :code==='not_linked'?'Telegram isn\'t connected anymore. Connect it again.'
          :'Couldn\'t send a test message. Try again.')
      if(code==='not_linked')check()
    }finally{setBusy('')}
  }

  if(loadError&&!status)return <div className="telegram-connect"><p className="muted" role="status">Couldn't check Telegram right now.</p>
    <Button variant="secondary" size="sm" onClick={check}>Try again</Button></div>
  if(!status)return <p className="muted" role="status">Checking Telegram…</p>
  if(!status.bot&&status.state!=='linked')return hideWhenUnavailable?null
    :<p className="muted" role="status">Telegram alerts aren't set up for this workspace yet.</p>

  const linked=status.state==='linked'
  const testLine=status.test==='failed'?'The last test message didn\'t go through. Try again, or reconnect Telegram.'
    :status.test==='uncertain'?'Telegram didn\'t confirm the last test message. Check the chat.'
      :status.test==='waiting'?'A test message is waiting to go out.':''
  const issueLine=!linked?'':status.issue==='retry'?'Telegram asked us to slow down, so the next alert will go out shortly.'
    :status.issue==='uncertain'?'Telegram didn\'t confirm the last alert. Check the workspace for updates.'
      :status.issue==='failed'?'The last Telegram alert couldn\'t be delivered, but your updates are still in the workspace.':''
  return <div className="telegram-connect">
    {compact&&!linked&&!url&&status.state!=='relink'?null:<p role="status">{linked?<>Connected{status.name?<> as <strong>{status.name}</strong></>:null}. Alerts also arrive in Telegram.</>
      :status.state==='relink'?'Telegram stopped receiving alerts (the bot was blocked, stopped or the chat was deleted). Connect again to turn them back on.'
        :url?'Open Telegram and press Start, and this page updates once it\'s connected.'
          :'Get a short Telegram message with a button back to the item.'}</p>}
    {issueLine?<p className="muted">{issueLine}</p>:null}
    {linked&&testLine&&!notice?<p className="muted">{testLine}</p>:null}
    <div className="telegram-connect__actions">
      {linked?<>
        <Button variant="secondary" size="sm" pendingLabel="Sending…" onClick={()=>test()}>Send a test message</Button>
        <Button variant="quiet" size="sm" pendingLabel="Disconnecting…" onClick={()=>disconnect()}>Disconnect</Button>
      </>:url?<>
        <a className="button button--sm" href={url} target="_blank" rel="noopener noreferrer" onClick={()=>setWatchUntil(Date.now()+WATCH_MS)}>Open Telegram</a>
        <Button variant="quiet" size="sm" disabled={!!busy} onClick={()=>connect()}>Get a new link</Button>
      </>:<Button variant="secondary" size="sm" pendingLabel="Starting…" onClick={()=>connect()}>{status.state==='relink'?'Connect Telegram again':'Connect Telegram'}</Button>}
    </div>
    {url&&!watchUntil?<p className="muted">If it isn't connected yet, get a new link and try again, since each link lasts 8 minutes.</p>:null}
    {notice?<p className="telegram-connect__note telegram-connect__note--ok" role="status">{notice}</p>:null}
    {error?<p className="telegram-connect__note" role="alert">{error}</p>:null}
  </div>
}
