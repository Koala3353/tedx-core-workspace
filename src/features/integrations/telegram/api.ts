import type { createSupabaseClient } from '../../../lib/supabase'

export type TelegramTestState='waiting'|'sending'|'sent'|'skipped'|'relink'|'failed'|'uncertain'
export type TelegramStatus={
  state:'linked'|'relink'|'unlinked'
  attempt:'start'|'confirm'|'expired'|null
  issue:'failed'|'uncertain'|'retry'|null
  /** The workspace bot's username, or null when no Telegram bot is set up yet. */
  bot:string|null
  /** "@username" or first name of the connected Telegram account, when connected. */
  name:string|null
  /** The caller's latest test message in the last 10 minutes. */
  test:TelegramTestState|null
}
export type TelegramCommand={action:'start'|'confirm'|'cancel'|'unlink';hash:string|null;key:string}
export interface TelegramApi {
  status(term:string):Promise<TelegramStatus>
  run(term:string,command:TelegramCommand):Promise<'start'|'linked'|'cancelled'|'unlinked'>
  /** t.me deep link for a start code. Uses the build setting or the bot name from the last status. */
  startUrl(code:string):string
  /** Queues a test message to the caller's own chat and asks for it to go out now. */
  sendTest(term:string):Promise<{sentNow:boolean}>
}
export class TelegramUiError extends Error {
  constructor(readonly code:'permission'|'restart'|'retry'|'rate_limited'|'not_linked'|'no_bot'){super(code)}
}
/** Kept for the older two-step link (code typed back into the workspace). */
export const telegramConfirmCode=/^[A-Za-z0-9_-]{24}$/
export const telegramBotName=/^[A-Za-z][A-Za-z0-9_]{1,28}bot$/i

export const telegramStartCode=()=>btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
  .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'')

export async function telegramProofHash(proof:string){
  const digest=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(proof))
  return Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('')
}

const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const tests=['waiting','sending','sent','skipped','relink','failed','uncertain']

/**
 * bot: the build-time username (VITE_TELEGRAM_BOT_USERNAME), if any. Without it the bot name comes from
 * the server (dispatch-telegram records it from Telegram on each run), so no rebuild is needed.
 */
export function createTelegramApi(ready:ReturnType<typeof createSupabaseClient>,origin:string,bot?:string|null):TelegramApi {
  let serverBot:string|null=null
  async function client(){
    const supabase=await ready
    if(!supabase||location.origin!==origin)throw new TelegramUiError('retry')
    return supabase
  }
  return {
    async status(term){
      const {data,error}=await (await client()).rpc('telegram_status',{p_term_id:term})
      if(error)throw new TelegramUiError(error.code==='42501'?'permission':'retry')
      const value=data as Partial<TelegramStatus>|null
      if(!value||!value.state||!['linked','relink','unlinked'].includes(value.state)
        ||(value.attempt!=null&&!['start','confirm','expired'].includes(value.attempt))
        ||(value.issue!=null&&!['failed','uncertain','retry'].includes(value.issue)))throw new TelegramUiError('retry')
      const name=typeof value.name==='string'&&value.name.length<=64?value.name:null
      const server=typeof value.bot==='string'&&telegramBotName.test(value.bot)?value.bot:null
      if(server)serverBot=server
      return {state:value.state,attempt:value.attempt??null,issue:value.issue??null,
        bot:bot&&telegramBotName.test(bot)?bot:server,name:value.state==='linked'?name:null,
        test:typeof value.test==='string'&&tests.includes(value.test)?value.test as TelegramTestState:null}
    },
    async run(term,command){
      const {data,error}=await (await client()).rpc('telegram_link',{
        p_term_id:term,p_action:command.action,p_hash:command.hash,p_request_id:command.key,
      })
      if(error)throw new TelegramUiError(error.code==='42501'?'permission':
        ['40001','22023','23505'].includes(error.code)?'restart':'retry')
      const state={confirm:'linked',unlink:'unlinked',cancel:'cancelled',start:'start'} as const
      if((data as {state?:string}|null)?.state!==state[command.action])throw new TelegramUiError('retry')
      return state[command.action]
    },
    startUrl(code){
      const name=bot&&telegramBotName.test(bot)?bot:serverBot
      if(!name)throw new TelegramUiError('no_bot')
      if(!/^[A-Za-z0-9_-]{43}$/.test(code))throw new TelegramUiError('restart')
      const url=new URL('https://t.me/'+name)
      url.searchParams.set('start',code)
      return url.href
    },
    async sendTest(term){
      const c=await client()
      const {data,error}=await c.rpc('telegram_send_test' as never,{p_term_id:term} as never)
      if(error)throw new TelegramUiError(error.message==='command_quota_limit'?'rate_limited'
        :error.message==='command_telegram_not_linked'?'not_linked':error.code==='42501'?'permission':'retry')
      const testId=(data as unknown as {testId?:unknown}|null)?.testId
      if(!uuid(testId))throw new TelegramUiError('retry')
      // Ask the sender for this test now. If that fails, the next 15-minute run sends it.
      const sentNow=await c.functions.invoke('dispatch-telegram',{body:{testId}})
        .then(({data:sent,error:sendError})=>!sendError&&(sent as {sent?:unknown}|null)?.sent===true)
        .catch(()=>false)
      return {sentNow}
    },
  }
}
