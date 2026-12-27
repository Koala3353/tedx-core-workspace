import { bounded } from '../files/validation.ts'

export type CalendarFaultCode = 'retry' | 'reconnect' | 'conflict'
export class CalendarFault extends Error {
  readonly code: CalendarFaultCode
  constructor(code: CalendarFaultCode) { super(code); this.code = code }
}

// One mirrored entry, as calendar_sync_desired() builds it. Dates are all-day; endOn is exclusive.
export type CoreEvent = {
  title:string;startOn:string;endOn:string;description:string;path:string;colorId:string|null;guests:string[]
  /** Tasks and deliverables: Google shows details to the invited people only, and "busy" to other readers. */
  private?:boolean
}
export type CalendarChange = {id:string;version:number;tombstone:boolean;etag:string|null;event:CoreEvent|null}
type RemoteDate = {date?:string;dateTime?:string}
type RemoteEvent = {
  id?:string;status?:string;etag?:string;summary?:string;start?:RemoteDate;end?:RemoteDate;colorId?:string
  extendedProperties?:{private?:Record<string,string>;shared?:Record<string,string>}
  description?:string;visibility?:string;attendees?:{email?:string}[];recurrence?:unknown[];recurringEventId?:string
}

const root='https://www.googleapis.com/calendar/v3'
const timeZone='Asia/Manila'
const eventId=/^[a-v0-9]{5,1024}$/
const day=/^\d{4}-\d{2}-\d{2}$/
const email=/^[^\s@<>()",;]{1,64}@[a-z0-9.-]{1,190}\.[a-z]{2,}$/i
export const calendarId=/^[a-z0-9._-]{1,160}@group\.calendar\.google\.com$/i

export function validEvent(value:unknown):value is CoreEvent {
  const e=value as CoreEvent
  return Boolean(e) && typeof e.title==='string' && e.title.trim().length>0 && e.title.length<=1000
    && day.test(e.startOn) && day.test(e.endOn) && e.endOn>e.startOn
    && typeof e.description==='string' && e.description.length<=4000
    && typeof e.path==='string' && /^\/[a-z]+(\/[0-9a-f-]{36})?$/.test(e.path)
    && (e.colorId===null || /^([1-9]|1[01])$/.test(e.colorId))
    && (e.private===undefined || typeof e.private==='boolean')
    && Array.isArray(e.guests) && e.guests.length<=50 && e.guests.every(g=>typeof g==='string'&&email.test(g))
}

const audience=(event:CoreEvent)=>event.private?'private':'default'
const guestSet=(list:string[])=>[...new Set(list.map(g=>g.toLowerCase()))].sort().join('\n')
export function describe(event:CoreEvent,portal:string) {
  return [event.description.trim(),'Open in the TEDx portal: '+portal+event.path].filter(Boolean).join('\n\n')
}

export function googleCalendar(fetcher: typeof fetch=fetch) {
  async function request(access:string,url:URL,method='GET',payload?:unknown,etag?:string) {
    const headers:Record<string,string>={Authorization:'Bearer '+access}
    if (payload) headers['Content-Type']='application/json'
    if (etag) headers['If-Match']=etag
    try {
      return await fetcher(url,{method,headers,body:payload?JSON.stringify(payload):undefined,redirect:'error',signal:AbortSignal.timeout(8000)})
    } catch { throw new CalendarFault('retry') }
  }
  async function read<T>(response:Response):Promise<T> {
    try {return JSON.parse(new TextDecoder().decode(await bounded(response.body,65536))) as T}
    catch {throw new CalendarFault('retry')}
  }
  async function check(response:Response) {
    if (response.ok) return
    if (response.status===401) throw new CalendarFault('reconnect')
    if (response.status===403) {
      const body=await read<{error?:{errors?:{reason?:string}[]}}>(response).catch(()=>null)
      if (body?.error?.errors?.some(issue=>['rateLimitExceeded','userRateLimitExceeded','quotaExceeded'].includes(issue.reason??'')))
        throw new CalendarFault('retry')
      throw new CalendarFault('reconnect')
    }
    if (response.status===412 || response.status===429 || response.status>=500) throw new CalendarFault('retry')
    throw new CalendarFault('conflict')
  }
  // The approved target must be a secondary calendar this account owns, in Manila time.
  async function target(access:string,id:string) {
    if (!calendarId.test(id)) throw new CalendarFault('reconnect')
    const url=new URL(root+'/users/me/calendarList/'+encodeURIComponent(id))
    url.searchParams.set('fields','id,summary,primary,accessRole,timeZone,deleted')
    const response=await request(access,url)
    if (response.status===404) throw new CalendarFault('reconnect')
    await check(response)
    const record=await read<{id:string;summary:string;primary?:boolean;accessRole:string;timeZone:string;deleted?:boolean}>(response)
    if (record.id!==id || record.primary || record.deleted || record.accessRole!=='owner' || record.timeZone!==timeZone
      || !record.summary?.trim()) throw new CalendarFault('reconnect')
    return record.summary
  }

  // Only entries this workspace created are ever changed or removed.
  const ours = (remote:RemoteEvent,id:string) => remote.id===id
    && remote.extendedProperties?.private?.workspaceEvent===id && !remote.recurrence?.length && !remote.recurringEventId
    && typeof remote.etag==='string' && /^"[^"\r\n]{1,200}"$/.test(remote.etag)
  const remoteGuests=(remote:RemoteEvent)=>guestSet((remote.attendees??[]).map(a=>a.email??'').filter(Boolean))

  function matches(remote:RemoteEvent,event:CoreEvent,portal:string) {
    return remote.status==='confirmed' && remote.summary===event.title && (remote.description??'')===describe(event,portal)
      && (remote.colorId??null)===event.colorId && remote.start?.date===event.startOn && remote.end?.date===event.endOn
      && remoteGuests(remote)===guestSet(event.guests) && (remote.visibility??'default')===audience(event)
  }

  async function apply(access:string,calendar:string,change:CalendarChange,portal:string,verify:()=>Promise<void>=async()=>{}) {
    if (!eventId.test(change.id) || !calendarId.test(calendar)) throw new CalendarFault('conflict')
    const collection=new URL(root+'/calendars/'+encodeURIComponent(calendar)+'/events')
    const item=new URL(collection.href+'/'+change.id)
    const response=await request(access,item)
    let remote:RemoteEvent|null=null
    if (response.status!==404 && response.status!==410) {
      await check(response)
      remote=await read<RemoteEvent>(response)
      if (!ours(remote,change.id)) throw new CalendarFault('conflict')
    }
    if (change.tombstone) {
      if (!remote || remote.status==='cancelled') return {etag:null}
      item.searchParams.set('sendUpdates',remote.attendees?.length?'all':'none')
      await verify()
      const removed=await request(access,item,'DELETE',undefined,remote.etag)
      if (removed.status!==404 && removed.status!==410) await check(removed)
      return {etag:null}
    }
    const event=change.event
    if (!event || !validEvent(event)) throw new CalendarFault('conflict')
    if (remote && matches(remote,event,portal)) return {etag:remote.etag!}
    const body:Record<string,unknown>={id:change.id,status:'confirmed',summary:event.title,description:describe(event,portal),
      start:{date:event.startOn},end:{date:event.endOn},transparency:'transparent',visibility:audience(event),
      attendees:event.guests.map(address=>({email:address})),guestsCanModify:false,guestsCanInviteOthers:false,
      extendedProperties:{private:{workspaceEvent:change.id}},
    }
    if (event.colorId) body.colorId=event.colorId
    else if (remote?.colorId) body.colorId=null
    // Invitations go out only when the guest list changes, not on every edit.
    const guestsChanged=guestSet(event.guests)!==(remote&&remote.status!=='cancelled'?remoteGuests(remote):'')
    const endpoint=remote?item:collection
    endpoint.searchParams.set('sendUpdates',guestsChanged&&event.guests.length?'all':'none')
    await verify()
    // The portal is the source of truth: an entry edited in Google is overwritten with the portal's version.
    const written=await request(access,endpoint,remote?'PUT':'POST',body,remote?.etag)
    if (written.status===409 && !remote) throw new CalendarFault('retry')
    await check(written)
    const confirmed=await read<RemoteEvent>(written)
    if (!ours(confirmed,change.id)) throw new CalendarFault('conflict')
    return {etag:confirmed.etag!}
  }
  return {target,apply}
}
