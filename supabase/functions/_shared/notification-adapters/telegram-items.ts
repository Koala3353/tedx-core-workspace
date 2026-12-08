import { validateTelegramOrigin,type TelegramButton,type TelegramEntity,type TelegramKeyboard } from './telegram.ts'

// Every message the bot sends is built here, so the whole bot reads as one system:
//   line 1  one leading symbol + a bold headline that says what happened
//   line 2  the item's name (member content, always HTML-escaped)
//   line 3  a short italic context line: who, committee, request code, status, due date (Manila)
//   line 4  for replies, comments, mentions, reports and announcements: a short excerpt (quote)
// Several items go into one numbered message, never one message each. Messages use parse_mode HTML.

// Reminder items returned by telegram_job_items / telegram_daily. Each callback button carries one
// single-use token ('a:' + 32 hex); the database stores only its SHA-256. Approve and return stay in
// the app, so approvals only get an Open link. reason, committee and due are optional context added by
// migration 20261207100000; without them the message falls back to the "when" label.
export type TelegramReason='assigned'|'due'|'overdue'|'review'|'sent_back'|'accepted'|'updated'|'comment'|'mention'
// 'update' items (migrations 20261208120000, 20261208180000) are every other workspace update: a request, a
// reply from the developer, a review waiting for your OK, a handover, an announcement, a mention, a task that
// was marked done. They carry their own headline and an 'event' key (app_private.notification_detail) that
// picks the symbol and the button. Every kind of notification renders as one of these, so an alert is never
// contentless; the generic text below is only for jobs whose items are no longer visible to the member.
export type TelegramItem={
  kind:'task'|'deliverable'|'approval'|'announcement'|'update'
  title:string|null
  headline?:string
  when:string|null
  path:string
  done?:string
  snooze?:string
  ack?:string
  reason?:TelegramReason
  committee?:string
  due?:string
  event?:string
  excerpt?:string
  who?:string
  code?:string
  status?:string
}
export type TelegramLink={origin:string;basePath:string}
export type TelegramMessage={text:string;keyboard:TelegramKeyboard}

const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const route=new RegExp('^(?:(?:tasks|deliverables|announcements)/'+uuid+'|(?:reviews|finance/reviews|publicity)/'+uuid+'/'+uuid+')$')
// Paths of 'update' items: a workspace page, optionally with one view.
const updateRoute=/^[a-z0-9][a-z0-9/_-]{0,180}(?:\?view=[a-z-]{1,30})?$/
const token=/^[a-f0-9]{32}$/
const isoDate=/^\d{4}-\d{2}-\d{2}$/
const reasons=new Set<TelegramReason>(['assigned','due','overdue','review','sent_back','accepted','updated','comment','mention'])
const eventKey=/^[a-z_]{2,20}(?:\.[a-z_]{2,30})?$/
export const MAX_ITEMS=5
export const callbackData=/^a:([a-f0-9]{32})$/
const CONTROL=new RegExp('[\\x00-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']+','g')

export function telegramLink(origin:string,basePath='/'):TelegramLink {
  validateTelegramOrigin(origin)
  if(!/^\/(?:[A-Za-z0-9._-]+\/)*$/.test(basePath))throw Error('Telegram frontend base path is invalid')
  return {origin,basePath}
}

function text(value:unknown,limit:number):string|null {
  if(typeof value!=='string')return null
  const clean=value.replace(CONTROL,' ').replace(/\s+/g,' ').trim()
  return clean?clean.slice(0,limit):null
}

// Like text(), but cuts at a word and marks the cut, for excerpts.
function excerpt(value:unknown,limit:number):string|null {
  const clean=text(value,10000)
  if(!clean||clean.length<=limit)return clean
  const cut=clean.slice(0,limit-1)
  const space=cut.lastIndexOf(' ')
  return (space>limit*0.6?cut.slice(0,space):cut).replace(/[\s.,;:!?-]+$/,'')+String.fromCharCode(0x2026)
}

