import { bounded } from '../files/validation.ts'
import { driveHash,importDriveKey,sealDriveToken } from '../google-oauth/protocol.ts'
import { matchesTelegramSecret } from '../_shared/notification-adapters/backend.ts'
import { telegramChat,type TelegramBot,type TelegramKeyboard } from '../_shared/notification-adapters/telegram.ts'
import { ASK_ROWS,callbackData,commandData,confirmedMessage,keptEntities,keptPicture,keyboardWithout,manilaToday,pressScope,REPLY,telegramActionReply,telegramCommandMessage,telegramFollowUp,
  telegramLink,telegramPicture,workspaceButton,type TelegramLink } from '../_shared/notification-adapters/telegram-items.ts'
import { parseTask } from '../_shared/notification-adapters/telegram-add.ts'

export { REPLY }

export type Connection={startHash:string;chatHash:string;sealedChat:string;label:string|null}
export type ConnectResult='linked'|'expired'|'taken'|'invalid'
export type ActionOutcome=Record<string,unknown>
export type TypedCommand={command:'today'|'week'|'links'|'add'|'cancel'|'text';text:string|null;title:string|null;due:string|null}
interface WebhookBackend {
  connect(connection:Connection):Promise<ConnectResult>
  // Marks the chat's link as needing a reconnect when the member sent /stop or blocked the bot.
  block(chatHash:string,providerSeconds:number):Promise<boolean>
  action(tokenHash:string,chatHash:string):Promise<ActionOutcome|null>
  // A typed command or plain text, answered as the member this chat belongs to.
  command(chatHash:string,input:TypedCommand):Promise<ActionOutcome|null>
}

const formatSecret=/^[A-Za-z0-9_-]{32,128}$/
const startCommand=/^\/start(?:@[A-Za-z0-9_]{1,64})?(?: +(\S{1,64}))?$/
const linkCode=/^[A-Za-z0-9_-]{43}$/
const CONTROL=new RegExp('[\\x00-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']+','g')

