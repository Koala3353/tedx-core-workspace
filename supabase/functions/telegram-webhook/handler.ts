import { bounded } from '../files/validation.ts'
import { driveHash,importDriveKey,sealDriveToken } from '../google-oauth/protocol.ts'
import { matchesTelegramSecret } from '../_shared/notification-adapters/backend.ts'
import { telegramChat,type TelegramBot,type TelegramKeyboard } from '../_shared/notification-adapters/telegram.ts'
import { callbackData,keyboardWithout,telegramActionReply,telegramLink,workspaceButton } from '../_shared/notification-adapters/telegram-items.ts'

export type Connection={startHash:string;chatHash:string;sealedChat:string;label:string|null}
export type ConnectResult='linked'|'expired'|'taken'|'invalid'
export type ActionOutcome={result?:unknown;repeat?:unknown;title?:unknown}
interface WebhookBackend {
  connect(connection:Connection):Promise<ConnectResult>
  // Marks the chat's link as needing a reconnect when the member sent /stop or blocked the bot.
  block(chatHash:string,providerSeconds:number):Promise<boolean>
  action(tokenHash:string,chatHash:string):Promise<ActionOutcome|null>
}

const formatSecret=/^[A-Za-z0-9_-]{32,128}$/
const startCommand=/^\/start(?:@[A-Za-z0-9_]{1,64})?(?: +(\S{1,64}))?$/
const linkCode=/^[A-Za-z0-9_-]{43}$/
const CONTROL=new RegExp('[\\x00-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']+','g')

// Replies. Plain, short, no emoji.
export const REPLY={
  linked:'Connected. Alerts about your tasks, reviews and announcements will arrive in this chat.\n\n'+
    'To stop them, send /stop or open the workspace and go to Settings, Alerts and reminders.',
  expired:'This link has expired or was already used. In the workspace, go to Settings, Alerts and reminders, '+
    'and choose Connect Telegram to get a new one.',
  taken:'This Telegram account is already connected to another workspace member. Disconnect it there first, then try again.',
  help:'This bot sends alerts from the TEDx Core Workspace.\n\nTo connect, open the workspace, go to Settings, '+
    'Alerts and reminders, and choose Connect Telegram.',
  stopped:'Telegram alerts are off for this chat. To turn them back on, connect again from the workspace.',
  notConnected:'This chat is not connected to the workspace, so there is nothing to stop.',
}

// "@username" when the account has one, otherwise the first name. Shown back to the member in Settings.
export function accountLabel(from:unknown):string|null {
  const user=from as {username?:unknown;first_name?:unknown}|null
  if(typeof user?.username==='string'&&/^[A-Za-z0-9_]{4,32}$/.test(user.username))return '@'+user.username
  if(typeof user?.first_name==='string') {
    const name=user.first_name.replace(CONTROL,' ').replace(/\s+/g,' ').trim().slice(0,64)
    if(name)return name
  }
  return null
}

export async function telegramWebhook(backend:WebhookBackend,bot:TelegramBot,
  config:{secret:string;encryptionKey:string;origin?:string;basePath?:string}) {
  if(!formatSecret.test(config.secret)) throw Error('Telegram webhook configuration is invalid')
  const key=await importDriveKey(config.encryptionKey)
  // The "Open in the workspace" button is optional: without a valid APP_ORIGIN the replies are text only.
  let open:TelegramKeyboard|undefined
  try {open=config.origin?workspaceButton(telegramLink(config.origin,config.basePath??'/'),'account'):undefined}
  catch {open=undefined}
  const bytes=new TextEncoder()
  const hashKey=await crypto.subtle.importKey('raw',bytes.encode(config.encryptionKey),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  async function chatHash(chat:string) {
    const hash=await crypto.subtle.sign('HMAC',hashKey,bytes.encode('TEDx.telegram.chat:'+chat))
    return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')
  }
  return async(request:Request)=>{
    const reply=(ok:boolean,status=200)=>Response.json({ok},{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
    if(request.method!=='POST')return reply(false,405)
    if(!matchesTelegramSecret(request.headers.get('x-telegram-bot-api-secret-token'),config.secret))return reply(false,403)
    let input
    try{input=JSON.parse(new TextDecoder().decode(await bounded(request.body,16384)))}
    catch{return reply(false,400)}
    if(!Number.isSafeInteger(input?.update_id))return reply(true)

    // The member blocked the bot (or deleted the chat): stop sending and show "connect again" in the app.
    const member=input.my_chat_member
    if(member&&typeof member==='object') {
      const chatId=member.chat?.id
      if(member.chat?.type==='private'&&Number.isSafeInteger(chatId)&&member.from?.id===chatId
        &&member.new_chat_member?.status==='kicked'&&Number.isSafeInteger(member.date)&&member.date>0) {
        const chat=String(chatId)
        if(telegramChat.test(chat)) {
          try {await backend.block(await chatHash(chat),member.date)} catch {return reply(false,503)}
        }
      }
      return reply(true)
    }

    const query=input.callback_query
    if(query&&typeof query==='object') {
      // Inline button press. Only a private chat with its own human user, and only our token shape.
      const source=query.message
      const match=typeof query.data==='string'?query.data.match(callbackData):null
      if(typeof query.id!=='string'||query.from?.is_bot!==false||source?.chat?.type!=='private'
        ||!Number.isSafeInteger(source.chat.id)||query.from.id!==source.chat.id||!Number.isSafeInteger(source.message_id)
        ||!match)return reply(true)
      const chat=String(source.chat.id)
      if(!telegramChat.test(chat))return reply(true)
      try {
        const outcome=await backend.action(await driveHash(match[1]),await chatHash(chat))
        const answer=telegramActionReply(outcome?.result,outcome?.repeat===true,outcome?.title)
        await bot.answer(query.id,answer.toast)
        if(answer.line&&typeof source.text==='string'&&source.text.length<=3800)
          await bot.edit(chat,source.message_id,source.text+'\n\n'+answer.line,keyboardWithout(source.reply_markup,query.data))
        return reply(true)
      } catch {
        return reply(false,503)
      }
    }

    const message=input.message
    if(message?.chat?.type!=='private'
      ||message?.from?.is_bot!==false||!Number.isSafeInteger(message.chat.id)||message.from.id!==message.chat.id
      ||message.forward_origin||message.sender_chat||message.via_bot||message.is_automatic_forward
      ||typeof message.text!=='string')return reply(true)
    const chat=String(message.chat.id)
    if(!telegramChat.test(chat))return reply(true)
    const text=message.text.trim()
    try {
      if(/^\/stop(?:@[A-Za-z0-9_]{1,64})?$/.test(text)&&Number.isSafeInteger(message.date)&&message.date>0) {
        const stopped=await backend.block(await chatHash(chat),message.date)
        await bot.send(chat,stopped?REPLY.stopped:REPLY.notConnected)
        return reply(true)
      }
      const start=text.match(startCommand)
      const code=start?.[1]
      if(!code||!linkCode.test(code)) {
        // /start without a code, /help, or anything else: say what the bot is and how to connect.
        await bot.send(chat,start&&code?REPLY.expired:REPLY.help,open)
        return reply(true)
      }
      const hash=await chatHash(chat)
      const result=await backend.connect({
        startHash:await driveHash(code),chatHash:hash,
        sealedChat:await sealDriveToken(key,'telegram-chat:'+hash,chat),label:accountLabel(message.from),
      })
      await bot.send(chat,result==='linked'?REPLY.linked:result==='taken'?REPLY.taken:REPLY.expired,
        result==='linked'?open:undefined)
      return reply(true)
    } catch {
      return reply(false,503)
    }
  }
}
