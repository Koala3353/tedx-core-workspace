import { importDriveKey,isDriveUuid,openDriveToken } from '../../google-oauth/protocol.ts'
import { matchesTelegramSecret,type TelegramRpc } from './backend.ts'
import { validateTelegramOrigin,type TelegramBot,type TelegramOutcome } from './telegram.ts'
import { parseTelegramItems,REMOVED_POST,TEST_MESSAGE,telegramAlertItemsMessage,telegramAlertMessage,telegramDayMessage,telegramGroupMessage,telegramLink,telegramPicture,
  telegramWeekMessage,workspaceButton,type TelegramLink } from './telegram-items.ts'

type Delivery={id:string;lease:string;chatHash:string;sealedChat:string;mode:'immediate'|'digest'}
type Daily={id:string;lease:string;chatHash:string;sealedChat:string;items:unknown}
type Weekly={id:string;lease:string;chatHash:string;sealedChat:string;summary:unknown}
type Lease={id:string;lease:string;chatHash:string;sealedChat:string}

const validLease=(job:Lease)=>isDriveUuid(job.id)&&isDriveUuid(job.lease)&&/^[a-f0-9]{64}$/.test(job.chatHash)
  &&typeof job.sealedChat==='string'

// One test message (public.telegram_test). Returns whether it was sent; null when there was none to send.
async function sendTest(rpc:TelegramRpc,bot:TelegramBot,key:CryptoKey,link:TelegramLink,testId?:string):Promise<boolean|null> {
  const job=await rpc('telegram_test',testId?{p_action:'prepare',p_test_id:testId}:{p_action:'prepare'}) as Lease|{skipped:true}|null
  if(job===null)return null
  if('skipped'in job)return false
  if(!validLease(job))throw Error()
  let result:TelegramOutcome
  try {
    const chat=await openDriveToken(key,'telegram-chat:'+job.chatHash,job.sealedChat)
    result=await bot.send(chat,TEST_MESSAGE,workspaceButton(link,'account','Open Settings'),telegramPicture(link,'telegram'))
  } catch {
    result={outcome:'uncertain'}
  }
  const recording=await rpc('telegram_test',{p_action:'finish',p_id:job.id,p_lease:job.lease,p_outcome:result.outcome,
    p_delay:result.outcome==='retry'?result.delay:null}) as {recorded?:boolean}|null
  if(recording?.recorded!==true)throw Error()
  return result.outcome==='sent'
}

