import { bounded } from '../../files/validation.ts'

export type TelegramOutcome={outcome:'sent'|'relink'|'failed'|'uncertain'}|{outcome:'retry';delay:number}
export type TelegramButton={text:string;callback_data:string}|{text:string;url:string}
export type TelegramKeyboard=TelegramButton[][]
export type TelegramEntity={type:string;offset:number;length:number}
export interface TelegramBot {
  // text is Telegram HTML (parse_mode HTML); callers escape member content with html() from telegram-items.ts.
  send(chat:string,text:string,keyboard?:TelegramKeyboard):Promise<TelegramOutcome>
  // Best effort: a failed answer or edit never changes what the button already did.
  answer(callbackId:string,text:string):Promise<boolean>
  // Plain text plus explicit entities (no parse_mode), so the original formatting survives the edit.
  edit(chat:string,messageId:number,text:string,keyboard:TelegramKeyboard,entities?:TelegramEntity[]):Promise<boolean>
  // The bot's public username from getMe, or null when Telegram does not answer or rejects the token.
  me():Promise<string|null>
  // Best effort: registers the bot's command menu (/today, /week, /links, /add, /help, /stop, /start). Idempotent.
  commands?():Promise<boolean>
}
export const telegramBotName=/^[A-Za-z][A-Za-z0-9_]{1,28}bot$/i
export const telegramChat=/^[1-9][0-9]{0,15}$/

export function validateTelegramOrigin(origin:string) {
  const url=new URL(origin)
  if(url.origin!==origin||url.protocol!=='https:'||url.port||!/^[a-z0-9-]+(?:\.[a-z0-9-]+)+$/.test(url.hostname))
    throw Error('Telegram frontend origin is invalid')
}

export function telegramBot(token:string,fetcher:typeof fetch=fetch):TelegramBot {
  if(!/^[0-9]{6,16}:[A-Za-z0-9_-]{25,75}$/.test(token)) throw Error('Telegram bot configuration is invalid')
  async function call(method:string,body:Record<string,unknown>) {
    const response=await fetcher('https://api.telegram.org/bot'+token+'/'+method,{
      method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(5000),
      body:JSON.stringify(body),
    })
    return {response,result:JSON.parse(new TextDecoder().decode(await bounded(response.body,65536)))}
  }
  return {
    async commands() {
      try {
        const {response,result}=await call('setMyCommands',{commands:[
          {command:'today',description:'What you need to do today and tomorrow'},
          {command:'week',description:'What is due in the next seven days'},
          {command:'links',description:'Your committee\'s links and folders'},
          {command:'add',description:'Add a task, for example /add Call the caterer Friday'},
          {command:'help',description:'What this bot does and how to use it'},
          {command:'stop',description:'Stop workspace alerts in this chat'},
          {command:'start',description:'Connect this chat or get help'},
        ]})
        return response.ok&&result?.ok===true
      } catch {return false}
    },
    async me() {
      try {
        const {response,result}=await call('getMe',{})
        const name=result?.result?.username
        return response.ok&&result?.ok===true&&result.result?.is_bot===true&&typeof name==='string'&&telegramBotName.test(name)?name:null
      } catch {return null}
    },
    async answer(callbackId,text) {
      if(!/^[A-Za-z0-9_-]{1,64}$/.test(callbackId)) return false
      try {
        const {response,result}=await call('answerCallbackQuery',{callback_query_id:callbackId,text:text.slice(0,200)})
        return response.ok&&result?.ok===true
      } catch {return false}
    },
    async edit(chat,messageId,text,keyboard,entities) {
      if(!telegramChat.test(chat)||!Number.isSafeInteger(messageId)||messageId<1||text.length>4096) return false
      try {
        const {response,result}=await call('editMessageText',{chat_id:chat,message_id:messageId,text,
          ...(entities&&entities.length?{entities}:{}),
          link_preview_options:{is_disabled:true},reply_markup:{inline_keyboard:keyboard}})
        return response.ok&&result?.ok===true
      } catch {return false}
    },
    async send(chat,text,keyboard) {
      if(!telegramChat.test(chat)) return {outcome:'failed'}
      try {
        const response=await fetcher('https://api.telegram.org/bot'+token+'/sendMessage',{
          method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(5000),
          body:JSON.stringify({chat_id:chat,text,parse_mode:'HTML',protect_content:true,link_preview_options:{is_disabled:true},
            ...(keyboard&&keyboard.length?{reply_markup:{inline_keyboard:keyboard}}:{})}),
        })
        // Telegram repeats the whole message back, buttons included.
        const result=JSON.parse(new TextDecoder().decode(await bounded(response.body,65536)))
        if(response.ok&&result?.ok===true&&Number.isSafeInteger(result.result?.message_id)
          &&String(result.result?.chat?.id)===chat) return {outcome:'sent'}
        if(result?.ok===false&&result.error_code===response.status) {
          if(response.status===403) return {outcome:'relink'}
          if(response.status===429) {
            const delay=result.parameters?.retry_after
            if(Number.isSafeInteger(delay)&&delay>=1&&delay<=3600) return {outcome:'retry',delay}
            return {outcome:'failed'}
          }
          if([400,401,404].includes(response.status)) return {outcome:'failed'}
        }
        return {outcome:'uncertain'}
      } catch {
        // Telegram has no send idempotency key. The same alert cannot safely be sent again.
        return {outcome:'uncertain'}
      }
    },
  }
}
