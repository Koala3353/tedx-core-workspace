import { htmlPart,LICENSE_LINE,SIGNATURE,type ArtName,type Detail,type EmailLayout } from './layout.ts'
import { workspaceOrigin,type Mail } from './provider.ts'

// Per-kind reminder copy. Content comes from the email_digest_dispatch 'prepare' result, which the
// database computes from live state at send time; anything unexpected is refused (null), never guessed.
// Each kind has a plain-text body and an HTML body built from the shared layout (layout.ts).
export const reminderTypes=['task_due_soon','task_overdue','deliverable_due_soon','deliverable_overdue',
  'approval_waiting','announcement_unacknowledged','event_countdown','digest','welcome','nudge_sign_in','nudge_install',
  'nudge_tutorial','nudge_reminders','nudge_telegram','weekly_digest','work_assigned','portal_update'] as const
export type ReminderType=typeof reminderTypes[number]

const CONTROL=new RegExp('[\\x00-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']+','g')
const ELLIPSIS=String.fromCharCode(0x2026)
const FOOTER='You are getting this because email reminders are on in your workspace notification settings.'
// Welcome and nudge emails are sent without the reminder opt-in, so they say why they arrived instead.
const ROSTER_FOOTER='You are getting this because you were added to the TEDxAteneodeManilaU core team roster.'
const uuid='[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}'
const route=new RegExp('^(?:(?:tasks|deliverables|announcements)/'+uuid+'|(?:reviews|finance/reviews|publicity)/'+uuid+'/'+uuid+')?$')
// portal_update (migration 20261208120000) links to any workspace page, optionally with one view.
const updateRoute=/^[a-z0-9][a-z0-9/_-]{0,180}(?:\?view=[a-z-]{1,30})?$/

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
  nudge_install:'phone',nudge_tutorial:'event',nudge_reminders:'bell',nudge_telegram:'telegram',weekly_digest:'week',work_assigned:'assigned',portal_update:'update'}
type Html=Omit<EmailLayout,'subject'|'reason'|'button'>&{button:string}

// The text body is lines, link, signature, footer; the HTML body puts the link behind one button.
function compose(type:ReminderType,subject:string,lines:string[],link:string,html:Html,footer=FOOTER,afterLink:string[]=[]):Mail {
  const text=[...lines,'',link,...afterLink,'',SIGNATURE,'',footer,LICENSE_LINE].join('\n')
  return {type,subject,text,...htmlPart({art:art[type],...html,subject,reason:footer,button:{label:html.button,href:link}})}
}

