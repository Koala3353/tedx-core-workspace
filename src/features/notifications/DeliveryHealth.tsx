import { useEffect,useState } from 'react'
import { formatDateTime } from '../shared/dates'
import type { DeliveryProblems,NotificationsApi } from './api'
import './device-push.css'

const channelLabel={email:'Email',telegram:'Telegram',device:'Device notifications'} as const

// Plain reasons for each problem code from public.read_delivery_problems.
const reasons:Record<string,(count:number)=>string>={
  email_bounced:n=>`${n===1?'An email':n+' emails'} bounced. Email reminders are paused for that address until it is fixed.`,
  email_failed:n=>`${n===1?'An email':n+' emails'} could not be sent after several tries (the email relay refused it or kept failing).`,
  email_unconfirmed:n=>`The email relay did not confirm ${n===1?'one email':n+' emails'}. ${n===1?'It was':'They were'} not resent, to avoid duplicates.`,
  email_retrying:n=>`${n===1?'An email is':n+' emails are'} waiting to retry after a temporary problem.`,
  telegram_blocked:n=>`Telegram refused ${n===1?'a message':n+' messages'} because the person blocked the bot or deleted the chat. Telegram is disconnected for them until they connect again.`,
  telegram_failed:n=>`Telegram rejected ${n===1?'a message':n+' messages'}. The person may need to reconnect Telegram.`,
  telegram_unconfirmed:n=>`Telegram did not confirm ${n===1?'one message':n+' messages'}. ${n===1?'It was':'They were'} not resent, to avoid duplicates.`,
  telegram_retrying:n=>`Telegram asked us to slow down. ${n===1?'One message is':n+' messages are'} waiting to retry.`,
  device_failed:n=>`${n===1?'A device notification':n+' device notifications'} could not be delivered after several tries.`,
  device_retrying:n=>`${n===1?'A device notification is':n+' device notifications are'} waiting to retry.`,
}
const setupText:Record<string,string>={
  email_not_set_up:'Email is not set up for this term because there is no approved sender, so reminder emails are not being sent.',
  email_paused_quota:'Email is paused because the daily sending limit was reached. It starts again within 24 hours.',
  email_relay_failed:'The email relay (Apps Script) did not answer its last check. Emails are on hold until it does.',
  email_not_running:'Email hasn\'t run in the last hour, so the 15-minute reminder trigger may not be installed or running.',
  telegram_not_set_up:'Telegram is not set up yet because no bot has been connected to the workspace.',
  telegram_not_running:'The Telegram sender has not run in the last hour, so Telegram alerts are on hold.',
}

/** Admin view under "Delivery problems": email, Telegram and device problems with plain reasons. */
export function DeliveryHealth({api,term,check}:{api:NotificationsApi;term:string;check:number}) {
  const [value,setValue]=useState<DeliveryProblems|null>(null)
  const [error,setError]=useState(false)
  useEffect(()=>{
    const load=api.problems
    if(!load||!check)return
    let live=true
    setError(false)
    void load(term).then(result=>{if(live)setValue(result)}).catch(()=>{if(live)setError(true)})
    return()=>{live=false}
  },[api,term,check])
  if(!api.problems||!check)return null
  if(error)return <p role="alert">Couldn't load email and Telegram delivery problems. Try again.</p>
  if(!value)return <p className="muted" role="status">Checking email and Telegram…</p>
  return <div className="delivery-health">
    <h4>Email, Telegram and devices (last 7 days)</h4>
    {value.setup.length?<ul>{value.setup.map(s=><li key={s.code}><strong>{channelLabel[s.channel]}:</strong> {setupText[s.code]??'Needs attention.'}
      {s.at?<> Last seen <time dateTime={s.at}>{formatDateTime(s.at)}</time>.</>:null}</li>)}</ul>:null}
    {value.items.length?<ul>{value.items.map(p=><li key={p.channel+p.reason}>
      <strong>{channelLabel[p.channel]}:</strong> {(reasons[p.reason]??(()=>'Delivery problem.'))(p.count)}
      {' '}{p.people===1?'1 person':`${p.people} people`}{p.names.length?`: ${p.names.join(', ')}${p.people>p.names.length?' and others':''}`:''}.
      {' '}Last <time dateTime={p.lastAt}>{formatDateTime(p.lastAt)}</time>.</li>)}</ul>
      :<p>No email, Telegram or device delivery problems in the last 7 days.</p>}
  </div>
}