// HTML-escape for Telegram's parse_mode HTML. Every piece of member or content text goes through this.
export function html(value:string):string {
  return value.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;')
}

function optionalToken(value:unknown):string|undefined {
  if(value===undefined||value===null)return undefined
  if(typeof value!=='string'||!token.test(value))throw Error('Invalid Telegram action token')
  return value
}

// Strict parse: a malformed reply throws, and a malformed item is dropped, so neither reaches a chat (and one
// odd item does not turn the whole alert into the generic text). The optional context fields are dropped
// (not rejected) when they look wrong, since they only decorate the text.
export function parseTelegramItems(value:unknown):TelegramItem[] {
  if(!Array.isArray(value)||value.length>MAX_ITEMS)throw Error('Invalid Telegram items')
  return value.flatMap(raw=>{try {return [parseItem(raw)]} catch {return []}})
}

function parseItem(raw:unknown):TelegramItem {
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw Error('Invalid Telegram item')
  const item=raw as Record<string,unknown>
  const kind=item.kind
  if(kind!=='task'&&kind!=='deliverable'&&kind!=='approval'&&kind!=='announcement'&&kind!=='update')throw Error('Invalid Telegram item')
  if(typeof item.path!=='string'||!(kind==='update'?updateRoute:route).test(item.path))throw Error('Invalid Telegram item')
  if(kind==='update'&&(item.done!=null||item.snooze!=null||item.ack!=null))throw Error('Invalid Telegram item')
  const parsed:TelegramItem={kind,title:text(item.title,120),when:text(item.when,60),path:item.path,
    done:optionalToken(item.done),snooze:optionalToken(item.snooze),ack:optionalToken(item.ack)}
  if((parsed.done&&kind!=='task')||(parsed.ack&&kind!=='announcement')||(parsed.snooze&&kind!=='task'&&kind!=='deliverable'))
    throw Error('Invalid Telegram item')
  if(kind==='update')parsed.headline=text(item.headline,80)??'Workspace update'
  if(typeof item.reason==='string'&&reasons.has(item.reason as TelegramReason))parsed.reason=item.reason as TelegramReason
  const committee=text(item.committee,60)
  if(committee)parsed.committee=committee
  if(typeof item.due==='string'&&isoDate.test(item.due)&&!Number.isNaN(Date.parse(item.due+'T00:00:00Z')))parsed.due=item.due
  if(kind==='update'&&typeof item.event==='string'&&eventKey.test(item.event))parsed.event=item.event
  const quote=excerpt(item.excerpt,200)
  if(quote)parsed.excerpt=quote
  const who=text(item.who,60),code=text(item.code,40),status=text(item.status,40)
  if(who)parsed.who=who
  if(code&&kind==='update')parsed.code=code
  if(status&&kind==='update')parsed.status=status
  return parsed
}

// ---------- Dates (always Asia/Manila, UTC+8, no daylight saving) ----------

const DAY=86400000
const WEEKDAYS=['Sun','Mon','Tue','Wed','Thu','Fri','Sat']
const MONTHS=['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec']

export function manilaToday(now:Date=new Date()):string {
  return new Date(now.getTime()+8*3600000).toISOString().slice(0,10)
}

// "Wed, Dec 9": the same shape the database's due labels use.
function shortDate(iso:string):string {
  const date=new Date(iso+'T00:00:00Z')
  return WEEKDAYS[date.getUTCDay()]+', '+MONTHS[date.getUTCMonth()]+' '+date.getUTCDate()
}

function dueLabel(item:TelegramItem,today:string):string|null {
  if(item.due) {
    const days=Math.round((Date.parse(item.due+'T00:00:00Z')-Date.parse(today+'T00:00:00Z'))/DAY)
    if(days<0)return 'Overdue since '+shortDate(item.due)
    if(days===0)return 'Due today'
    if(days===1)return 'Due tomorrow'
    return 'Due '+shortDate(item.due)
  }
  return item.when?item.when.charAt(0).toUpperCase()+item.when.slice(1):null
}