// The button names the exact item it opens (same wording as the Telegram bot).
function updateButton(path:string,headline:string):string {
  if(/^(?:reviews|finance\/reviews)\//.test(path))return 'Review'
  if(/^(?:requests|finance|publicity)\//.test(path))return 'Open request'
  if(/^(?:developer\/requests|feature-requests)\//.test(path))return 'Open ticket'
  if(/^developer(?:\?|$)/.test(path))return 'Open errors'
  if(/^tasks\//.test(path))return /waiting for your ok/i.test(headline)?'Review task':'Open task'
  if(/^deliverables\//.test(path))return 'Open deliverable'
  if(/^announcements\//.test(path))return 'Open announcement'
  if(/^working-together\/handoffs\//.test(path))return 'Open handover'
  if(/^working-together\//.test(path))return 'Open agreement'
  return 'Open in the workspace'
}

export function reminderMail(base:WorkspaceLink,content:unknown):Mail|null {
  if(!content||typeof content!=='object'||Array.isArray(content))return null
  const c=content as Record<string,unknown>
  const type=c.type
  if(typeof type!=='string'||!(reminderTypes as readonly string[]).includes(type))return null
  if(typeof c.path!=='string'||!(type==='portal_update'?updateRoute:route).test(c.path))return null
  const link=base.origin+base.basePath+c.path
  const kind=type.startsWith('deliverable')?'deliverable':'task'
  const open=kind==='deliverable'?'Open deliverable':'Open task'
  switch(type as ReminderType) {
    case 'task_due_soon':
    case 'deliverable_due_soon': {
      const title=clean(c.title,160),due=day(c.dueOn),left=count(c.daysLeft,0,2)
      if(!title||!due||left===null||left===1)return null
      const when=left===0?'today':'in 2 days'
      return compose(type as ReminderType,(left===0?'Due today: ':'Due in 2 days: ')+clean(title,80),
        [`Hi, your ${kind} "${title}" is due ${when} (${due}).`,
          `If it's on track, there's nothing else you need to do. But if something is blocking it, flag it early so your head can help.`],link,
        {preheader:`"${clean(title,80)}" is due ${when}, ${due}.`,eyebrow:{label:kind==='deliverable'?'Deliverable':'Task',...(left===0?{tone:'accent' as const}:{})},heading:left===0?'Due today':'Due in 2 days',
          body:[`Hi, this ${kind} is yours, and it is due ${when}.`],
          detail:{kind:'item',title,note:`${kind==='deliverable'?'Deliverable':'Task'}, due ${when}`,due:c.dueOn as string},
          after:["If it's on track, there's nothing else you need to do. But if something is blocking it, flag it early so your head can help."],button:open})
    }
    case 'task_overdue':
    case 'deliverable_overdue': {
      const title=clean(c.title,160),due=day(c.dueOn),left=count(c.daysLeft,-60,-1)
      if(!title||!due||left===null)return null
      return compose(type as ReminderType,'Overdue: '+clean(title,80),
        [`Hi, your ${kind} "${title}" was due on ${due} and is still open.`,
          `If it's already done, mark it complete. Otherwise, if the deadline needs to move, change it or let your head know.`],link,
        {preheader:`"${clean(title,80)}" was due ${due} and is still open.`,eyebrow:{label:-left===1?'1 day late':`${-left} days late`,tone:'accent'},heading:`This ${kind} is overdue`,
          body:[`Hi, this ${kind} is yours, and it is still open.`],
          detail:{kind:'item',title,note:`Was due ${-left===1?'yesterday':`${-left} days ago`}`,due:c.dueOn as string},
          after:["If it's already done, mark it complete. Otherwise, if the deadline needs to move, change it or let your head know."],button:open})
    }
    case 'work_assigned': {
      // New task or deliverable for this member (migration 20261130210000_email_work_assigned).
      const what=c.kind==='deliverable'?'deliverable':c.kind==='task'?'task':null
      const title=clean(c.title,160)
      const due=c.dueOn===null||c.dueOn===undefined?null:day(c.dueOn)
      if(!what||!title||(c.dueOn!==null&&c.dueOn!==undefined&&!due))return null
      const button=what==='deliverable'?'Open deliverable':'Open task'
      const lines=[`Hi, you have a new ${what}: "${title}".`,
        ...(due?[`It's due ${due}.`]:[]),'Open it to see the details, and then you can get started.']
      return compose(type as ReminderType,`New ${what} for you: `+clean(title,80),lines,link,
        {preheader:due?`"${clean(title,80)}" is due ${due}.`:`"${clean(title,80)}" is now yours.`,
          eyebrow:{label:'Assigned to you'},heading:`You have a new ${what}`,body:[`Hi, someone on the team assigned this ${what} to you.`],
          detail:{kind:'item',title,note:due?`Due ${due}`:'No due date yet',...(due?{due:c.dueOn as string}:{})},
          after:['Open it to see the details, and then you can get started.'],button})
    }
    case 'portal_update': {
      // Every other workspace update (app_private.notification_detail, migration 20261208180000): a request,
      // a developer reply, a review, a handover, an announcement. Says what happened, about which item, who and
      // when, with a short excerpt for replies and announcements, and a button to the exact item.
      const headline=clean(c.headline,120),title=clean(c.title,160),quote=clean(c.excerpt,200)
      if(!headline)return null
      const facts:[string,string][]=[]
      const who=clean(c.who,60),committee=clean(c.committee,60),code=clean(c.code,40),status=clean(c.status,40)
      const due=typeof c.due==='string'?day(c.due):null
      if(who&&!headline.startsWith(who))facts.push([typeof c.event==='string'&&c.event.startsWith('handoff.')?'With':'From',who])
      if(committee)facts.push(['Committee',committee])
      if(code)facts.push(['Request',code])
      if(status&&!headline.toLowerCase().includes(status.toLowerCase()))facts.push(['Status',status])
      if(due)facts.push(['Due',due])
      const lower=headline.charAt(0).toLowerCase()+headline.slice(1)
      const lines=[title?`Hi, ${lower}: "${title}".`:`Hi, ${lower}.`,...facts.map(([k,v])=>`${k}: ${v}`),
        ...(quote?['',`"${quote}"`]:[])]
      return compose(type as ReminderType,title?headline+': '+clean(title,80):headline,lines,link,
        {preheader:quote?`"${clean(quote,90)}"`:title?`"${clean(title,80)}"`:'Open it in the workspace to see the details.',eyebrow:{label:'Update'},heading:headline,
          body:title?[[{strong:title}]]:['Hi, there is an update for you.'],
          detail:[...(quote?[{kind:'quote',text:quote} as Detail]:[]),...(facts.length?[{kind:'facts',rows:facts} as Detail]:[])],
          ...(/^(?:announcements)\//.test(c.path as string)?{art:'news' as const}:/review/i.test(headline)?{art:'review' as const}:{}),button:updateButton(c.path as string,headline)})
    }
    case 'approval_waiting':
      return compose(type as ReminderType,'A request is waiting for your review',
        ['Hi, a request assigned to you has been waiting for your review for over a day.',
          'When you open it, you can approve it, decline it or ask for changes.'],link,
        {preheader:'It has been waiting for over a day.',eyebrow:{label:'Waiting for you',tone:'accent'},heading:'A request is waiting for your review',
          body:['Hi, a request assigned to you has been waiting for your review for over a day.',
            'When you open it, you can approve it, decline it or ask for changes.'],button:'Review request'})
    case 'announcement_unacknowledged': {
      const title=clean(c.title,160)
      if(!title)return null
      return compose(type as ReminderType,"Confirm you've read: "+clean(title,80),
        [`Hi, the announcement "${title}" asks everyone to confirm they've read it, and we haven't seen yours yet.`,
          'Open it, and then press the button to confirm.'],link,
        {preheader:`"${clean(title,80)}" asks everyone to confirm they've read it.`,eyebrow:{label:'Announcement'},heading:"Confirm you've read this",
          body:[['Hi, the announcement ',{strong:title}," asks everyone to confirm they've read it, and we haven't seen yours yet."],
            'Open it, and then press the button to confirm.'],button:'Open announcement'})
    }
    case 'event_countdown': {
      const left=count(c.daysLeft,1,30),date=day(c.eventDate)
      if(left===null||![30,14,7,1].includes(left)||!date)return null
      const heading=left===1?'Event day is tomorrow':`${left} days to event day`
      return compose(type as ReminderType,heading,
        [left===1?`Hi, event day is tomorrow, ${date}. Thank you for everything you've put in.`
          :`Hi, ${left} days to go until event day on ${date}.`,
          left===1?'Before you head out, check the workspace for any last-minute updates.':"So now is a good time to check what's still open on your plate."],link,
        {preheader:`Event day is ${date}.`,eyebrow:{label:'Event day, '+date,...(left===1?{tone:'accent' as const}:{})},heading,
          body:[left===1?"Hi, event day is tomorrow. Thank you for everything you've put in.":`Hi, ${left} days to go until event day.`],
          detail:{kind:'stats',tiles:[{value:String(left),label:left===1?'day to go':'days to go'}]},
          after:[left===1?'Before you head out, check the workspace for any last-minute updates.':"So now is a good time to check what's still open on your plate."],
          button:'Open the workspace'})
    }
    case 'digest':
      return compose(type as ReminderType,'Workspace updates',['Hi, there are new updates waiting for you in the workspace.','Sign in to see what changed.'],link,
        {preheader:'Sign in to see what changed.',eyebrow:{label:'Notifications'},heading:'You have workspace updates',
          body:['Hi, there are new updates waiting for you in the workspace.','Sign in to see what changed.'],button:'Open the workspace'})
    case 'welcome':
      return compose(type as ReminderType,'Welcome to the TEDxAteneodeManilaU core workspace',
        ["You've been added to the TEDxAteneodeManilaU core workspace. Sign in with your school Google account:"],link,
        {preheader:'Sign in with your school Google account to get started.',eyebrow:{label:'Core team'},heading:'Welcome to the core workspace',
          body:["You've been added to the TEDxAteneodeManilaU core workspace, where the team keeps tasks, deadlines and announcements.",
            'Sign in with your school Google account to get started.'],
          after:['When your phone offers to install it, say yes, so it opens like an app.'],button:'Sign in'},
        ROSTER_FOOTER,['','When your phone offers to install it, say yes, so it opens like an app.'])
    case 'nudge_sign_in':
      return compose(type as ReminderType,'Sign in to the TEDx core workspace',
        ['Hi, your team is already working in the TEDxAteneodeManilaU core workspace.',
          'Sign in with your school Google account to see your tasks and announcements:'],link,
        {preheader:'Your team is already working there.',eyebrow:{label:'Getting set up'},heading:'Your team is already in the workspace',
          body:['Hi, your team is already working in the TEDxAteneodeManilaU core workspace.',
            'Sign in with your school Google account to see your tasks and announcements.'],button:'Sign in'},ROSTER_FOOTER)
    case 'nudge_install':
      return compose(type as ReminderType,'Add the workspace to your home screen',
        ['Open the workspace on your phone and choose Install (or Add to Home Screen).',
          'After that, your tasks and announcements are one tap away.'],link,
        {preheader:'Your tasks and announcements, one tap away.',eyebrow:{label:'Getting set up'},heading:'Add the workspace to your home screen',
          body:['After this, your tasks and announcements are one tap away.'],
          detail:{kind:'steps',items:['Open the workspace on your phone.','Choose Install, or Share and then Add to Home Screen on an iPhone.','Open it from your home screen, like any other app.']},button:'Open the workspace'},ROSTER_FOOTER)
    case 'nudge_tutorial':
      return compose(type as ReminderType,'Take the 2-minute workspace tour',
        ['The workspace tour takes about two minutes and shows where your tasks, deadlines and announcements live.',
          'It starts on its own the first time you open the workspace.'],link,
        {preheader:'See where your tasks, deadlines and announcements live.',eyebrow:{label:'Getting set up'},heading:'Take the 2-minute workspace tour',
          body:['The workspace tour takes about two minutes and shows where your tasks, deadlines and announcements live.',
            'It starts on its own the first time you open the workspace.'],button:'Start the tour'},ROSTER_FOOTER)
    case 'nudge_reminders':
      return compose(type as ReminderType,'Turn on workspace reminders',
        ['Turn on email or Telegram reminders in the workspace so you hear about deadlines before they slip.',
          'If you change your mind, you can switch them off any time in Settings.'],link,
        {preheader:'Hear about deadlines before they slip.',eyebrow:{label:'Getting set up'},heading:'Turn on workspace reminders',
          body:['Turn on email or Telegram reminders in the workspace so you hear about deadlines before they slip.',
            'If you change your mind, you can switch them off any time in Settings.'],button:'Open the workspace'},ROSTER_FOOTER)
    case 'nudge_telegram':
      return compose(type as ReminderType,'Get your deadlines in Telegram',
        ['Connect Telegram in the workspace and you get a message the day before something is due, and when someone needs your OK.',
          'It only takes three taps: open the workspace, choose Connect Telegram, and then press Start in Telegram.'],link,
        {preheader:'A message the day before something is due.',eyebrow:{label:'Reminders'},heading:'Get your deadlines in Telegram',
          body:['Connect Telegram in the workspace and you get a message the day before something is due, and when someone needs your OK.'],
          detail:{kind:'steps',items:['Press the button below to open the workspace.','Choose Connect Telegram, and Telegram opens on its own.','Press Start in the chat, and you are done.']},button:'Connect Telegram'},ROSTER_FOOTER)
    case 'weekly_digest': {
      const due=count(c.dueThisWeek,0,10000),late=count(c.overdue,0,10000),meetings=count(c.meetings,0,10000)
      if(due===null||late===null||meetings===null)return null
      const plural=(n:number,one:string,many:string)=>n+' '+(n===1?one:many)
      const lines=["Hi, here's your week in the workspace:",
        '- Due this week: '+plural(due,'item','items'),
        '- Overdue: '+plural(late,'item','items'),
        '- Meetings this week: '+meetings]
      const committee=clean(c.committee,80),pct=count(c.onTrackPct,0,100)
      if(committee&&pct!==null)lines.push(`- ${committee} on track: ${pct}%`)
      lines.push('','Open the workspace to plan the rest of your week.')
      return compose(type as ReminderType,late>0?`Your week ahead (${late} overdue)`:'Your week ahead',lines,link,
        {preheader:`${plural(due,'item','items')} due this week, ${late} overdue, ${plural(meetings,'meeting','meetings')}.`,
          eyebrow:{label:'Weekly summary'},heading:'Your week ahead',body:["Hi, here's your week in the workspace."],detail:{kind:'stats',tiles:[{value:String(due),label:'due this week'},{value:String(late),label:'overdue',flag:late>0},{value:String(meetings),label:meetings===1?'meeting':'meetings'}],
            ...(committee&&pct!==null?{bar:{label:committee,pct}}:{})},
          after:['Open the workspace to plan the rest of your week.'],button:'Plan your week'})
    }
  }
  return null
}
