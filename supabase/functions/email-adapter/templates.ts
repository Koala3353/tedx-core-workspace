import { htmlPart,LICENSE_LINE,SIGNATURE,type ArtName,type Detail,type EmailLayout } from './layout.ts'
import { workspaceOrigin,type Mail } from './provider.ts'

// Per-kind reminder copy. Content comes from the email_digest_dispatch 'prepare' result, which the
// database computes from live state at send time; anything unexpected is refused (null), never guessed.
// Each kind has a plain-text body and an HTML body built from the shared layout (layout.ts).
export const reminderTypes=['task_due_soon','task_overdue','deliverable_due_soon','deliverable_overdue',
  'approval_waiting','announcement_unacknowledged','event_countdown','digest','welcome','nudge_sign_in','nudge_install',
  'nudge_tutorial','nudge_reminders','nudge_telegram','weekly_digest','work_assigned','portal_update','daily_summary','heads_monday','test'] as const
export type ReminderType=typeof reminderTypes[number]

const CONTROL=new RegExp('[\\x00-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']+','g')
const ELLIPSIS=String.fromCharCode(0x2026)
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const route=new RegExp('^(?:(?:tasks|deliverables|announcements)/'+uuid+'|(?:reviews|finance/reviews|publicity)/'+uuid+'/'+uuid+')?$')
// portal_update (migration 20261208120000) links to any workspace page, optionally with one view.
const updateRoute=/^[a-z0-9][a-z0-9/_-]{0,180}(?:\?view=[a-z-]{1,30}|\?month=\d{4}-\d{2}(?:&event=[0-9a-f-]{36})?)?$/
// Rows inside the summaries link to one task or deliverable, and the heads' summary to the committee pages.
const workRoute=new RegExp('^(?:tasks|deliverables)/'+uuid+'$')

export type WorkspaceLink={origin:string;basePath:string}

export function workspaceLink(origin:string,basePath='/'):WorkspaceLink {
  if(!/^\/(?:[A-Za-z0-9._-]+\/)*$/.test(basePath))throw Error('Invalid email workspace base path')
  return {origin:workspaceOrigin(origin),basePath}
}

function clean(value:unknown,limit:number):string|null {
  if(typeof value!=='string')return null
  const text=value.replace(CONTROL,' ').replace(/\s+/g,' ').trim()
  if(!text)return null
  return text.length>limit?text.slice(0,limit-1).trimEnd()+ELLIPSIS:text
}

function day(value:unknown):string|null {
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null
  const date=new Date(value+'T12:00:00+08:00')
  if(Number.isNaN(date.getTime()))return null
  return date.toLocaleDateString('en-GB',{timeZone:'Asia/Manila',weekday:'short',month:'short',day:'numeric',year:'numeric'})
}

function count(value:unknown,min:number,max:number):number|null {
  return typeof value==='number'&&Number.isInteger(value)&&value>=min&&value<=max?value:null
}

const art:Record<ReminderType,ArtName>={task_due_soon:'due',deliverable_due_soon:'due',task_overdue:'late',deliverable_overdue:'late',
  approval_waiting:'review',announcement_unacknowledged:'news',event_countdown:'event',digest:'bell',welcome:'welcome',nudge_sign_in:'welcome',
  nudge_install:'phone',nudge_tutorial:'event',nudge_reminders:'bell',nudge_telegram:'telegram',weekly_digest:'week',work_assigned:'assigned',portal_update:'update',
  daily_summary:'bell',heads_monday:'week',test:'bell'}

