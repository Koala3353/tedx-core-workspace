import { validateTelegramOrigin,type TelegramButton,type TelegramButtonStyle,type TelegramEntity,type TelegramKeyboard } from './telegram.ts'

// Every message the bot sends is built here, so the whole bot reads as one system:
//   picture the same header the emails use, for the kind of news it is
//   line 1  a bold headline that says what happened (no emoji or symbols anywhere)
//   card    a quote block with the item's name in bold (member content, always HTML-escaped), then who,
//           committee, request code and status, and the due date (Manila) on its own line
//   words   for replies, comments, mentions, reports and announcements: a short excerpt in italics, in the card
//   buttons green finishes something, red opens the workspace, and the rest keep the app's own colour
// Several items go into one numbered message, never one message each. Messages use parse_mode HTML.

// Reminder items returned by telegram_job_items / telegram_daily. Each callback button carries one
// single-use token ('a:' + 32 hex); the database stores only its SHA-256. Approve and return stay in
// the app, so approvals only get an Open link. reason, committee and due are optional context added by
// migration 20261207100000; without them the message falls back to the "when" label.
export type TelegramReason='assigned'|'due'|'overdue'|'review'|'sent_back'|'accepted'|'updated'|'comment'|'mention'
// 'update' items (migrations 20261208120000, 20261208180000) are every other workspace update: a request, a
// reply from the developer, a review waiting for your OK, a handover, an announcement, a mention, a task that
// was marked done. They carry their own headline and an 'event' key (app_private.notification_detail) that
// picks the button. Every kind of notification renders as one of these, so an alert is never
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
  // Tasks: ask for a later date, or say what is in the way (migration 20261226100000).
  more?:string
  stuck?:string
  // "Needs more time" alerts to the person who decides.
  agree?:string
  refuse?:string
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
export type TelegramMessage={text:string;keyboard:TelegramKeyboard;picture?:string}

const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const route=new RegExp('^(?:(?:tasks|deliverables|announcements)/'+uuid+'|(?:reviews|finance/reviews|publicity)/'+uuid+'/'+uuid+')$')
// Paths of 'update' items: a workspace page, optionally with one view.
const updateRoute=/^[a-z0-9][a-z0-9/_-]{0,180}(?:\?view=[a-z-]{1,30}|\?month=\d{4}-\d{2}(?:&event=[0-9a-f-]{36})?)?$/
const token=/^[a-f0-9]{32}$/
const isoDate=/^\d{4}-\d{2}-\d{2}$/
const reasons=new Set<TelegramReason>(['assigned','due','overdue','review','sent_back','accepted','updated','comment','mention'])
const eventKey=/^[a-z_]{2,20}(?:\.[a-z_]{2,30})?$/
export const MAX_ITEMS=5
export const callbackData=/^a:([a-f0-9]{32})$/
// Buttons that ask the bot the same thing as typing the command. They carry no token, because they only read.
export const commandData=/^c:(today|week|links)$/
const CONTROL=new RegExp('[\\x00-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']+','g')

export function telegramLink(origin:string,basePath='/'):TelegramLink {
  validateTelegramOrigin(origin)
  if(!/^\/(?:[A-Za-z0-9._-]+\/)*$/.test(basePath))throw Error('Telegram frontend base path is invalid')
  return {origin,basePath}
}

