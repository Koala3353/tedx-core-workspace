import { telegramBot } from '../_shared/notification-adapters/telegram.ts'
import { telegramRpc } from '../_shared/notification-adapters/backend.ts'
import { telegramWebhook,type ConnectResult } from './handler.ts'

declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void}
const url=Deno.env.get('SUPABASE_URL')
const service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')
const token=Deno.env.get('TELEGRAM_BOT_TOKEN')
const secret=Deno.env.get('TELEGRAM_WEBHOOK_SECRET')
const encryptionKey=Deno.env.get('TELEGRAM_BINDING_KEY')
// Optional: used only for the "Open in the workspace" button under the bot's replies.
const origin=Deno.env.get('APP_ORIGIN')
const basePath=Deno.env.get('APP_BASE_PATH')||'/'

if(Deno.env.get('TELEGRAM_LINK_ENABLED')!=='true'||!url||!service||!token||!secret||!encryptionKey) {
  Deno.serve(async()=>Response.json({ok:false},{status:503,headers:{'Cache-Control':'no-store'}}))
} else {
  const rpc=telegramRpc(url,service)
  Deno.serve(await telegramWebhook({
    async connect(input) {
      const result=await rpc('telegram_connect',{
        p_start_hash:input.startHash,p_chat_hash:input.chatHash,p_sealed_chat:input.sealedChat,p_label:input.label,
      }) as {result?:unknown}|null
      const value=result?.result
      return value==='linked'||value==='expired'||value==='taken'?value as ConnectResult:'invalid'
    },
    async block(chatHash,providerSeconds) {
      return await rpc('telegram_stage',{p_action:'stop',p_chat_hash:chatHash,p_provider_seconds:providerSeconds})===true
    },
    async action(tokenHash,chatHash) {
      const result=await rpc('telegram_action',{p_token_hash:tokenHash,p_chat_hash:chatHash})
      return result&&typeof result==='object'&&!Array.isArray(result)?result as Record<string,unknown>:null
    },
    async command(chatHash,input) {
      const result=await rpc('telegram_command',{p_chat_hash:chatHash,p_command:input.command,p_text:input.text,p_title:input.title,p_due:input.due})
      return result&&typeof result==='object'&&!Array.isArray(result)?result as Record<string,unknown>:null
    },
  },telegramBot(token),{secret,encryptionKey,origin,basePath}))
}