// Why the person got it, in the footer of every email. The link beside it opens the exact setting.
const ROSTER='You got this because you are on the TEDxAteneodeManilaU core team.'
const reasons:Record<ReminderType,string>={
  task_due_soon:'You got this because the task is yours and emails about deadlines are on.',
  task_overdue:'You got this because the task is yours and emails about deadlines are on.',
  deliverable_due_soon:'You got this because the deliverable is yours and emails about deadlines are on.',
  deliverable_overdue:'You got this because the deliverable is yours and emails about deadlines are on.',
  approval_waiting:'You got this because you are the one who answers this request.',
  announcement_unacknowledged:'You got this because the announcement asks everyone to confirm.',
  event_countdown:'You got this because emails about announcements are on.',
  digest:'You got this because workspace emails are on.',
  weekly_digest:'You got this because the Monday summary is on.',
  heads_monday:'You got this because you lead a committee and the Monday summary is on.',
  daily_summary:'You got this because the morning summary is on.',
  work_assigned:'You got this because emails about new work are on.',
  portal_update:'You got this because emails about this topic are on.',
  test:'You got this because you pressed Send me a test email.',
  welcome:ROSTER,nudge_sign_in:ROSTER,nudge_install:ROSTER,nudge_tutorial:ROSTER,nudge_reminders:ROSTER,nudge_telegram:ROSTER}
// The same, for one kind of update.
const updateReasons:[RegExp,string][]=[
  [/^(?:mention|comment)$/,'You got this because emails about comments and mentions are on.'],
  [/^(?:task|deliverable)\.(?:approved|accepted|sent_back|time_agreed|time_refused)$/,'You got this because the work is yours and emails about answers are on.'],
  [/^(?:review\.|task\.more_time$|task\.stuck$|deliverable\.review$)/,'You got this because you decide on this work.'],
  [/^task\.helping$/,'You got this because you help with this task and emails about those are on.'],
  [/^task\.shared$/,'You got this because you were added to this task.'],
  [/^calendar\./,'You got this because emails about meetings and events are on.'],
  [/^team\./,'You got this because it is about your own role.'],
  [/^(?:request|agreement|handoff\..+)$/,'You got this because emails about requests and handovers are on.'],
  [/^feature\./,'You got this because you sent this report or idea.'],
  [/^developer\./,'You got this because you are one of the portal developers.'],
  [/^announcement$/,'You got this because emails about announcements are on.'],
]
const MANAGE='Choose which emails you get'

type Html=Omit<EmailLayout,'subject'|'reason'|'manage'|'button'>&{button:string}
type Compose=(type:ReminderType,subject:string,lines:string[],link:string,html:Html,reason?:string)=>Mail

// The text body is lines, link, signature, footer; the HTML body puts the link behind one button.
const composer=(base:WorkspaceLink):Compose=>(type,subject,lines,link,html,reason=reasons[type])=>{
  const manage={label:MANAGE,href:base.origin+base.basePath+'account#alerts'}
  const text=[...lines,'',html.button+': '+link,'',SIGNATURE,'',reason,manage.label+': '+manage.href,LICENSE_LINE].join('\n')
  return {type,subject,text,...htmlPart({art:art[type],...html,subject,reason,manage,button:{label:html.button,href:link}})}
}