// The email headers (public/email, drawn by scripts/email-headers.mjs), so both channels look the same.
export type TelegramPicture='due'|'late'|'assigned'|'review'|'news'|'event'|'week'|'update'|'bell'|'telegram'|'links'|'clear'
export function telegramPicture(link:TelegramLink,name:TelegramPicture):string {return link.origin+link.basePath+'email/top'+name+'.jpg'}
// The picture a message already has, so an edit after a button press keeps it. Only our own pictures.
export function keptPicture(link:TelegramLink|null,options:unknown):string|undefined {
  const at=(options as {url?:unknown}|null|undefined)?.url
  return link&&typeof at==='string'&&at.startsWith(link.origin+link.basePath+'email/top')&&/^[^\s?#]{1,300}\.jpg$/.test(at)?at:undefined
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
  if(kind==='task') {
    const more=optionalToken(item.more),stuck=optionalToken(item.stuck)
    if(more)parsed.more=more
    if(stuck)parsed.stuck=stuck
  }
  if(kind==='update'&&item.event==='task.more_time') {
    const agree=optionalToken(item.agree),refuse=optionalToken(item.refuse)
    if(agree&&refuse){parsed.agree=agree;parsed.refuse=refuse}
  }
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
export function shortDate(iso:string):string {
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

type Look={headline:string;short:string}

function overdue(item:TelegramItem,today:string) {
  if(item.reason==='overdue')return true
  if(item.due)return item.due<today
  return /^overdue/i.test(item.when??'')
}

function look(item:TelegramItem,today:string):Look {
  const noun=item.kind==='deliverable'?'deliverable':'task'
  switch(item.kind) {
    case 'approval':return {headline:'A request needs your review',short:'Needs your review'}
    case 'announcement':return {headline:'Please confirm you read this',short:'Announcement to confirm'}
    case 'update':return {headline:html(item.headline??'Workspace update'),short:item.headline??'Update'}
    default:
  }
  if(item.reason==='mention')return {headline:'You were mentioned',short:'Mentioned'}
  if(item.reason==='comment')return {headline:'New comment on your '+noun,short:'New comment'}
  if(overdue(item,today))return {headline:noun==='task'?'Task overdue':'Deliverable overdue',short:'Overdue'}
  switch(item.reason) {
    case 'assigned':return {headline:'New '+noun+' for you',short:'New '+noun}
    case 'review':return {headline:'Ready for your review',short:'Ready for review'}
    case 'sent_back':return {headline:'Sent back to you',short:'Sent back'}
    case 'accepted':return {headline:'Your deliverable was accepted',short:'Accepted'}
    case 'updated':return {headline:noun==='task'?'Task updated':'Deliverable updated',short:'Updated'}
    default:return {headline:noun==='task'?'Task due soon':'Deliverable due soon',short:'Due soon'}
  }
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
  // The status only when the headline does not already say it ("Task marked done", then "Done").
  const status=item.status&&!(item.headline??'').toLowerCase().includes(item.status.toLowerCase())
    &&!(lead??'').toLowerCase().includes(item.status.toLowerCase())?item.status:null
  // "Overdue, overdue since ..." says the same thing twice: drop the lead when the date already says it.
  const facts=[lead&&!(due&&/^overdue/i.test(due)&&/^overdue/i.test(lead))?lead:null,whoLabel(item),item.committee??null,
    item.code??null,status]
    .filter((part):part is string=>!!part).join(', ')
  const lines=[facts,due].filter((part):part is string=>!!part)
  return lines.length?html(lines.join('\n')):null
}

function quote(item:TelegramItem,limit=200):string|null {
  const value=item.excerpt?excerpt(item.excerpt,limit):null
  return value?'<i>'+html(value)+'</i>':null
}

// One item's details as a card: Telegram draws a quote block with a coloured edge and its own background.
function card(lines:(string|null)[]):string|null {
  const kept=lines.filter((line):line is string=>!!line)
  return kept.length?'<blockquote>'+kept.join('\n')+'</blockquote>':null
}

// Our own words in the same card. A function declaration, so the constants below can use it.
function note(words:string):string {return '<blockquote>'+words+'</blockquote>'}

function pictureFor(item:TelegramItem,today:string):TelegramPicture {
  if(item.kind==='approval')return 'review'
  if(item.kind==='announcement'||/^announcements\//.test(item.path))return 'news'
  if(item.kind==='update') {
    if(item.event==='task.more_time')return 'due'
    if(item.event==='task.stuck')return 'late'
    if(item.event?.startsWith('calendar.'))return 'event'
    if(/^review|^approval/.test(item.event??'')||openLabel(item).startsWith('Review'))return 'review'
    return 'update'
  }
  if(item.reason==='assigned')return 'assigned'
  if(item.reason==='review')return 'review'
  if(item.reason&&['mention','comment','sent_back','accepted','updated'].includes(item.reason))return 'update'
  return overdue(item,today)?'late':'due'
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
  if(/^calendar/.test(path))return 'Open calendar'
  if(/^committee$/.test(path))return 'Open your committee'
  if(/^working-together\/handoffs\//.test(path))return 'Open handover'
  if(/^working-together\//.test(path))return 'Open agreement'
  return 'Open'
}

function url(link:TelegramLink,path:string) {return link.origin+link.basePath+path}

// ---------- Item messages (alerts, digests, "Your day") ----------

export function telegramItemsMessage(link:TelegramLink,heading:string|{title:string},items:TelegramItem[],
  options:{now?:Date;todayButton?:boolean;picture?:TelegramPicture|null}={}):TelegramMessage {
  const today=manilaToday(options.now)
  const keyboard:TelegramKeyboard=[]
  let lines:string[]
  if(items.length===1&&typeof heading==='string') {
    // A single alert leads with what happened to the item, not with a generic heading.
    const item=items[0]
    const {headline}=look(item,today)
    const name=itemName(item),words=quote(item),facts=context(item,today)
    lines=['<b>'+headline+'</b>',card([name&&'<b>'+name+'</b>',facts,words&&(name||facts)?'\n'+words:words])].filter((line):line is string=>!!line)
    const actions:TelegramButton[]=[]
    if(item.done)actions.push({text:'Mark done',callback_data:'a:'+item.done,style:'success'})
    if(item.more)actions.push({text:'More time',callback_data:'a:'+item.more})
    if(item.stuck)actions.push({text:"I'm stuck",callback_data:'a:'+item.stuck})
    if(item.agree&&item.refuse)actions.push({text:'Agree',callback_data:'a:'+item.agree,style:'success'},{text:'Keep the old date',callback_data:'a:'+item.refuse})
    if(item.ack)actions.push({text:"I've read it",callback_data:'a:'+item.ack,style:'success'})
    const snooze:TelegramButton[]=item.snooze?[{text:'Snooze 1 day',callback_data:'a:'+item.snooze}]:[]
    // With only Done and Snooze (or Snooze alone) everything still fits on one row.
    if(actions.length<2)actions.push(...snooze.splice(0))
    if(actions.length)keyboard.push(actions)
    keyboard.push([...snooze,{text:openLabel(item),url:url(link,item.path),style:'danger'}])
  } else {
    lines=['<b>'+html(typeof heading==='string'?heading:heading.title)+'</b>']
    const numbered=items.length>1
    // One row of buttons for each item in a list. Asking for more time or for help is behind Open.
    const full=!numbered
    items.forEach((item,index)=>{
      const n=numbered?(index+1)+'. ':''
      const review=item.kind==='approval'&&!item.title
      const name=item.title?html(item.title):review?'A request needs your review':item.kind==='update'?html(item.headline??'Workspace update'):itemName(item)
      // An update with a title leads with the title, so its headline becomes the context lead.
      const facts=review?null:context(item,today,item.kind==='update'&&!item.title?undefined:look(item,today).short)
      const entry=card(['<b>'+n+name+'</b>',facts,quote(item,120)])
      if(entry)lines.push(entry)
      const row:TelegramButton[]=[]
      if(item.done)row.push({text:n+(numbered?'Done':'Mark done'),callback_data:'a:'+item.done,style:'success'})
      if(full&&item.more)row.push({text:n+'More time',callback_data:'a:'+item.more})
      if(full&&item.stuck)row.push({text:n+"I'm stuck",callback_data:'a:'+item.stuck})
      if(item.agree&&item.refuse)row.push({text:n+'Agree',callback_data:'a:'+item.agree,style:'success'},{text:n+'Keep the old date',callback_data:'a:'+item.refuse})
      if(row.length>1)keyboard.push(row.splice(0))
      if(item.snooze)row.push({text:n+(numbered?'Snooze':'Snooze 1 day'),callback_data:'a:'+item.snooze})
      if(item.ack)row.push({text:n+(numbered?'Read it':"I've read it"),callback_data:'a:'+item.ack})
      row.push({text:numbered?n+(openLabel(item)==='Review'?'Review':'Open'):openLabel(item),url:url(link,item.path)})
      keyboard.push(row)
    })
  }
  if(options.todayButton)keyboard.push([{text:'Open Today',url:url(link,''),style:'danger'}])
  return {text:lines.join('\n'),keyboard,...(options.picture===null?{}:{picture:telegramPicture(link,options.picture??(items.length===1?pictureFor(items[0],today):'bell'))})}
}

// Alert job (immediate or digest). One message per job, whatever the number of items.
export function telegramAlertItemsMessage(link:TelegramLink,mode:'immediate'|'digest',items:TelegramItem[],now?:Date):TelegramMessage {
  const count=items.length
  const title=mode==='digest'||count>1?(count===1?'1 update for you':count+' updates for you'):'Workspace update'
  return telegramItemsMessage(link,count>1?{title}:title,items,{now})
}

// Morning "Your day" message (telegram_daily): up to three things, most urgent first.
export function telegramDayMessage(link:TelegramLink,items:TelegramItem[],now?:Date):TelegramMessage {
  const title='Your plan for '+shortDate(manilaToday(now))
  return telegramItemsMessage(link,{title},items,{now,todayButton:true,picture:'bell'})
}

// An announcement for the whole core team, as posted in the team's group. It has no private buttons, because
// everyone in the group sees the same message: confirming happens in the workspace. Null when it is malformed.
export function telegramGroupMessage(link:TelegramLink,value:unknown):TelegramMessage|null {
  const row=value as {id?:unknown;title?:unknown;body?:unknown;who?:unknown;confirm?:unknown;message?:unknown}|null
  const title=text(row?.title,200),who=text(row?.who,60)
  if(!title||typeof row?.body!=='string'||typeof row.id!=='string'||!new RegExp('^'+uuid+'$').test(row.id))return null
  // Paragraphs stay as they were written. A long one is cut at a word, and Telegram folds it.
  let words=row.body.split('\n').map(line=>line.replace(CONTROL,' ').trimEnd()).join('\n').replace(/\n{3,}/g,'\n\n').trim()
  if(!words)return null
  if(words.length>2500)words=words.slice(0,2500).replace(/\s+\S*$/,'')+String.fromCharCode(0x2026)
  const facts=who?'From '+html(who)+', for the core team':'For the core team'
  const quoteTag=words.length>700?'<blockquote expandable>':'<blockquote>'
  return {
    text:'<b>'+(row.message==null?'New':'Updated')+' announcement</b>\n'+quoteTag+'<b>'+html(title)+'</b>\n'+facts+'\n\n'+html(words)+'</blockquote>'
      +(row.confirm===true?'\nPlease open it in the workspace to confirm that you have read it.':''),
    keyboard:workspaceButton(link,'announcements/'+row.id,row.confirm===true?'Open and confirm':'Open announcement'),
    picture:telegramPicture(link,'news'),
  }
}

// Telegram lets the bot delete a post for 48 hours only. After that, the post says that it was removed.
export const REMOVED_POST='<b>This announcement was removed</b>\n'+note('Please disregard it. The latest ones are in the workspace.')

export const OPEN_LABEL='Open the workspace'

// One button under a message. path is relative to the app base ('' is Today).
export function workspaceButton(link:TelegramLink,path='',label=OPEN_LABEL):TelegramKeyboard {
  if(path&&!/^[a-z0-9/-]{1,200}(?:\?view=[a-z-]{1,30})?$/.test(path))throw Error('Invalid workspace path')
  return [[{text:label,url:url(link,path),style:'danger'}]]
}

// Fallback when none of the alert's items can be shown anymore (the member lost access, the item was
// removed, or the database could not be reached). Every visible notification kind renders as an item above,
// with its own headline, title, context and link, so this is rare. It still says where to look.
export function telegramAlertMessage(link:TelegramLink,mode:'immediate'|'digest'):TelegramMessage {
  return {text:mode==='digest'
    ?'<b>You have new updates</b>\n'+note('They are waiting in your notifications in the workspace.')
    :'<b>You have a new update</b>\n'+note('It is waiting in your notifications in the workspace.'),
  picture:telegramPicture(link,'bell'),keyboard:workspaceButton(link,'notifications','Open notifications')}
}

export const TEST_MESSAGE='<b>Your alerts are working</b>\n'+note('This is a test, and workspace alerts will arrive in this chat the same way.')

// ---------- Bot replies (telegram-webhook) ----------

const SETTINGS='Settings, then Alerts and reminders'
export const REPLY={
  linked:'<b>You are connected</b>\n'+
    note('Alerts about your tasks, reviews and announcements will arrive here, and a short plan for your day comes each morning.')+'\n'+
    'You can also ask for your work at any time with the buttons below.\n'+
    '<i>To stop the alerts, send /stop.</i>',
  expired:'<b>This link has expired</b>\n'+
    note('Connect links work once, and only for a short time.')+'\n'+
    'To get a new one, open '+SETTINGS+' in the workspace, and choose Connect Telegram.',
  taken:'<b>This Telegram account is already connected</b>\n'+
    note('It is linked to another workspace member.')+'\n'+
    'Please disconnect it there first, and then try again.',
  // For someone who is not connected yet, or when the bot could not check.
  help:'<b>Your TEDx work, in Telegram</b>\n'+
    note('This bot tells you when work is assigned to you, when something is due, and when a review or an announcement needs you.')+'\n'+
    '<b>To connect</b>, open '+SETTINGS+' in the workspace, and choose Connect Telegram.',
  // For someone who is connected already.
  helpConnected:'<b>What would you like to see?</b>\n'+
    note('/today shows what is due today and tomorrow.\n/week shows what is due in the next seven days.\n/links opens your committee\'s links and folders.')+'\n'+
    '<b>To add a task</b>, type /add with a name and a day, like this:\n'+
    note('/add Call the caterer Friday')+'\n'+
    '<i>Alerts are on for this chat. To turn them off, send /stop.</i>',
  unknown:'<b>Sorry, I don\'t know that one</b>\n'+
    note('You can ask for your work with the buttons below, or type /add to save a new task.'),
  connectFirst:'<b>This chat is not connected yet</b>\n'+
    note('The bot can\'t answer until it knows who you are.')+'\n'+
    'To connect, open '+SETTINGS+' in the workspace, and choose Connect Telegram.',
  stopped:'<b>Alerts are off</b>\n'+
    note('You will not get workspace alerts here anymore.')+'\n'+
    'To turn them back on, connect again from '+SETTINGS+' in the workspace.',
  notConnected:'<b>This chat is not connected yet</b>\n'+
    note('There is nothing to stop.')+'\n'+
    'To get alerts, open '+SETTINGS+' in the workspace, and choose Connect Telegram.',
  nothingToCancel:'<b>There is nothing to cancel</b>\n'+note('No task or question is open in this chat.'),
}
/** The three things people ask most, one tap each. */
export const ASK_ROWS:TelegramKeyboard=[[{text:'Today',callback_data:'c:today'},{text:'This week',callback_data:'c:week'}],[{text:'Committee links',callback_data:'c:links'}]]

// ---------- Button presses ----------

const STUCK_LINE='Marked as stuck, and the people who lead this work have been told.'

// toast: the short popup Telegram shows. line: appended (in italics) to the message the button was on.
export function telegramActionReply(result:unknown,repeat:boolean,title:unknown,due?:unknown):{toast:string;line:string|null} {
  const name=text(title,120)
  const day=typeof due==='string'&&isoDate.test(due)?shortDate(due):null
  if(repeat)return {toast:'Already handled.',line:null}
  switch(result) {
    case 'done':return {toast:'Marked done. Nice work.',line:'Marked done'+(name?': '+name:'')}
    case 'snoozed':return {toast:'Snoozed. We will remind you tomorrow.',line:'Snoozed until tomorrow'+(name?': '+name:'')}
    case 'acknowledged':return {toast:'Thanks for confirming.',line:'Confirmed as read'+(name?': '+name:'')}
    case 'choose_time':return {toast:'Choose a new date below.',line:null}
    case 'asked':return {toast:'Your head has been asked.',line:'Your head has been asked to move it'+(day?' to '+day:'')+'. The old date stays until they agree.'}
    case 'moved':return {toast:'The date has been moved.',line:'Moved'+(day?', so it is now due '+day:'')+'.'}
    case 'ask_reason':return {toast:'Tell us what is in the way.',line:null}
    case 'stuck':return {toast:'Marked as stuck.',line:STUCK_LINE}
    case 'agreed':return {toast:'You agreed to the new date.',line:'Agreed'+(name?': '+name:'')+(day?'. It is now due '+day:'')+', and they have been told.'}
    case 'refused':return {toast:'The old date stays.',line:'The old date stays'+(name?': '+name:'')+(day?'. It is still due '+day:'')+', and they have been told.'}
    case 'changed':return {toast:'There is nothing to decide anymore, because this task has changed.',line:'There is nothing to decide here anymore, because this task has changed.'}
    case 'draft':
    case 'people':return {toast:'',line:null}
    case 'added':return {toast:'The task was added.',line:'Added'}
    case 'cancelled':return {toast:'Cancelled.',line:'Cancelled. Nothing was added.'}
    case 'gone':return {toast:'This draft is no longer open. Send /add to start again.',line:null}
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

// The message's buttons after a press. Buttons of the same item share its "2. " prefix ("2 · " in messages sent before 2027).
//   'row'      drops the row that holds the pressed button and keeps the rest
//   'button'   drops only the pressed button (it opened a question in a new message)
//   'item'     also drops that item's other actions, because the item is settled
//   'question' drops every action, because the whole message was one question
// Links to the workspace stay, except in the pressed row.
export function keyboardWithout(markup:unknown,pressed:string,scope:'row'|'button'|'item'|'question'='row'):TelegramKeyboard {
  const rows=(markup as {inline_keyboard?:unknown}|null)?.inline_keyboard
  if(!Array.isArray(rows))return []
  const parsed:TelegramKeyboard=[]
  for(const row of rows.slice(0,20)) {
    if(!Array.isArray(row))continue
    const buttons:TelegramButton[]=[]
    for(const button of row.slice(0,8)) {
      const b=button as Record<string,unknown>|null
      const label=text(b?.text,64)
      if(!label)continue
      const style=b?.style==='success'||b?.style==='danger'?{style:b.style as TelegramButtonStyle}:{}
      if(typeof b?.callback_data==='string'&&(callbackData.test(b.callback_data)||commandData.test(b.callback_data)))buttons.push({text:label,callback_data:b.callback_data,...style})
      else if(typeof b?.url==='string'&&/^https:\/\//.test(b.url)&&b.url.length<=512)buttons.push({text:label,url:b.url,...style})
    }
    if(buttons.length)parsed.push(buttons)
  }
  const isPressed=(b:TelegramButton)=>'callback_data'in b&&b.callback_data===pressed
  const prefix=(b?:TelegramButton)=>b?.text.match(/^\d+(?:\.| ·) /)?.[0]??''
  const item=prefix(parsed.flat().find(isPressed))
  return parsed.flatMap(row=>{
    if(scope==='row'&&row.some(isPressed))return []
    const kept=row.filter(b=>!('callback_data'in b)||(!isPressed(b)&&scope!=='question'&&!(scope==='item'&&prefix(b)===item)))
    return kept.length?[kept]:[]
  })
}

export function pressScope(result:unknown):'row'|'button'|'item'|'question' {
  switch(result) {
    case 'done':case 'acknowledged':case 'agreed':case 'refused':case 'changed':return 'item'
    case 'choose_time':case 'ask_reason':case 'people':return 'button'
    case 'asked':case 'moved':case 'stuck':case 'draft':case 'added':case 'cancelled':case 'gone':return 'question'
    default:return 'row'
  }
}

// ---------- Questions, typed commands and the Monday summary (migration 20261226100000) ----------

type Fields=Record<string,unknown>
const list=(value:unknown,limit:number):Fields[]=>Array.isArray(value)
  ?value.slice(0,limit).filter((x):x is Fields=>!!x&&typeof x==='object'&&!Array.isArray(x)):[]
const count=(value:unknown)=>Number.isSafeInteger(value)&&(value as number)>0?value as number:0
const callback=(value:unknown):string|null=>typeof value==='string'&&token.test(value)?'a:'+value:null
const day=(value:unknown):string|null=>typeof value==='string'&&isoDate.test(value)?shortDate(value):null
const things=(n:number)=>n===1?'1 thing':n+' things'
const FAILED='<b>That did not work from Telegram</b>\n'+note('Nothing was changed.')+'\nPlease open the workspace to finish it there.'

function draftMessage(reply:Fields):TelegramMessage {
  const who=text(reply.who,60),committee=text(reply.committee,60),due=day(reply.due)
  const add=callback(reply.add),cancel=callback(reply.cancel),other=callback(reply.other)
  const keyboard:TelegramKeyboard=[]
  if(add&&cancel)keyboard.push([{text:'Add',callback_data:add,style:'success'},{text:'Cancel',callback_data:cancel}])
  if(other)keyboard.push([{text:'Give it to someone else',callback_data:other}])
  return {text:'<b>Add this task?</b>\n'+card(['<b>'+html(text(reply.title,200)??'')+'</b>',
    html('For '+(who?who+(committee?' in '+committee:''):'you')),due?'Due '+due:'No due date']),keyboard}
}

function peopleMessage(reply:Fields):TelegramMessage {
  const search=text(reply.search,60),people=list(reply.people,8)
  const names=people.map(person=>text(person.name,60)??'')
  const keyboard:TelegramKeyboard=people.flatMap((person,index)=>{
    const data=callback(person.token),committee=text(person.committee,60)
    if(!data||!names[index])return []
    // The committee tells apart two people with the same name.
    const twin=names.filter(name=>name===names[index]).length>1
    return [[{text:(names[index]+(twin&&committee?', '+committee:'')).slice(0,64),callback_data:data}]]
  })
  if(!keyboard.length)return {text:'<b>'+(search?'Nobody matches '+html(search):'There is nobody to choose from')+'</b>\n'+
    note('Please type another name, or send /cancel to drop this task.'),keyboard}
  return {text:'<b>Who should do it?</b>\n'+note(people.length===8
    ?'These are only the first names on the list. If you do not see the person, type their name.'
    :'Choose a person, or type a name to search.'),keyboard}
}

// The follow-up message after a button press, for the presses that ask something. Null: nothing more to say.
export function telegramFollowUp(link:TelegramLink|null,reply:Fields):TelegramMessage|null {
  const title=text(reply.title,120)
  switch(reply.result) {
    case 'choose_time': {
      const labels:Record<number,string>={1:'+1 day',3:'+3 days',7:'+1 week'}
      const buttons=list(reply.choices,3).flatMap(choice=>{
        const data=callback(choice.token),date=day(choice.due),label=labels[choice.days as number]
        return data&&date&&label?[{text:label+', '+date,callback_data:data}]:[]
      })
      if(!buttons.length)return {text:FAILED,keyboard:[]}
      return {text:'<b>When can you finish it?</b>\n'+card(['<b>'+html(title??'Private task')+'</b>',day(reply.due)?html('Due '+day(reply.due)):null]),
        keyboard:buttons.map(button=>[button])}
    }
    case 'ask_reason':
      return {text:'<b>What is in the way?</b>\n'+card(['<b>'+html(title??'Private task')+'</b>'])+'\n'+
        'Choose a reason or type your own, and the people who lead this work will see it. If you changed your mind, send /cancel.',
      keyboard:list(reply.reasons,5).flatMap(reason=>{
        const data=callback(reason.token),label=text(reason.text,64)
        return data&&label?[[{text:label,callback_data:data}]]:[]
      })}
    case 'draft':return draftMessage(reply)
    case 'people':return peopleMessage(reply)
    case 'added': {
      const who=text(reply.who,60)
      return {text:'<b>Added</b>\n'+card(['<b>'+html(title??'')+'</b>',html(who?who+' can see it in their tasks now.':'It is in your tasks now.')]),
        ...(link?{picture:telegramPicture(link,'clear')}:{}),
        keyboard:link&&typeof reply.path==='string'&&route.test(reply.path)?[[{text:'Open task',url:url(link,reply.path),style:'danger'}]]:[]}
    }
    default:return null
  }
}

function safeUrl(value:unknown):string|null {
  if(typeof value!=='string'||value.length>1000)return null
  try {
    const parsed=new URL(value)
    return parsed.protocol==='https:'&&parsed.hostname.includes('.')&&!parsed.username&&!parsed.password?parsed.href:null
  } catch {return null}
}

function linksMessage(link:TelegramLink|null,reply:Fields):TelegramMessage {
  const units=list(reply.units,8).map(unit=>({name:text(unit.name,60)??'Your committee',links:list(unit.links,8).flatMap(entry=>{
    const label=text(entry.title,60),href=safeUrl(entry.url)
    return label&&href?[{label,href}]:[]
  })})).filter((unit,_,all)=>unit.links.length||all.length===1)
  const files:TelegramKeyboard=link?[[{text:'Open Files and links',url:url(link,'files'),style:'danger'}]]:[]
  const picture=link?{picture:telegramPicture(link,'links')}:{}
  const total=units.reduce((sum,unit)=>sum+unit.links.length,0)
  if(!total)return {text:'<b>There are no links yet</b>\n'+
    note('Your committee\'s head hasn\'t added any folders or trackers in Files and links yet.'),keyboard:files,...picture}
  // Several committees: one card each, with the links inside it, because a long wall of buttons is hard to scan.
  if(units.length>1)return {text:'<b>Your committees\' links</b>\n'+units.map(unit=>
    card(['<b>'+html(unit.name)+'</b>',...unit.links.map(entry=>'<a href="'+html(entry.href)+'">'+html(entry.label)+'</a>')])).join('\n'),keyboard:files,...picture}
  // One committee: a button each, and two short names share a row.
  const keyboard:TelegramKeyboard=[]
  for(const entry of units[0].links) {
    const row=keyboard.at(-1),button={text:entry.label,url:entry.href}
    if(row&&row.length===1&&row[0].text.length<=16&&entry.label.length<=16)row.push(button);else keyboard.push([button])
  }
  return {text:'<b>'+html(units[0].name)+' links</b>\n'+note(total===1?'Your committee has one saved link, and the button below opens it.'
    :'Your committee has '+total+' saved links. Tap one to open it.'),keyboard:[...keyboard,...files],...picture}
}

// The reply to /today, /week, /links, /add, /cancel and plain text. Null: the caller sends the help.
export function telegramCommandMessage(link:TelegramLink|null,reply:Fields|null,now?:Date):TelegramMessage|null {
  switch(reply?.result) {
    case 'today':
    case 'week': {
      const today=reply.result==='today',ok=count(reply.ok),total=count(reply.total)
      const items=Array.isArray(reply.items)?parseTelegramItems(reply.items.slice(0,MAX_ITEMS)):[]
      const review:TelegramKeyboard=ok&&link?[[{text:'See what needs my OK',url:url(link,'approve')}]]:[]
      const waiting=ok?'\n'+(ok===1?'<b>1</b> more thing is waiting for your OK.':'<b>'+ok+'</b> more things are waiting for your OK.'):''
      const other:TelegramKeyboard=[[today?{text:'See this week',callback_data:'c:week'}:{text:'See today',callback_data:'c:today'},
        ...(link?[{text:'Open My tasks',url:url(link,'tasks'),style:'danger' as const}]:[])]]
      if(!link||!items.length)return {text:(today
        ?'<b>Nothing is due today or tomorrow</b>\n'+note('You are all clear for now. The next seven days may still have something for you.')
        :'<b>Nothing is due in the next seven days</b>\n'+note('If you have something in mind, you can add it with /add and a day.'))+waiting,
      keyboard:[...review,...other],...(link?{picture:telegramPicture(link,'clear')}:{})}
      const message=telegramItemsMessage(link,{title:'You have '+things(total)+(today?' for today and tomorrow':' due in the next seven days')},items,{now,picture:today?'due':'week'})
      const more=total>items.length?'\nThese are the first '+items.length+', and the rest are in My tasks.':''
      return {text:message.text+more+waiting,picture:message.picture,keyboard:[...message.keyboard,...review,...other]}
    }
    case 'links':return linksMessage(link,reply)
    case 'ask_title':return {text:'<b>What needs to be done?</b>\n'+note('Type the task here, and add a day at the end if it has one.')+'\nFor example: <i>Call the caterer Friday</i>',keyboard:[]}
    case 'draft':return draftMessage(reply)
    case 'people':return peopleMessage(reply)
    case 'stuck':return {text:'<b>Marked as stuck</b>\n'+card(['<b>'+html(text(reply.title,120)??'Private task')+'</b>','The people who lead this work have been told.']),keyboard:[]}
    case 'cancelled':return {text:'<b>Cancelled</b>\n'+note('Nothing was changed.'),keyboard:[]}
    case 'not_connected':return {text:REPLY.connectFirst,keyboard:[]}
    case 'failed':return {text:FAILED,keyboard:[]}
    default:return null
  }
}

// Monday summary for heads (their committees) and PMs (every committee). Null when there is nothing to act on.
export function telegramWeekMessage(link:TelegramLink,value:unknown):TelegramMessage|null {
  const summary=value&&typeof value==='object'&&!Array.isArray(value)?value as Fields:{}
  const due=count(summary.due),late=count(summary.late),unassigned=count(summary.unassigned),ok=count(summary.ok)
  if(!(due+late+unassigned+ok))return null
  const all=summary.scope==='all',lateTitle=late===1?text(summary.lateTitle,120):null
  const lines=[
    due?(due===1?'<b>1</b> task is due.':'<b>'+due+'</b> tasks are due.'):null,
    late?(late===1?'<b>1</b> task is late'+(lateTitle?': <b>'+html(lateTitle)+'</b>':'.'):'<b>'+late+'</b> tasks are late.'):null,
    unassigned?(unassigned===1?'<b>1</b> task has no person yet.':'<b>'+unassigned+'</b> tasks have no person yet.'):null,
    ok?(ok===1?'<b>1</b> thing needs your OK.':'<b>'+ok+'</b> things need your OK.'):null,
  ].filter((line):line is string=>!!line)
  return {text:'<b>'+html(all?'All committees this week':(text(summary.name,100)??'Your committee')+' this week')+'</b>\n'+card(lines),
    picture:telegramPicture(link,'week'),
    keyboard:[...(ok?[[{text:'See what needs my OK',url:url(link,'approve')}]]:[]),
      [{text:all?'Open all committees':'Open the committee',url:url(link,all?'committees':'committee'),style:'danger'}]]}
}