// ---------- Item copy ----------

type Look={symbol:string;headline:string;short:string}

function overdue(item:TelegramItem,today:string) {
  if(item.reason==='overdue')return true
  if(item.due)return item.due<today
  return /^overdue/i.test(item.when??'')
}

// One symbol per kind of message, used only at the start of the first line.
function look(item:TelegramItem,today:string):Look {
  const noun=item.kind==='deliverable'?'deliverable':'task'
  switch(item.kind) {
    case 'approval':return {symbol:'📝',headline:'A request needs your review',short:'Needs your review'}
    case 'announcement':return {symbol:'📣',headline:'Please confirm you read this',short:'Announcement to confirm'}
    case 'update':return {symbol:updateSymbol(item),headline:html(item.headline??'Workspace update'),short:item.headline??'Update'}
    default:
  }
  if(item.reason==='mention')return {symbol:'💬',headline:'You were mentioned',short:'Mentioned'}
  if(item.reason==='comment')return {symbol:'💬',headline:'New comment on your '+noun,short:'New comment'}
  if(overdue(item,today))return {symbol:'⚠️',headline:noun==='task'?'Task overdue':'Deliverable overdue',short:'Overdue'}
  switch(item.reason) {
    case 'assigned':return {symbol:'📌',headline:'New '+noun+' for you',short:'New '+noun}
    case 'review':return {symbol:'📝',headline:'Ready for your review',short:'Ready for review'}
    case 'sent_back':return {symbol:'↩️',headline:'Sent back to you',short:'Sent back'}
    case 'accepted':return {symbol:'✅',headline:'Your deliverable was accepted',short:'Accepted'}
    case 'updated':return {symbol:'🔔',headline:noun==='task'?'Task updated':'Deliverable updated',short:'Updated'}
    default:return {symbol:'⏰',headline:noun==='task'?'Task due soon':'Deliverable due soon',short:'Due soon'}
  }
}

// One symbol per kind of update (the event key from app_private.notification_detail).
const UPDATE_SYMBOLS:[RegExp,string][]=[
  [/^(?:mention|comment|developer\.reply|feature\.reply)$/,'💬'],
  [/^developer\.report$/,'🐞'],
  [/^developer\.message$/,'✉️'],
  [/^developer\.error$/,'⚠️'],
  [/^feature\.status$/,'🔄'],
  [/^announcement$/,'📣'],
  [/^(?:review\.|(?:task|deliverable)\.review$)/,'📝'],
  [/^(?:handoff\.|agreement$)/,'🤝'],
  [/^task\.shared$/,'👥'],
  [/^request$/,'📨'],
  [/\.done$|\.accepted$/,'✅'],
  [/\.cancelled$/,'🚫'],
  [/\.overdue$/,'⚠️'],
  [/\.due$/,'⏰'],
  [/\.assigned$/,'📌'],
  [/\.sent_back$/,'↩️'],
]
function updateSymbol(item:TelegramItem):string {
  if(item.event==='request'&&/needs your review/i.test(item.headline??''))return '📝'
  return UPDATE_SYMBOLS.find(([pattern])=>pattern.test(item.event??''))?.[1]??'🔔'
}

function itemName(item:TelegramItem):string|null {
  if(item.title)return html(item.title)
  switch(item.kind) {
    case 'task':return 'Private task'
    case 'deliverable':return 'Private deliverable'
    case 'approval':return 'Open it to approve it or send it back.'
    case 'announcement':return 'Announcement'
    case 'update':return null
  }
}

function whoLabel(item:TelegramItem):string|null {
  if(!item.who)return null
  if(item.event?.startsWith('handoff.'))return 'With '+item.who
  if(item.event==='feature.reply')return 'From the developer'
  // "Keene replied" already names the person.
  if(item.headline&&item.headline.startsWith(item.who))return null
  return 'From '+item.who
}

