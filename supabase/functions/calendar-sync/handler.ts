import { bounded } from '../files/validation.ts'
import { GoogleConsentError, type schoolGoogleConsent } from '../google-oauth/consent.ts'
import { driveHash, driveNonce, isDriveUuid, makeDriveAttempt, openDriveToken, sealDriveToken } from '../google-oauth/protocol.ts'
import { CalendarFault, type CalendarChange, type googleCalendar } from './provider.ts'

export type CredentialAction = 'read'|'start'|'claim'|'finish'|'cancel'|'disconnect'|'revoked'
type Connection = { calendarId?:string; state?:string; generation?:string; sealed?:string }
type Subject = { id:string; email:string }
type Job = CalendarChange & { work:string; lease:string; generation:string }
type JobAction = 'claim'|'claim_removal'|'verify'|'finish'|'reconcile'
type Outcome = 'verified'|'retry'|'reconnect'|'conflict'
export interface CalendarBackend {
  authorize(jwt:string,term:string):Promise<Subject>
  credential(term:string,subject:string,action:CredentialAction,guard?:string,sealed?:string):Promise<Connection>
  job(term:string,action:JobAction,fields:{ generation:string; work?:string; lease?:string; version?:number; outcome?:Outcome; etag?:string|null }):Promise<Job|null>
  workerTargets():Promise<{term:string;subject:string}[]>
}
/** relaySecret: the key shared with the Apps Script project (APPS_SCRIPT_HMAC_SECRET), which starts the scheduled runs. */
export type CalendarOptions = { portal:string; relaySecret?:string }

const codes = {invalid:400,denied:403,reconnect:409,file_unavailable:404,unavailable:503,stale:409}
const consentErrors = ['access_denied','admin_policy_enforced','org_internal','invalid_scope']
// One scheduled run stops claiming new entries after this long, so it ends well inside the function limit.
// Apps Script waits at most 60 seconds for a reply; whatever is left goes out on the next run.
const workerBudgetMs = 40_000

/**
 * Scheduled runs are signed like the calls to ops-report: ?ts=<unix seconds>&sig=hex(HMAC-SHA256(secret, ts+'.'+body)).
 * Repeating a signed call within its 5 minutes only starts another run, and entries are claimed with leases.
 */
export async function signedRun(url:URL,raw:string,secret:string,now=Date.now()) {
  const ts=url.searchParams.get('ts')??'', sig=(url.searchParams.get('sig')??'').toLowerCase()
  if(!/^\d{10}$/.test(ts)||!/^[0-9a-f]{64}$/.test(sig)||!raw||raw.length>1024) return false
  if(Math.abs(Math.floor(now/1000)-Number(ts))>300) return false
  const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(secret),{name:'HMAC',hash:'SHA-256'},false,['verify'])
  const bytes=new Uint8Array(sig.match(/../g)!.map(pair=>parseInt(pair,16)))
  if(!await crypto.subtle.verify('HMAC',key,bytes,new TextEncoder().encode(ts+'.'+raw))) return false
  // The same key signs other calls, so the body must ask for exactly this job.
  try { const body=JSON.parse(raw) as Record<string,unknown>; return body?.v===1&&body.kind==='calendar-sync'&&String(body.ts)===ts } catch { return false }
}