// The button names the exact item it opens (same wording as the Telegram bot).
function updateButton(path:string,event:string):string {
  if(/^(?:reviews|finance\/reviews)\//.test(path))return 'Review request'
  if(/^(?:requests|finance|publicity)\//.test(path))return 'Open request'
  if(/^(?:developer\/requests|feature-requests)\//.test(path))return event==='feature.reply'?'Read the reply':'Open ticket'
  if(/^developer(?:\?|$)/.test(path))return 'Open errors'
  if(/^tasks\//.test(path))return event==='review.waiting'?'Review task':event==='task.more_time'?'Answer in the workspace':'Open task'
  if(/^deliverables\//.test(path))return 'Open deliverable'
  if(/^announcements\//.test(path))return 'Read announcement'
  if(/^calendar/.test(path))return 'Open calendar'
  if(path==='committee')return 'Open your committee'
  if(/^working-together\/handoffs\//.test(path))return 'Open handover'
  if(/^working-together\//.test(path))return 'Open agreement'
  return 'Open in the workspace'
}

// The words above the heading, the picture and the sentence after the item, for one kind of update.
type UpdateLook={label:string;art?:ArtName;accent?:boolean;after?:string}
const updateLooks:[RegExp,UpdateLook][]=[
  [/^(?:task|deliverable)\.(?:approved|accepted)$/,{label:'Approved',art:'review',after:'There is nothing else you need to do for this one. Thank you for getting it done.'}],
  [/^(?:task|deliverable)\.sent_back$/,{label:'Changes needed',art:'review',accent:true,after:'After you\'ve made the changes, send it for review again.'}],
  [/^review\.|^deliverable\.review$/,{label:'Waiting for your OK',art:'review',accent:true,after:'You can approve it or send it back with a note.'}],
  [/^task\.more_time$/,{label:'Waiting for your answer',art:'due',accent:true,after:'The old date stays until you agree to the new one.'}],
  [/^task\.time_agreed$/,{label:'More time',art:'due',after:'The new date is already saved on the task.'}],
  [/^task\.time_refused$/,{label:'More time',art:'due',after:'If you still cannot make it, talk to your head about what can move.'}],
  [/^task\.stuck$/,{label:'Needs help',art:'late',accent:true,after:'A short comment on the task is often enough to get it moving again.'}],
  [/^task\.(?:helping|shared)$/,{label:'A task you help with',art:'assigned'}],
  [/^mention$/,{label:'Mention'}],[/^comment$/,{label:'Comment'}],
  [/^calendar\.(?:moved|cancelled)$/,{label:'Calendar change',art:'week',accent:true}],
  [/^calendar\.tomorrow$/,{label:'Tomorrow',art:'week'}],
  [/^team\./,{label:'Your role',art:'welcome',after:'Your committee page shows the people you work with, its tasks and its files.'}],
  [/^(?:handoff\.|agreement$)/,{label:'Working together',art:'assigned'}],
  [/^request$/,{label:'Request',art:'review'}],
  [/^announcement$/,{label:'Announcement',art:'news'}],
  [/^feature\./,{label:'Your report or idea'}],[/^developer\./,{label:'Developer inbox'}],
]

const plural=(n:number,one:string,many:string)=>n+' '+(n===1?one:many)
const records=(value:unknown,limit:number):Record<string,unknown>[]=>Array.isArray(value)
  ?value.slice(0,limit).filter((x):x is Record<string,unknown>=>!!x&&typeof x==='object'&&!Array.isArray(x)):[]

// Work rows of the summaries: title, when it was due, link.
function workRows(base:WorkspaceLink,value:unknown,today:string,limit:number) {
  return records(value,limit).flatMap(x=>{
    const title=clean(x.title,120),due=day(x.due)
    if(!title||!due||typeof x.path!=='string'||!workRoute.test(x.path))return []
    const left=Math.round((Date.parse(x.due as string)-Date.parse(today))/86400000)
    return [{title,flag:left<0,href:base.origin+base.basePath+x.path,
      note:left===0?'Due today':left===1?'Due tomorrow':left<0?(left===-1?'1 day late':-left+' days late')+', was due '+due:'Due '+due}]
  })
}

export function reminderMail(base:WorkspaceLink,content:unknown):Mail|null {
  if(!content||typeof content!=='object'||Array.isArray(content))return null
  const c=content as Record<string,unknown>
  const type=c.type
  if(typeof type!=='string'||!(reminderTypes as readonly string[]).includes(type)||typeof c.path!=='string')return null
  if(type==='test'?c.path!=='account#alerts':type==='heads_monday'?!/^committees?$/.test(c.path):!(type==='portal_update'?updateRoute:route).test(c.path))return null
  const compose=composer(base)
  const link=base.origin+base.basePath+c.path
  const kind=type.startsWith('deliverable')?'deliverable':'task'
  const noun=kind==='deliverable'?'Deliverable':'Task'
  const open=kind==='deliverable'?'Open deliverable':'Open task'
  switch(type as ReminderType) {
    case 'task_due_soon':
    case 'deliverable_due_soon': {
      const title=clean(c.title,160),due=day(c.dueOn),left=count(c.daysLeft,0,2)
      if(!title||!due||left===null||left===1)return null
      const when=left===0?'today':'in 2 days',help='If it\'s on track, you don\'t need to do anything else. If something is in the way, open it and say you\'re stuck. Your head can only help when they know.'
      return compose(type as ReminderType,(left===0?'Due today: ':'Due in 2 days: ')+clean(title,80),
        [`Your ${kind} "${title}" is due ${when} (${due}).`,help],link,
        {preheader:`"${clean(title,80)}" is due ${when}, ${due}.`,eyebrow:{label:noun,...(left===0?{tone:'accent' as const}:{})},heading:left===0?'Due today':'Due in 2 days',
          body:[],detail:{kind:'item',title,note:`Your ${kind}, due ${when}`,due:c.dueOn as string},after:[help],button:open})
    }
    case 'task_overdue':
    case 'deliverable_overdue': {
      const title=clean(c.title,160),due=day(c.dueOn),left=count(c.daysLeft,-60,-1)
      if(!title||!due||left===null)return null
      const help='If it is already finished, mark it done and these reminders stop. If you need longer, you can ask your head for more time from the same page.'
      return compose(type as ReminderType,'Overdue: '+clean(title,80),
        [`Your ${kind} "${title}" was due on ${due} and is still open.`,help],link,
        {preheader:`"${clean(title,80)}" was due ${due} and is still open.`,eyebrow:{label:left===-1?'1 day late':`${-left} days late`,tone:'accent'},heading:`This ${kind} is overdue`,
          body:[],detail:{kind:'item',title,note:`Was due ${left===-1?'yesterday':`${-left} days ago`} and is still open`,due:c.dueOn as string},after:[help],button:open})
    }
    case 'work_assigned': {
      // New task or deliverable for this member (migration 20261130210000_email_work_assigned).
      const what=c.kind==='deliverable'?'deliverable':c.kind==='task'?'task':null
      const title=clean(c.title,160)
      const due=c.dueOn===null||c.dueOn===undefined?null:day(c.dueOn)
      if(!what||!title||(c.dueOn!==null&&c.dueOn!==undefined&&!due))return null
      return compose(type as ReminderType,`New ${what} for you: `+clean(title,80),
        [`You have a new ${what}: "${title}".`,...(due?[`It is due ${due}.`]:[]),'The page has the details and any steps to follow.'],link,
        {preheader:due?`"${clean(title,80)}" is due ${due}.`:`"${clean(title,80)}" is now yours.`,
          eyebrow:{label:'Assigned to you'},heading:`You have a new ${what}`,body:[],
          detail:{kind:'item',title,note:due?`Due ${due}`:'There is no due date yet',...(due?{due:c.dueOn as string}:{})},
          after:['The page has the details and any steps to follow.'],button:what==='deliverable'?'Open deliverable':'Open task'})
    }
    case 'portal_update': {
      // Every other workspace update (app_private.notification_detail, migrations 20261208180000 and 20261227100000).
      // Says what happened, about which item, who and when, with the note or reply, and a button to the exact item.
      const headline=clean(c.headline,120),title=clean(c.title,300),quote=clean(c.excerpt,200)
      if(!headline)return null
      const event=typeof c.event==='string'?c.event:'',path=c.path as string
      const look=updateLooks.find(([pattern])=>pattern.test(event))?.[1]??{label:'Update'}
      const who=clean(c.who,60),committee=clean(c.committee,60),code=clean(c.code,40),status=clean(c.status,40)
      const due=typeof c.due==='string'?day(c.due):null,asked=typeof c.dueAsked==='string'?day(c.dueAsked):null
      const work=/^(?:tasks|deliverables)\//.test(path)
      const facts:[string,string][]=[]
      if(who&&!headline.startsWith(who))facts.push([event.startsWith('handoff.')?'With':'From',who])
      if(committee&&!work)facts.push(['Committee',committee])
      if(code)facts.push(['Request',code])
      // Work that is approved, sent back or commented on says its status in the headline already.
      if(status&&!work&&!headline.toLowerCase().includes(status.toLowerCase()))facts.push(['Status',status])
      if(asked) {if(due)facts.push(['Due now',due]);facts.push(['Date asked for',asked])}
      else if(due&&!work)facts.push(['Due',due])
      const showDue=work&&due&&!asked
      const sentence=/^(?:calendar|team)\./.test(event)
      const item:Detail|null=title&&work?{kind:'item',title,note:committee??(path.startsWith('deliverables/')?'Deliverable':'Task'),...(showDue?{due:c.due as string}:{})}:null
      const lines=[title?sentence?`${headline}. ${title}.`:`${headline}: "${title}".`:headline+'.',...(showDue?['Due: '+due]:[]),...facts.map(([k,v])=>`${k}: ${v}`),
        ...(quote?['',`"${quote}"`]:[]),...(look.after?['',look.after]:[])]
      return compose(type as ReminderType,title?headline+': '+clean(title,80):headline,lines,link,
        {preheader:quote?`"${clean(quote,90)}"`:title?clean(title,120) as string:'Open it in the workspace to see the details.',
          eyebrow:{label:look.label,...(look.accent?{tone:'accent' as const}:{})},heading:headline,
          body:title?item?[]:[sentence?title+'.':[{strong:title}]]:['The details are in the workspace.'],
          detail:[...(item?[item]:[]),...(quote?[{kind:'quote',text:quote} as Detail]:[]),...(facts.length?[{kind:'facts',rows:facts} as Detail]:[])],
          ...(look.after?{after:[look.after]}:{}),...(look.art?{art:look.art}:{}),button:updateButton(path,event)},
        updateReasons.find(([pattern])=>pattern.test(event))?.[1])
    }
    case 'approval_waiting': {
      const body='It has been with you for over a day, and the person who sent it cannot move on until you answer. You can approve it, decline it or ask for changes.'
      return compose(type as ReminderType,'A request is waiting for your review',['A request is waiting for your review.',body],link,
        {preheader:'It has been with you for over a day.',eyebrow:{label:'Waiting for you',tone:'accent'},heading:'A request is waiting for your review',body:[body],button:'Review request'})
    }
    case 'announcement_unacknowledged': {
      const title=clean(c.title,160)
      if(!title)return null
      return compose(type as ReminderType,"Please confirm you've read: "+clean(title,80),
        [`The announcement "${title}" asks everyone to confirm they have read it, and yours is still missing.`,'You can confirm at the bottom of the announcement.'],link,
        {preheader:`"${clean(title,80)}" is waiting for your confirmation.`,eyebrow:{label:'Announcement'},heading:"Please confirm you've read this",
          body:[['The announcement ',{strong:title},' asks everyone to confirm they have read it, and yours is still missing.'],'You can confirm at the bottom of the announcement.'],button:'Read announcement'})
    }
    case 'event_countdown': {
      const left=count(c.daysLeft,1,30),date=day(c.eventDate)
      if(left===null||![30,14,7,1].includes(left)||!date)return null
      const heading=left===1?'Event day is tomorrow':`${left} days to event day`
      const after=left===1?'Thank you for everything you have put in. Before you head out, check the workspace for last-minute updates.':'This is a good time to look at what is still open on your list.'
      return compose(type as ReminderType,heading,[`${heading}. It is on ${date}.`,after],link,
        {preheader:`Event day is ${date}.`,eyebrow:{label:date,...(left===1?{tone:'accent' as const}:{})},heading,body:[],
          detail:{kind:'stats',tiles:[{value:String(left),label:left===1?'day to go':'days to go'}]},after:[after],button:'Open the workspace'})
    }
    case 'digest':
      return compose(type as ReminderType,'You have workspace updates',['New updates are waiting for you in the workspace.'],link,
        {preheader:'New updates are waiting for you.',eyebrow:{label:'Notifications'},heading:'You have workspace updates',body:['New updates are waiting for you in the workspace.'],button:'Open the workspace'})
    case 'test':
      return compose(type as ReminderType,'Your workspace emails are working',['This is the test email you asked for. If you can read it, your email alerts work.','You can change what you get, and when, in your alert settings.'],link,
        {preheader:'This is the test email you asked for.',eyebrow:{label:'Test email'},heading:'Your emails are working',
          body:['This is the test email you asked for. If you can read it, your email alerts work. You can change what you get, and when, in your alert settings.'],
          after:['If it landed in spam or promotions, move it to your inbox so the next ones arrive where you will see them.'],button:'Open alert settings'})
    case 'welcome':
      return compose(type as ReminderType,'Welcome to the TEDxAteneodeManilaU core workspace',
        ['You have been added to the TEDxAteneodeManilaU core workspace, where the team keeps its tasks, dates, files and announcements.',
          'Sign in with your school Google account, and a short setup will show you around.','If your phone offers to install it, say yes. It then opens like any other app.'],link,
        {preheader:'Sign in with your school Google account to get started.',eyebrow:{label:'Core team'},heading:'Welcome to the core workspace',
          body:['This is where the team keeps its tasks, dates, files and announcements.'],
          detail:{kind:'steps',items:['Sign in with your school Google account.','Follow the short setup, which shows you around.','If your phone offers to install it, say yes. It then opens like any other app.']},button:'Sign in'})
    case 'nudge_sign_in':
      return compose(type as ReminderType,'Your team is already in the core workspace',
        ['Your team is already working in the TEDxAteneodeManilaU core workspace, and your place in it is ready.','Sign in with your school Google account to see your tasks and announcements.'],link,
        {preheader:'Your place in it is ready.',eyebrow:{label:'Getting set up'},heading:'Your team is already in the workspace',
          body:['Your place in it is ready. Sign in with your school Google account to see your tasks and announcements.'],button:'Sign in'})
    case 'nudge_install':
      return compose(type as ReminderType,'Add the workspace to your home screen',
        ['Open the workspace on your phone and choose Install. On an iPhone, choose Share and then Add to Home Screen.','After that, you can open your tasks and announcements from your home screen.'],link,
        {preheader:'Open your tasks and announcements from your home screen.',eyebrow:{label:'Getting set up'},heading:'Add the workspace to your home screen',
          body:['After this, you can open your tasks and announcements from your home screen.'],
          detail:{kind:'steps',items:['Open the workspace on your phone.','Choose Install. On an iPhone, choose Share and then Add to Home Screen.','Open it from your home screen, like any other app.']},button:'Open the workspace'})
    case 'nudge_tutorial':
      return compose(type as ReminderType,'Take the 2-minute workspace tour',
        ['The tour takes about two minutes and shows where to find your tasks, deadlines and announcements.','It starts on its own the first time you open the workspace.'],link,
        {preheader:'See where to find your tasks, deadlines and announcements.',eyebrow:{label:'Getting set up'},heading:'Take the 2-minute workspace tour',
          body:['It shows where to find your tasks, deadlines and announcements. It starts on its own the first time you open the workspace.'],button:'Start the tour'})
    case 'nudge_reminders':
      return compose(type as ReminderType,'Turn on workspace reminders',
        ['If you turn on email or Telegram reminders, you will hear about a deadline before it passes.','You choose what you get, and you can switch it off in Settings.'],link,
        {preheader:'Hear about a deadline before it passes.',eyebrow:{label:'Getting set up'},heading:'Turn on workspace reminders',
          body:['If you turn on email or Telegram reminders, you will hear about a deadline before it passes. You choose what you get, and you can switch it off in Settings.'],button:'Open the workspace'})
    case 'nudge_telegram':
      return compose(type as ReminderType,'Get your deadlines in Telegram',
        ['With Telegram connected, you get a message the day before something is due and when someone needs your OK.',
          'It takes three taps: open the workspace, choose Connect Telegram, and then press Start in Telegram.'],link,
        {preheader:'A message the day before something is due.',eyebrow:{label:'Getting set up'},heading:'Get your deadlines in Telegram',
          body:['You then get a message the day before something is due and when someone needs your OK.'],
          detail:{kind:'steps',items:['Open the workspace with the button below.','Choose Connect Telegram. Telegram then opens on its own.','Press Start in the chat to finish.']},button:'Connect Telegram'})
    case 'weekly_digest': {
      const due=count(c.dueThisWeek,0,10000),late=count(c.overdue,0,10000),meetings=count(c.meetings,0,10000)
      if(due===null||late===null||meetings===null)return null
      const committee=clean(c.committee,80),pct=count(c.onTrackPct,0,100)
      const after=late?'Start with what is late. If you cannot finish something, ask for more time on it.':'Nothing of yours is late, which is a good way to start the week.'
      return compose(type as ReminderType,late>0?`Your week ahead (${late} overdue)`:'Your week ahead',
        ['Here is your week in the workspace:','- Due this week: '+plural(due,'item','items'),'- Overdue: '+plural(late,'item','items'),'- Meetings this week: '+meetings,
          ...(committee&&pct!==null?[`- ${committee} on track: ${pct}%`]:[]),'',after],link,
        {preheader:`${plural(due,'item','items')} due this week, ${late} overdue, ${plural(meetings,'meeting','meetings')}.`,
          eyebrow:{label:'Monday summary'},heading:'Your week ahead',body:[],detail:{kind:'stats',tiles:[{value:String(due),label:'due this week'},{value:String(late),label:'overdue',flag:late>0},{value:String(meetings),label:meetings===1?'meeting':'meetings'}],
            ...(committee&&pct!==null?{bar:{label:committee,pct}}:{})},after:[after],button:'Plan your week'})
    }
    case 'daily_summary': {
      const date=day(c.date),late=count(c.late,0,10000),due=count(c.due,0,10000),more=count(c.more,0,10000)??0
      if(!date||late===null||due===null)return null
      const work=workRows(base,c.work,c.date as string,5),togo=count(c.daysToEvent,1,30)
      const events=records(c.events,3).flatMap(x=>{const title=clean(x.title,120),when=clean(x.when,40);return title&&when?[{title,note:when}]:[]})
      const updates=records(c.updates,6).flatMap(x=>{
        const headline=clean(x.headline,120),title=clean(x.title,120)
        if(!headline||typeof x.path!=='string'||!updateRoute.test(x.path))return []
        return [{title:headline,...(title?{note:title}:{}),href:base.origin+base.basePath+x.path}]
      })
      if(!work.length&&!events.length&&!updates.length&&togo===null)return null
      const all=updates.length+more
      const facts=[late?plural(late,'thing is late','things are late'):null,due?due+(due===1?' is due today':' are due today'):null].filter((x):x is string=>!!x)
      const said=facts.length?(late?'':due===1?'1 thing is due today':due+' things are due today')||facts.join(' and '):'nothing of yours is due today'
      const intro=said.charAt(0).toUpperCase()+said.slice(1)+'.'+(all?` There ${all===1?'is':'are'} ${plural(all,'update','updates')} since yesterday.`:'')+(togo?` Event day is ${togo===1?'tomorrow':`in ${togo} days`}.`:'')
      const lists:Detail[]=[...(work.length?[{kind:'list',title:'Your work',rows:work} as Detail]:[]),...(events.length?[{kind:'list',title:'On the calendar today',rows:events} as Detail]:[]),
        ...(updates.length?[{kind:'list',title:'Since yesterday',rows:updates,...(more?{more:plural(more,'more update is','more updates are')+' in your notifications.'}:{})} as Detail]:[])]
      const rows=(title:string,list:{title:string;note?:string}[])=>list.length?['',title,...list.map(x=>'- '+x.title+(x.note?' ('+x.note+')':''))]:[]
      return compose(type as ReminderType,late?`Your day, with ${late} late`:due?`Your day, with ${due} due today`:'Your day',
        [`Your day, ${date}`,intro,...rows('Your work',work),...rows('On the calendar today',events),...rows('Since yesterday',updates),...(more?['- and '+more+' more']:[])],link,
        {preheader:intro,eyebrow:{label:date},heading:'Your day',body:[intro],detail:lists,button:'Open Today'})
    }
    case 'heads_monday': {
      const n=(value:unknown)=>count(value,0,100000)??0
      const due=n(c.due),late=n(c.late),undated=n(c.undated),unassigned=n(c.unassigned),ok=n(c.ok),done=n(c.done),all=c.scope==='all',name=clean(c.name,100)
      if(!(due+late+undated+unassigned+ok))return null
      const work=day(c.date)?workRows(base,c.lateWork,c.date as string,4).filter(x=>x.flag):[]
      const gaps:[string,string][]=[]
      if(unassigned)gaps.push(['Nobody assigned',String(unassigned)])
      if(undated)gaps.push(['No due date',String(undated)])
      if(ok)gaps.push(['Waiting for your OK',String(ok)])
      if(done)gaps.push(['Finished in the last week',String(done)])
      const mineDue=n(c.mineDue),mineLate=n(c.mineLate),meetings=n(c.meetings)
      if(mineDue+mineLate)gaps.push(['Your own work',[mineDue?mineDue+' due':null,mineLate?mineLate+' late':null].filter(Boolean).join(', ')])
      if(meetings)gaps.push(['Meetings this week',String(meetings)])
      // The OK count already has its own tile.
      const facts=gaps.filter(([k])=>k!=='Waiting for your OK')
      const committees=all?records(c.committees,8).flatMap(x=>{
        const label=clean(x.name,60),l=n(x.late),d=n(x.due)
        return label&&l+d?[{title:label,note:[l?l+' late':null,d?d+' due this week':null].filter(Boolean).join(', '),flag:l>0}]:[]
      }):[]
      const heading=all?'All committees this week':(name??'Your committee')+' this week'
      const after=late?'A quick message to whoever has a late task is usually the fastest way to move it.':unassigned+undated?'If every task has a person and a date now, you will have less to chase later.':'Nothing is late, which is a good way to start the week.'
      const lines=[heading,'- Due this week: '+due,'- Late: '+late,...gaps.map(([k,v])=>`- ${k}: ${v}`),...(work.length?['','Late the longest',...work.map(x=>`- ${x.title} (${x.note})`)]:[]),
        ...(committees.length?['','By committee',...committees.map(x=>`- ${x.title}: ${x.note}`)]:[]),'',after]
      return compose(type as ReminderType,late?`${heading} (${late} late)`:heading,lines,link,
        {preheader:`${due} due, ${late} late${unassigned?`, ${unassigned} with nobody assigned`:''}.`,eyebrow:{label:'Monday plan'},heading,body:[],
          detail:[{kind:'stats',tiles:[{value:String(due),label:'due this week'},{value:String(late),label:'late',flag:late>0},...(ok?[{value:String(ok),label:'need your OK'}]:[])]},
            ...(facts.length?[{kind:'facts',rows:facts} as Detail]:[]),
            ...(work.length?[{kind:'list',title:'Late the longest',rows:work} as Detail]:[]),...(committees.length?[{kind:'list',title:'By committee',rows:committees} as Detail]:[])],
          after:[after],button:all?'Open all committees':'Open your committee'},
        all?'You got this because you help run the whole team and the Monday summary is on.':undefined)
    }
  }
  return null
}