export async function telegramDispatch(rpc:TelegramRpc,bot:TelegramBot,
  config:{origin:string;basePath?:string;secret:string;encryptionKey:string}) {
  validateTelegramOrigin(config.origin)
  const link=telegramLink(config.origin,config.basePath??'/')
  if(!/^[A-Za-z0-9_-]{32,128}$/.test(config.secret))throw Error('Telegram dispatch configuration is invalid')
  const key=await importDriveKey(config.encryptionKey)
  return async(request:Request)=>{
    const headers:Record<string,string>={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}
    const fromApp=request.headers.get('origin')===config.origin
    if(fromApp)Object.assign(headers,{'Access-Control-Allow-Origin':config.origin,'Vary':'Origin'})
    const reply=(value:unknown,status=200)=>Response.json(value,{status,headers})
    // The app's "Send a test message" asks for its own queued test right away. The test id is an
    // unguessable capability returned only to that member by telegram_send_test; it can only release
    // that member's own queued test to their own linked chat, so no other secret is needed here.
    if(request.method==='OPTIONS') {
      if(!fromApp)return new Response(null,{status:403})
      return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST',
        'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Max-Age':'600'}})
    }
    if(request.method!=='POST')return reply({error:'method_not_allowed'},405)
    if(!request.headers.has('x-telegram-dispatch-secret')) {
      let testId:unknown
      try {
        const raw=await request.text()
        if(raw.length>200)return reply({error:'invalid_request'},400)
        testId=(JSON.parse(raw) as {testId?:unknown}|null)?.testId
      } catch {return reply({error:'invalid_request'},400)}
      if(!isDriveUuid(testId))return reply({error:'invalid_request'},400)
      try {
        const sent=await sendTest(rpc,bot,key,link,testId)
        return reply({sent:sent===true})
      } catch {return reply({error:'dispatch_unavailable'},503)}
    }
    if(!matchesTelegramSecret(request.headers.get('x-telegram-dispatch-secret'),config.secret))
      return reply({error:'dispatch_denied'},403)
    if(request.body&&(await request.text()).length)return reply({error:'empty_body_required'},400)
    try {
      // Record the bot's username (the app builds its t.me link from it) and that this sender ran.
      // It runs beside the queue, which does not depend on it.
      const botCheck=(async()=>{
        try {
          const name=await bot.me()
          if(!name)return 'token_rejected_or_unreachable'
          return await rpc('telegram_bot_seen',{p_username:name})===true?'ok':'unavailable'
        } catch {return 'unavailable'}
      })()
      // Drain the queue within a time budget (the scheduler calls every 15 minutes; a fixed 6 per run
      // fell hours behind once 60 people had alerts). Sends are sequential, far under Telegram's limits.
      const started=Date.now(),alertBudget=45_000,dailyBudget=75_000
      let checked=0,sent=0,deferred=0,tests=0
      while(checked<300&&Date.now()-started<alertBudget) {
        const job=await rpc('telegram_delivery',{p_action:'prepare'}) as Delivery|{skipped:true}|null
        if(job===null)break
        checked++
        if('skipped'in job){deferred++;continue}
        if(!validLease(job)||!['immediate','digest'].includes(job.mode))throw Error()
        let result:TelegramOutcome
        try {
          const chat=await openDriveToken(key,'telegram-chat:'+job.chatHash,job.sealedChat)
          // Items carry fresh action tokens; with none (or an unreadable reply) the plain alert still goes out.
          let items:ReturnType<typeof parseTelegramItems>=[]
          try {items=parseTelegramItems(await rpc('telegram_job_items',{p_id:job.id,p_lease:job.lease}))} catch {items=[]}
          const message=items.length
            ?telegramAlertItemsMessage(link,job.mode,items)
            :telegramAlertMessage(link,job.mode)
          result=await bot.send(chat,message.text,message.keyboard,message.picture)
        } catch {
          result={outcome:'uncertain'}
        }
        const recording=await rpc('telegram_delivery',{
          p_action:'finish',p_id:job.id,p_lease:job.lease,p_outcome:result.outcome,
          p_delay:result.outcome==='retry'?result.delay:null,
        }) as {recorded?:boolean}|null
        if(recording?.recorded!==true)throw Error()
        if(result.outcome==='sent')sent++
        else deferred++
      }
      // Daily "Your day" message (08:00-12:00 Manila; the database decides who is due).
      let daily=0
      for(let attempt=0;attempt<120&&Date.now()-started<dailyBudget;attempt++) {
        const job=await rpc('telegram_daily',{p_action:'prepare'}) as Daily|{skipped:true}|null
        if(job===null)break
        if('skipped'in job)continue
        if(!validLease(job))throw Error()
        let result:TelegramOutcome
        let items:ReturnType<typeof parseTelegramItems>=[]
        try {items=parseTelegramItems(job.items)} catch {items=[]}
        if(!items.length) {
          result={outcome:'failed'}
        } else {
          try {
            const chat=await openDriveToken(key,'telegram-chat:'+job.chatHash,job.sealedChat)
            const message=telegramDayMessage(link,items)
            result=await bot.send(chat,message.text,message.keyboard,message.picture)
          } catch {
            result={outcome:'uncertain'}
          }
        }
        const recording=await rpc('telegram_daily',{
          p_action:'finish',p_id:job.id,p_lease:job.lease,p_outcome:result.outcome,
          p_delay:result.outcome==='retry'?result.delay:null,
        }) as {recorded?:boolean}|null
        if(recording?.recorded!==true)throw Error()
        if(result.outcome==='sent')daily++
        else deferred++
      }
      // Monday summary for heads and PMs (Mondays 08:00-12:00 Manila; the database decides who is due).
      let weekly=0
      for(let attempt=0;attempt<60&&Date.now()-started<dailyBudget;attempt++) {
        const job=await rpc('telegram_weekly',{p_action:'prepare'}) as Weekly|{skipped:true}|null
        if(job===null)break
        if('skipped'in job)continue
        if(!validLease(job))throw Error()
        let result:TelegramOutcome
        const message=telegramWeekMessage(link,job.summary)
        if(!message) {
          result={outcome:'failed'}
        } else {
          try {
            const chat=await openDriveToken(key,'telegram-chat:'+job.chatHash,job.sealedChat)
            result=await bot.send(chat,message.text,message.keyboard,message.picture)
          } catch {
            result={outcome:'uncertain'}
          }
        }
        const recording=await rpc('telegram_weekly',{
          p_action:'finish',p_id:job.id,p_lease:job.lease,p_outcome:result.outcome,
          p_delay:result.outcome==='retry'?result.delay:null,
        }) as {recorded?:boolean}|null
        if(recording?.recorded!==true)throw Error()
        if(result.outcome==='sent')weekly++
        else deferred++
      }
      // Core team announcements, posted once each in the team's group. Best effort: personal alerts never wait on it.
      let group=0
      try {
        for(let attempt=0;attempt<5&&bot.post&&bot.repost&&bot.unpost&&Date.now()-started<dailyBudget;attempt++) {
          const job=await rpc('telegram_group',{p_action:'prepare'}) as {id:string;lease:string;chat:string;thread:number|null;message:number|null;removed:boolean}|null
          if(job===null)break
          if(!isDriveUuid(job.id)||!isDriveUuid(job.lease)||typeof job.chat!=='string')break
          let result:TelegramOutcome={outcome:'failed'}
          if(job.removed&&job.message) {
            result=await bot.unpost(job.chat,job.message)
            if(result.outcome==='failed')result=await bot.repost(job.chat,job.message,REMOVED_POST,[])
          } else {
            const message=telegramGroupMessage(link,job)
            if(message)result=job.message?await bot.repost(job.chat,job.message,message.text,message.keyboard,message.picture)
              :await bot.post({chat:job.chat,thread:job.thread??null},message.text,message.keyboard,message.picture)
          }
          const recording=await rpc('telegram_group',{p_action:'finish',p_id:job.id,p_lease:job.lease,p_outcome:result.outcome,
            p_delay:result.outcome==='retry'?result.delay:null,p_message:result.outcome==='sent'?result.message??null:null}) as {recorded?:boolean}|null
          if(recording?.recorded!==true)break
          if(result.outcome==='sent')group++
          else deferred++
        }
      } catch {deferred++}
      // Test messages the app could not release right away (or that are waiting to retry).
      for(let attempt=0;attempt<3;attempt++) {
        const result=await sendTest(rpc,bot,key,link)
        if(result===null)break
        if(result)tests++
        else deferred++
      }
      return reply({bot:await botCheck,checked,sent,deferred,daily,weekly,group,tests})
    } catch {
      return reply({error:'dispatch_unavailable'},503)
    }
  }
}
