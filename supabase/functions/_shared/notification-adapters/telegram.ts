import { bounded } from '../../files/validation.ts'

export type TelegramOutcome={outcome:'sent';message?:number}|{outcome:'relink'|'failed'|'uncertain'}|{outcome:'retry';delay:number}
// style colours the button in Telegram apps that support it (Bot API 9.4): success is green, danger is red. Others ignore it.
export type TelegramButtonStyle='success'|'danger'
export type TelegramButton=({text:string;callback_data:string}|{text:string;url:string})&{style?:TelegramButtonStyle}
export type TelegramKeyboard=TelegramButton[][]
export type TelegramEntity={type:string;offset:number;length:number}
export interface TelegramBot {
  // text is Telegram HTML (parse_mode HTML); callers escape member content with html() from telegram-items.ts.
  // picture is the address of a header picture, shown above the text. Without it, or if it cannot load, only the text shows.
  send(chat:string,text:string,keyboard?:TelegramKeyboard,picture?:string):Promise<TelegramOutcome>
  // Posts in one topic of a group. Kept apart from send, so a personal message can never reach a group.
  post?(group:{chat:string;thread:number|null},text:string,keyboard:TelegramKeyboard,picture?:string):Promise<TelegramOutcome>
  // Rewrites one of the bot's own posts in a group, or takes it down. Safe to repeat.
  repost?(chat:string,message:number,text:string,keyboard:TelegramKeyboard,picture?:string):Promise<TelegramOutcome>
  unpost?(chat:string,message:number):Promise<TelegramOutcome>
  // Best effort: a failed answer or edit never changes what the button already did.
  answer(callbackId:string,text:string):Promise<boolean>
  // Plain text plus explicit entities (no parse_mode), so the original formatting survives the edit.
  edit(chat:string,messageId:number,text:string,keyboard:TelegramKeyboard,entities?:TelegramEntity[],picture?:string):Promise<boolean>
  // The bot's public username from getMe, or null when Telegram does not answer or rejects the token.
  me():Promise<string|null>
  // Best effort: registers the bot's command menu (/today, /week, /links, /add, /help, /stop, /start). Idempotent.
  commands?():Promise<boolean>
  // Best effort: gives the bot its profile picture when it has none. One set by hand in BotFather is kept.
  profile?(picture:string):Promise<boolean>
}
export const telegramBotName=/^[A-Za-z][A-Za-z0-9_]{1,28}bot$/i
export const telegramChat=/^[1-9][0-9]{0,15}$/
export const telegramGroup=/^-100[0-9]{5,15}$/