function context(item:TelegramItem,today:string,lead?:string):string|null {
  const due=item.kind!=='approval'&&item.kind!=='announcement'?dueLabel(item,today):null
  // The status only when the headline does not already say it ("Task marked done" · "Done").
  const status=item.status&&!(item.headline??'').toLowerCase().includes(item.status.toLowerCase())
    &&!(lead??'').toLowerCase().includes(item.status.toLowerCase())?item.status:null
  // "Overdue · Overdue since ..." says the same thing twice: drop the lead when the date already says it.
  const parts=[lead&&!(due&&/^overdue/i.test(due)&&/^overdue/i.test(lead))?lead:null,whoLabel(item),item.committee??null,
    item.code??null,status,due]
    .filter((part):part is string=>!!part)
  return parts.length?'<i>'+html(parts.join(' · '))+'</i>':null
}

function quote(item:TelegramItem,limit=200):string|null {
  const value=item.excerpt?excerpt(item.excerpt,limit):null
  return value?'<blockquote>'+html(value)+'</blockquote>':null
}

// The button names the exact item it opens.
function openLabel(item:TelegramItem):string {
  switch(item.kind) {
    case 'task':return 'Open task'
    case 'deliverable':return 'Open deliverable'
    case 'approval':return 'Review'
    case 'announcement':return 'Open announcement'
    case 'update':
  }
  const path=item.path
  if(/^(?:reviews|finance\/reviews)\//.test(path)||(/^publicity\//.test(path)&&/review/i.test(item.headline??'')))return 'Review'
  if(/^(?:requests|finance|publicity)\//.test(path))return 'Open request'
  if(/^(?:developer\/requests|feature-requests)\//.test(path))return 'Open ticket'
  if(/^developer(?:\?|$)/.test(path))return 'Open errors'
  if(/^tasks\//.test(path))return item.event==='review.waiting'?'Review task':'Open task'
  if(/^deliverables\//.test(path))return 'Open deliverable'
  if(/^announcements\//.test(path))return 'Open announcement'
  if(/^working-together\/handoffs\//.test(path))return 'Open handover'
  if(/^working-together\//.test(path))return 'Open agreement'
  return 'Open'
}

function url(link:TelegramLink,path:string) {return link.origin+link.basePath+path}

// ---------- Item messages (alerts, digests, "Your day") ----------

export function telegramItemsMessage(link:TelegramLink,heading:string|{symbol:string;title:string},items:TelegramItem[],
  options:{now?:Date;todayButton?:boolean}={}):TelegramMessage {
  const today=manilaToday(options.now)
  const keyboard:TelegramKeyboard=[]
  let lines:string[]
  if(items.length===1&&typeof heading==='string') {
    // A single alert leads with what happened to the item, not with a generic heading.
    const item=items[0]
    const {symbol,headline}=look(item,today)
    lines=[symbol+' <b>'+headline+'</b>',itemName(item),context(item,today),quote(item)].filter((line):line is string=>!!line)
    const actions:TelegramButton[]=[]
    if(item.done)actions.push({text:'Mark done',callback_data:'a:'+item.done})
    if(item.snooze)actions.push({text:'Snooze 1 day',callback_data:'a:'+item.snooze})
    if(item.ack)actions.push({text:"I've read it",callback_data:'a:'+item.ack})
    if(actions.length)keyboard.push(actions)
    keyboard.push([{text:openLabel(item),url:url(link,item.path)}])
  } else {
    const head=typeof heading==='string'?{symbol:'🔔',title:heading}:heading
    lines=[head.symbol+' <b>'+html(head.title)+'</b>']
    const numbered=items.length>1
    items.forEach((item,index)=>{
      const n=numbered?(index+1)+' · ':''
      const review=item.kind==='approval'&&!item.title
      lines.push('',(numbered?(index+1)+'. ':'')+(item.title?'<b>'+html(item.title)+'</b>':review?'<b>A request needs your review</b>':item.kind==='update'?'<b>'+html(item.headline??'Workspace update')+'</b>':itemName(item)))
      // An update with a title leads with the title, so its headline becomes the context lead.
      const line=review?null:context(item,today,item.kind==='update'&&!item.title?undefined:look(item,today).short)
      if(line)lines.push(line)
      const excerptLine=quote(item,120)
      if(excerptLine)lines.push(excerptLine)
      const row:TelegramButton[]=[]
      if(item.done)row.push({text:n+(numbered?'Done':'Mark done'),callback_data:'a:'+item.done})
      if(item.snooze)row.push({text:n+(numbered?'Snooze':'Snooze 1 day'),callback_data:'a:'+item.snooze})
      if(item.ack)row.push({text:n+(numbered?'Read it':"I've read it"),callback_data:'a:'+item.ack})
      row.push({text:numbered?n+(openLabel(item)==='Review'?'Review':'Open'):openLabel(item),url:url(link,item.path)})
      keyboard.push(row)
    })
  }
  if(options.todayButton)keyboard.push([{text:'Open Today',url:url(link,'')}])
  return {text:lines.join('\n'),keyboard}
}

// Alert job (immediate or digest). One message per job, whatever the number of items.
export function telegramAlertItemsMessage(link:TelegramLink,mode:'immediate'|'digest',items:TelegramItem[],now?:Date):TelegramMessage {
  const count=items.length
  const title=mode==='digest'||count>1?(count===1?'1 update for you':count+' updates for you'):'Workspace update'
  return telegramItemsMessage(link,count>1?{symbol:'🔔',title}:title,items,{now})
}

// Morning "Your day" message (telegram_daily): up to three things, most urgent first.
export function telegramDayMessage(link:TelegramLink,items:TelegramItem[],now?:Date):TelegramMessage {
  const title='Your day · '+shortDate(manilaToday(now))
  return telegramItemsMessage(link,{symbol:'☀️',title},items,{now,todayButton:true})
}

export const OPEN_LABEL='Open the workspace'

// One button under a message. path is relative to the app base ('' is Today).
export function workspaceButton(link:TelegramLink,path='',label=OPEN_LABEL):TelegramKeyboard {
  if(path&&!/^[a-z0-9/-]{1,200}$/.test(path))throw Error('Invalid workspace path')
  return [[{text:label,url:url(link,path)}]]
}

// Fallback when none of the alert's items can be shown anymore (the member lost access, the item was
// removed, or the database could not be reached). Every visible notification kind renders as an item above,
// with its own headline, title, context and link, so this is rare. It still says where to look.
export function telegramAlertMessage(link:TelegramLink,mode:'immediate'|'digest'):TelegramMessage {
  return {text:mode==='digest'
    ?'🔔 <b>You have new updates</b>\nThey are waiting in your notifications in the workspace.'
    :'🔔 <b>You have a new update</b>\nIt is waiting in your notifications in the workspace.',
  keyboard:workspaceButton(link,'notifications','Open notifications')}
}

export const TEST_MESSAGE='🔔 <b>Test message</b>\nIt works. Workspace alerts will arrive in this chat.'

// ---------- Bot replies (telegram-webhook) ----------

const SETTINGS='Settings, then Alerts and reminders'
export const REPLY={
  linked:'✅ <b>You are connected</b>\n'+
    'Alerts about your tasks, reviews and announcements will arrive here, plus a short plan each morning.\n'+
    '<i>To stop them, send /stop or change it in '+SETTINGS+'.</i>',
  expired:'<b>This link has expired</b>\n'+
    'Connect links work once and only for a short time. In the workspace, open '+SETTINGS+', '+
    'and choose Connect Telegram to get a new one.',
  taken:'<b>This Telegram account is already connected</b>\n'+
    'It is linked to another workspace member. Disconnect it there first, then try again.',
  help:'<b>TEDx Core Workspace alerts</b>\n'+
    'This bot tells you when work is assigned to you, when something is due, and when a review or announcement needs you. '+
    'Each morning it sends a short plan for your day.\n\n'+
    '<b>To connect</b>, open the workspace, go to '+SETTINGS+', and choose Connect Telegram.\n'+
    '<i>Already connected? You are all set. Send /stop to turn alerts off.</i>',
  unknown:'<b>Sorry, I don\'t know that one</b>\n'+
    'This chat only sends alerts, so there is nothing you need to type. Send /help to see what the bot does.',
  stopped:'<b>Alerts are off</b>\n'+
    'You will not get workspace alerts here anymore. To turn them back on, connect again from '+SETTINGS+'.',
  notConnected:'<b>This chat is not connected yet</b>\n'+
    'There is nothing to stop. To get alerts, open '+SETTINGS+' in the workspace and choose Connect Telegram.',
}

// ---------- Button presses ----------

export type TelegramActionResult='done'|'snoozed'|'acknowledged'|'failed'|'expired'|'denied'|'invalid'

// toast: the short popup Telegram shows. line: appended (in italics) to the message the button was on.
export function telegramActionReply(result:unknown,repeat:boolean,title:unknown):{toast:string;line:string|null} {
  const name=text(title,120)
  if(repeat)return {toast:'Already handled.',line:null}
  switch(result) {
    case 'done':return {toast:'Marked done. Nice work.',line:'✓ Marked done'+(name?': '+name:'')}
    case 'snoozed':return {toast:'Snoozed. We will remind you tomorrow.',line:'✓ Snoozed until tomorrow'+(name?': '+name:'')}
    case 'acknowledged':return {toast:'Thanks for confirming.',line:'✓ Confirmed as read'+(name?': '+name:'')}
    case 'expired':return {toast:'This button has expired. Open the workspace to finish it.',line:null}
    case 'failed':return {toast:"That didn't work from Telegram. Open the workspace to finish it.",line:null}
    default:return {toast:'This button no longer works in this chat. Connect again from the workspace.',line:null}
  }
}

// The pressed message's formatting, kept as Telegram returned it (offsets are UTF-16, like JS strings).
const entityTypes=new Set(['bold','italic','underline','strikethrough','code','blockquote'])
export function keptEntities(raw:unknown,length:number):TelegramEntity[] {
  if(!Array.isArray(raw))return []
  const kept:TelegramEntity[]=[]
  for(const entity of raw.slice(0,50)) {
    const e=entity as Record<string,unknown>|null
    if(typeof e?.type!=='string'||!entityTypes.has(e.type))continue
    const offset=e.offset,size=e.length
    if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(size))continue
    if((offset as number)<0||(size as number)<1||(offset as number)+(size as number)>length)continue
    kept.push({type:e.type,offset:offset as number,length:size as number})
  }
  return kept
}

// Text and entities for the edited message: the original plus the confirmation line in italics.
export function confirmedMessage(source:{text:string;entities?:unknown},line:string):{text:string;entities:TelegramEntity[]} {
  const textOut=source.text+'\n\n'+line
  return {text:textOut,entities:[...keptEntities(source.entities,source.text.length),
    {type:'italic',offset:source.text.length+2,length:line.length}]}
}

// Drops the row that holds the pressed button and keeps every other item's buttons as they were.
export function keyboardWithout(markup:unknown,pressed:string):TelegramKeyboard {
  const rows=(markup as {inline_keyboard?:unknown}|null)?.inline_keyboard
  if(!Array.isArray(rows))return []
  const kept:TelegramKeyboard=[]
  for(const row of rows.slice(0,10)) {
    if(!Array.isArray(row))continue
    const buttons:TelegramButton[]=[]
    for(const button of row.slice(0,8)) {
      const b=button as Record<string,unknown>|null
      const label=text(b?.text,64)
      if(!label)continue
      if(typeof b?.callback_data==='string'&&callbackData.test(b.callback_data))buttons.push({text:label,callback_data:b.callback_data})
      else if(typeof b?.url==='string'&&/^https:\/\//.test(b.url)&&b.url.length<=512)buttons.push({text:label,url:b.url})
    }
    if(buttons.length&&!buttons.some(b=>'callback_data'in b&&b.callback_data===pressed))kept.push(buttons)
  }
  return kept
}