export function calendarSyncHandler(backend:CalendarBackend,consent:ReturnType<typeof schoolGoogleConsent>,
  provider:ReturnType<typeof googleCalendar>,key:CryptoKey,origin:string,options:CalendarOptions) {

  // Publishes one claimed entry and records the outcome. Returns null when nothing is waiting.
  async function publishNext(term:string,connection:{calendarId:string;generation:string},
    access:()=>Promise<string>,check:()=>Promise<void>,repair=false,work?:string):Promise<Outcome|null> {
    const {calendarId,generation}=connection
    const job=await backend.job(term,repair?'claim_removal':'claim',{generation,work})
    if(!job) return null
    if(job.generation!==generation || !isDriveUuid(job.work) || !isDriveUuid(job.lease)
      || (work!==undefined && job.work!==work) || !Number.isSafeInteger(job.version)
      || (repair&&(!job.tombstone||job.event!==null))) throw new GoogleConsentError('stale')
    const guard={generation,work:job.work,lease:job.lease,version:job.version}
    let etag:string|null=null
    let outcome:Outcome='verified'
    try {
      const result=await provider.apply(await access(),calendarId,job,options.portal,async()=>{
        try {
          await check()
          await backend.job(term,'verify',guard)
        } catch {
          throw new CalendarFault('retry')
        }
      })
      etag=result.etag
    } catch(error) {
      if(error instanceof CalendarFault) outcome=error.code
      else if(error instanceof GoogleConsentError&&['denied','reconnect'].includes(error.code)) outcome='reconnect'
      else outcome='retry'
    }
    await backend.job(term,'finish',{...guard,outcome,etag})
    return outcome
  }

  // Opens the custodian's stored Google access once per run.
  function accessFor(context:string,connection:{calendarId:string;sealed:string}) {
    let token:Promise<string>|null=null
    return ()=>token??=(async()=>{
      const refresh=await openDriveToken(key,'refresh:'+context,connection.sealed)
      const {access}=await consent.refresh(refresh)
      await provider.target(access,connection.calendarId)
      return access
    })()
  }

  async function runWorker() {
    const started=Date.now()
    const report:Record<string,Record<string,number>>={}
    for(const {term,subject} of await backend.workerTargets()) {
      if(!isDriveUuid(term)||!isDriveUuid(subject)) continue
      const tally:Record<string,number>={}
      report[term]=tally
      try {
        const {calendarId,generation,sealed,state}=await backend.credential(term,subject,'read')
        if(state!=='connected'||!calendarId||!generation||!sealed) { tally.skipped=1; continue }
        await backend.job(term,'reconcile',{generation})
        const access=accessFor('calendar:'+term+':'+subject,{calendarId,sealed})
        while(Date.now()-started<workerBudgetMs) {
          const outcome=await publishNext(term,{calendarId,generation},access,async()=>{})
          if(!outcome) break
          tally[outcome]=(tally[outcome]??0)+1
          if(outcome==='reconnect') break
        }
      } catch(error) {
        tally.failed=1
        console.error('calendar worker',term,error instanceof Error?error.message:'error')
      }
    }
    return report
  }

  return async (request:Request) => {
    const headers:Record<string,string> = {
      'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin',
    }
    const reply=(value:unknown,status=200)=>Response.json(value,{status,headers})

    // Scheduled run (runReminders in apps-script/Code.gs): no browser origin, authenticated by its signature.
    const url=new URL(request.url)
    if(url.searchParams.has('sig')) {
      const raw=request.method==='POST'?await request.text().catch(()=>''):''
      if(!options.relaySecret||!await signedRun(url,raw,options.relaySecret)) return reply({error:{code:'denied'}},403)
      try { return reply({ok:true,terms:await runWorker()}) }
      catch { return reply({error:{code:'unavailable'}},503) }
    }

    if(request.headers.get('origin')!==origin) return reply({error:{code:'denied'}},403)
    headers['Access-Control-Allow-Origin']=origin
    if(request.method==='OPTIONS') return new Response(null,{status:204,headers:{
      ...headers,'Access-Control-Allow-Methods':'POST','Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type',
    }})
    if(request.method!=='POST') return reply({error:{code:'invalid'}},405)
    try {
      const jwt=request.headers.get('authorization')??''
      if(!/^Bearer [^\s]+$/.test(jwt)) throw new GoogleConsentError('denied')
      let input
      try {input=JSON.parse(new TextDecoder().decode(await bounded(request.body,8192)))}
      catch {throw new GoogleConsentError('invalid')}
      if(!input||!isDriveUuid(input.term)) throw new GoogleConsentError('invalid')
      const term=input.term
      const subject=await backend.authorize(jwt,term)
      const context='calendar:'+term+':'+subject.id
      const credential=(action:CredentialAction,guard?:string,sealed?:string)=>backend.credential(term,subject.id,action,guard,sealed)
      const reauthorize=async()=>{
        const current=await backend.authorize(jwt,term)
        if(current.id!==subject.id||current.email!==subject.email) throw new GoogleConsentError('denied')
      }
      switch(input.action) {
        case 'start': {
          const attempt=await makeDriveAttempt()
          const url=consent.authorize(subject.email,attempt)
          await credential('start',await driveHash(attempt.state),await sealDriveToken(key,'verifier:'+context,attempt.verifier))
          return reply({url})
        }
        case 'finish': {
          if(typeof input.state!=='string'||!driveNonce.test(input.state)) throw new GoogleConsentError('invalid')
          const hash=await driveHash(input.state)
          if(consentErrors.includes(input.error)) {
            await credential('cancel',hash)
            throw new GoogleConsentError('denied')
          }
          if(typeof input.code!=='string'||!/^[\x21-\x7e]{1,2048}$/.test(input.code)) throw new GoogleConsentError('invalid')
          const attempt=await credential('claim',hash)
          if(!attempt.sealed||!attempt.calendarId) throw new GoogleConsentError('stale')
          try {
            const verifier=await openDriveToken(key,'verifier:'+context,attempt.sealed)
            const refresh=await consent.exchange(input.code,verifier,subject.email)
            const token=await consent.refresh(refresh)
            await provider.target(token.access,attempt.calendarId)
            await reauthorize()
            await credential('finish',hash,await sealDriveToken(key,'refresh:'+context,refresh))
          } catch(error) {
            await credential('cancel',hash).catch(()=>undefined)
            throw error
          }
          return reply({state:'connected'})
        }
        case 'disconnect': {
          const connection=await credential('disconnect')
          if(connection.state==='disconnected') return reply({state:'disconnected'})
          if(connection.state!=='revoking'||!connection.sealed||!connection.generation) throw new GoogleConsentError('unavailable')
          await consent.revoke(await openDriveToken(key,'refresh:'+context,connection.sealed))
          await credential('revoked',connection.generation)
          return reply({state:'disconnected'})
        }
        case 'repair_removal':
        case 'process': {
          const repair=input.action==='repair_removal'
          if(input.work!==undefined&&!isDriveUuid(input.work)) throw new GoogleConsentError('invalid')
          if(repair&&input.work!==undefined) throw new GoogleConsentError('invalid')
          const {calendarId,generation,sealed,state}=await credential('read')
          if(state!=='connected'||!calendarId||!generation||!sealed) throw new GoogleConsentError('reconnect')
          if(!repair) await backend.job(term,'reconcile',{generation})
          const outcome=await publishNext(term,{calendarId,generation},accessFor(context,{calendarId,sealed}),
            reauthorize,repair,input.work)
          return outcome?reply({processed:true,outcome}):reply({processed:false})
        }
        default:throw new GoogleConsentError('invalid')
      }
    } catch(error) {
      const code=error instanceof GoogleConsentError?error.code:
        error instanceof CalendarFault&&error.code==='reconnect'?'reconnect':'unavailable'
      return reply({error:{code}},codes[code])
    }
  }
}