// Reply copy lives in telegram-items.ts with every other bot message (parse_mode HTML).
const helpCommand=/^\/help(?:@[A-Za-z0-9_]{1,64})?$/
const askCommand=/^\/(today|week|links|cancel)(?:@[A-Za-z0-9_]{1,64})?$/i
const addCommand=/^\/add(?:@[A-Za-z0-9_]{1,64})?(?:\s+([\s\S]+))?$/i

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
  config:{secret:string;encryptionKey:string;origin?:string;basePath?:string;now?:()=>Date}) {
  if(!formatSecret.test(config.secret)) throw Error('Telegram webhook configuration is invalid')
  const key=await importDriveKey(config.encryptionKey)
  // The "Open Settings" button is optional: without a valid APP_ORIGIN the replies are text only.
  let link:TelegramLink|null=null
  try {link=config.origin?telegramLink(config.origin,config.basePath??'/'):null} catch {link=null}
  const open:TelegramKeyboard|undefined=link?workspaceButton(link,'account','Open Settings'):undefined
  const home:TelegramKeyboard=link?workspaceButton(link):[]
  const picture=link?telegramPicture(link,'telegram'):undefined
  const bytes=new TextEncoder()
  const hashKey=await crypto.subtle.importKey('raw',bytes.encode(config.encryptionKey),{name:'HMAC',hash:'SHA-256'},false,['sign'])
  async function chatHash(chat:string) {
    const hash=await crypto.subtle.sign('HMAC',hashKey,bytes.encode('TEDx.telegram.chat:'+chat))
    return Array.from(new Uint8Array(hash),byte=>byte.toString(16).padStart(2,'0')).join('')
  }
  // A typed command, plain text, or one of the "Today / This week / Committee links" buttons.
  async function answerCommand(chat:string,input:TypedCommand) {
    const result=await backend.command(await chatHash(chat),input)
    const answer=telegramCommandMessage(link,result,config.now?.())
    if(answer) {
      const connect=result?.result==='not_connected'
      await bot.send(chat,answer.text,connect?open:answer.keyboard,connect?picture:answer.picture)
    } else if(input.command==='cancel')await bot.send(chat,REPLY.nothingToCancel,ASK_ROWS)
    else if(result?.result==='none')await bot.send(chat,REPLY.helpConnected,[...ASK_ROWS,...home],picture)
    else await bot.send(chat,REPLY.help,open,picture)
  }
  // Someone who is connected gets what the bot can do, and everyone else gets how to connect. Reading the
  // committee links changes nothing, so it is a safe way to ask; if it fails, the general help still goes out.
  async function sendHelp(chat:string) {
    const known=await backend.command(await chatHash(chat),{command:'links',text:null,title:null,due:null}).catch(()=>null)
    const connected=known?.result==='links'
    await bot.send(chat,connected?REPLY.helpConnected:REPLY.help,connected?[...ASK_ROWS,...home]:open,picture)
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
      const asks=typeof query.data==='string'?query.data.match(commandData)?.[1] as TypedCommand['command']|undefined:undefined
      if(typeof query.id!=='string'||query.from?.is_bot!==false||source?.chat?.type!=='private'
        ||!Number.isSafeInteger(source.chat.id)||query.from.id!==source.chat.id||!Number.isSafeInteger(source.message_id)
        ||!match&&!asks)return reply(true)
      const chat=String(source.chat.id)
      if(!telegramChat.test(chat))return reply(true)
      try {
        if(asks) {
          await bot.answer(query.id,'')
          await answerCommand(chat,{command:asks,text:null,title:null,due:null})
          return reply(true)
        }
        if(!match)return reply(true)
        const outcome=await backend.action(await driveHash(match[1]),await chatHash(chat))
        const answer=telegramActionReply(outcome?.result,outcome?.repeat===true,outcome?.title,outcome?.due)
        await bot.answer(query.id,answer.toast)
        const followUp=outcome&&outcome.repeat!==true?telegramFollowUp(link,outcome):null
        if((answer.line||followUp||outcome?.result==='gone')&&typeof source.text==='string'&&source.text.length<=3800) {
          const edited=answer.line?confirmedMessage({text:source.text,entities:source.entities},answer.line)
            :{text:source.text,entities:keptEntities(source.entities,source.text.length)}
          await bot.edit(chat,source.message_id,edited.text,
            keyboardWithout(source.reply_markup,query.data,pressScope(outcome?.result)),edited.entities,keptPicture(link,source.link_preview_options))
        }
        if(followUp)await bot.send(chat,followUp.text,followUp.keyboard,followUp.picture)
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
        await bot.send(chat,stopped?REPLY.stopped:REPLY.notConnected,open,picture)
        return reply(true)
      }
      const start=text.match(startCommand)
      const code=start?.[1]
      if(!start&&!helpCommand.test(text)) {
        const asked=text.match(askCommand)?.[1].toLowerCase() as TypedCommand['command']|undefined,add=text.match(addCommand)
        if(asked||add||!text.startsWith('/')) {
          const typed=(add?add[1]??'':asked?'':text).trim().slice(0,1000)
          const task=typed?parseTask(typed,manilaToday(config.now?.())):{title:null,due:null}
          await answerCommand(chat,{command:asked??(add?'add':'text'),text:typed.slice(0,500)||null,...task})
          return reply(true)
        }
      }
      if(!code||!linkCode.test(code)) {
        // /start with a bad code: expired. /start or /help: what the bot is and how to connect.
        // An unknown command: a short "I don't know that one" that points to /help.
        if(!(start&&code)&&(start||helpCommand.test(text)))await bot.commands?.()
        if(start&&code)await bot.send(chat,REPLY.expired,open,picture)
        else if(!start&&!helpCommand.test(text))await bot.send(chat,REPLY.unknown,ASK_ROWS)
        else {
          await sendHelp(chat)
          if(link)await bot.profile?.(link.origin+link.basePath+'brand/telegram-bot.jpg')
        }
        return reply(true)
      }
      const hash=await chatHash(chat)
      const result=await backend.connect({
        startHash:await driveHash(code),chatHash:hash,
        sealedChat:await sealDriveToken(key,'telegram-chat:'+hash,chat),label:accountLabel(message.from),
      })
      await bot.send(chat,result==='linked'?REPLY.linked:result==='taken'?REPLY.taken:REPLY.expired,
        result==='linked'?[...ASK_ROWS,...(open??[])]:open,picture)
      return reply(true)
    } catch {
      return reply(false,503)
    }
  }
}