// A header picture is drawn as a large link preview above the text, so the message itself stays plain, editable text.
const preview=(picture?:string)=>picture&&/^https:\/\/[^\s]{1,400}$/.test(picture)
  ?{url:picture,prefer_large_media:true,show_above_text:true}:{is_disabled:true}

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
  function refusal(status:number,result:{ok?:unknown;error_code?:unknown;parameters?:{retry_after?:unknown}}|null):TelegramOutcome {
    if(result?.ok!==false||result.error_code!==status)return {outcome:'uncertain'}
    if(status===403)return {outcome:'relink'}
    if(status===429) {
      const delay=result.parameters?.retry_after as number
      return Number.isSafeInteger(delay)&&delay>=1&&delay<=3600?{outcome:'retry',delay}:{outcome:'failed'}
    }
    return [400,401,404].includes(status)?{outcome:'failed'}:{outcome:'uncertain'}
  }
  // A change to a post that is already there. Telegram answers 400 when there is nothing left to do.
  async function change(method:string,chat:string,message:number,body:Record<string,unknown>,settled:RegExp):Promise<TelegramOutcome> {
    if(!telegramGroup.test(chat)||!Number.isSafeInteger(message)||message<1)return {outcome:'failed'}
    try {
      const {response,result}=await call(method,{chat_id:chat,message_id:message,...body})
      if(response.ok&&result?.ok===true||response.status===400&&settled.test(String(result?.description)))return {outcome:'sent'}
      return refusal(response.status,result)
    } catch {return {outcome:'uncertain'}}
  }
  async function deliver(chat:string,text:string,keyboard:TelegramKeyboard|undefined,picture:string|undefined,extra:Record<string,unknown>):Promise<TelegramOutcome> {
    try {
      const response=await fetcher('https://api.telegram.org/bot'+token+'/sendMessage',{
        method:'POST',headers:{'content-type':'application/json'},redirect:'error',signal:AbortSignal.timeout(5000),
        body:JSON.stringify({chat_id:chat,text,parse_mode:'HTML',...extra,link_preview_options:preview(picture),
          ...(keyboard&&keyboard.length?{reply_markup:{inline_keyboard:keyboard}}:{})}),
      })
      // Telegram repeats the whole message back, buttons included.
      const result=JSON.parse(new TextDecoder().decode(await bounded(response.body,65536)))
      if(response.ok&&result?.ok===true&&Number.isSafeInteger(result.result?.message_id)
        &&String(result.result?.chat?.id)===chat) return {outcome:'sent',...(telegramGroup.test(chat)?{message:result.result.message_id}:{})}
      return refusal(response.status,result)
    } catch {
      // Telegram has no send idempotency key. The same alert cannot safely be sent again.
      return {outcome:'uncertain'}
    }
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
        // What people read before they press Start, and on the bot's profile. Best effort, like the menu.
        await call('setMyDescription',{description:'This is the TEDxAteneodeManilaU core team bot. It tells you when work is assigned to you, when something is due, and when a review or an announcement needs you. To connect it, open the workspace, go to Settings, and choose Connect Telegram.'}).catch(()=>null)
        await call('setMyShortDescription',{short_description:'Task reminders and updates for the TEDxAteneodeManilaU core team.'}).catch(()=>null)
        return response.ok&&result?.ok===true
      } catch {return false}
    },
    async profile(picture) {
      try {
        if(!/^https:\/\/[^\s]{1,400}\.jpg$/.test(picture))return false
        const {response,result}=await call('getUserProfilePhotos',{user_id:Number(token.split(':')[0]),limit:1})
        if(!response.ok||result?.ok!==true||result.result?.total_count!==0)return false
        const file=await fetcher(picture,{redirect:'error',signal:AbortSignal.timeout(5000)})
        if(!file.ok)return false
        const form=new FormData()
        form.set('photo',JSON.stringify({type:'static',photo:'attach://picture'}))
        form.set('picture',new Blob([await bounded(file.body,2097152) as Uint8Array<ArrayBuffer>],{type:'image/jpeg'}),'bot.jpg')
        const sent=await fetcher('https://api.telegram.org/bot'+token+'/setMyProfilePhoto',{method:'POST',body:form,redirect:'error',signal:AbortSignal.timeout(8000)})
        return sent.ok&&(await sent.json())?.ok===true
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
    async edit(chat,messageId,text,keyboard,entities,picture) {
      if(!telegramChat.test(chat)||!Number.isSafeInteger(messageId)||messageId<1||text.length>4096) return false
      try {
        const {response,result}=await call('editMessageText',{chat_id:chat,message_id:messageId,text,
          ...(entities&&entities.length?{entities}:{}),
          link_preview_options:preview(picture),reply_markup:{inline_keyboard:keyboard}})
        return response.ok&&result?.ok===true
      } catch {return false}
    },
    async send(chat,text,keyboard,picture) {
      if(!telegramChat.test(chat)) return {outcome:'failed'}
      return deliver(chat,text,keyboard,picture,{protect_content:true})
    },
    async post(group,text,keyboard,picture) {
      if(!telegramGroup.test(group.chat)||group.thread!==null&&(!Number.isSafeInteger(group.thread)||group.thread<1))return {outcome:'failed'}
      return deliver(group.chat,text,keyboard,picture,group.thread===null?{}:{message_thread_id:group.thread})
    },
    async repost(chat,message,text,keyboard,picture) {
      return change('editMessageText',chat,message,{text,parse_mode:'HTML',link_preview_options:preview(picture),reply_markup:{inline_keyboard:keyboard}},/message is not modified/i)
    },
    async unpost(chat,message) {
      return change('deleteMessage',chat,message,{},/message to delete not found/i)
    },
  }
}
