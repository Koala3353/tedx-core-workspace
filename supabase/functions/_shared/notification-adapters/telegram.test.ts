// Run: node supabase/functions/_shared/notification-adapters/telegram.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { randomUUID } from 'node:crypto'
import { driveHash,importDriveKey,sealDriveToken } from '../../google-oauth/protocol.ts'
import { parseTask } from './telegram-add.ts'
import { keptPicture,keyboardWithout,parseTelegramItems,REPLY,telegramActionReply,telegramAlertItemsMessage,telegramCommandMessage,telegramFollowUp,telegramLink,
  telegramWeekMessage } from './telegram-items.ts'
import { telegramBot,type TelegramKeyboard } from './telegram.ts'
import { telegramDispatch } from './telegram-dispatch.ts'

const T=(n:number)=>String(n).padStart(32,'0'),link=telegramLink('https://example.github.io','/portal/')
const path='tasks/11111111-1111-4111-8111-111111111111',now=new Date('2026-12-26T02:00:00Z')
const labels=(keyboard:TelegramKeyboard)=>keyboard.map(row=>row.map(b=>b.text))

test('typed dates, read on Saturday 26 December 2026',()=>{
  const cases:[string,string|null,string|null][]=[
    ['Call the caterer Friday','Call the caterer','2027-01-01'],['Call the caterer by Friday.','Call the caterer','2027-01-01'],
    ['Print badges today','Print badges','2026-12-26'],['Print badges tmrw','Print badges','2026-12-27'],
    ['Meet on Sat','Meet','2027-01-02'],['Meet next Friday','Meet','2027-01-01'],['Meet next week','Meet','2027-01-02'],['Meet in 2 weeks','Meet','2027-01-09'],
    ['Pay venue 31 Dec','Pay venue','2026-12-31'],['Pay venue due Jan 5th','Pay venue','2027-01-05'],['Pay venue 2027-02-03','Pay venue','2027-02-03'],
    ['Pay venue 5 Dec 2026','Pay venue 5 Dec 2026',null],['Pay venue 31 Feb','Pay venue 31 Feb',null],['Pay venue 3/4','Pay venue 3/4',null],
    ['Send the Friday report','Send the Friday report',null],['Buy hats for the sun','Buy hats for the sun',null],['Friday','Friday',null],['Order 5 may poles','Order 5 may poles',null],
    ['  Two\nlines  ','Two lines',null],['   ',null,null],
  ]
  for(const [input,title,due] of cases)assert.deepEqual(parseTask(input,'2026-12-26'),{title,due},input)
  assert.equal(parseTask('Meet next Friday','2026-12-21').due,'2027-01-01')
  assert.equal(parseTask('x'.repeat(400),'2026-12-26').title?.length,200)
})

test('task messages offer More time and stuck; long lists stay short',()=>{
  const item=(n:number)=>({kind:'task',title:'Task '+n,path,due:'2026-12-27',done:T(n*10),snooze:T(n*10+1),more:T(n*10+2),stuck:T(n*10+3)})
  assert.deepEqual(labels(telegramAlertItemsMessage(link,'immediate',parseTelegramItems([item(1)]),now).keyboard),[['Mark done','More time',"I'm stuck"],['Snooze 1 day','Open task']])
  assert.deepEqual(labels(telegramAlertItemsMessage(link,'digest',parseTelegramItems([item(1),item(2)]),now).keyboard).slice(0,2),
    [['1. Done','1. Snooze','1. Open'],['2. Done','2. Snooze','2. Open']])
  assert.deepEqual(labels(telegramAlertItemsMessage(link,'digest',parseTelegramItems([1,2,3,4].map(item)),now).keyboard)[0],['1. Done','1. Snooze','1. Open'])
  const old=parseTelegramItems([{kind:'task',title:'Old',path,done:T(1),snooze:T(2)}])
  assert.deepEqual(labels(telegramAlertItemsMessage(link,'immediate',old,now).keyboard),[['Mark done','Snooze 1 day'],['Open task']])
})

test('a request for more time can be answered in the alert, and hides a restricted title',()=>{
  const ask=parseTelegramItems([{kind:'update',event:'task.more_time',headline:'Ana needs more time',title:'Private task',excerpt:'From Mon, Dec 28 to Thu, Dec 31.',path,agree:T(1),refuse:T(2)}])
  const message=telegramAlertItemsMessage(link,'immediate',ask,now)
  assert.deepEqual(labels(message.keyboard),[['Agree','Keep the old date'],['Open task']])
  assert.match(message.text,/Private task/)
  assert.equal(parseTelegramItems([{kind:'update',event:'review.waiting',path,agree:T(1),refuse:T(2)}])[0].agree,undefined)
})

test('settling one item leaves the others alone',()=>{
  const rows=[[{text:'1. Agree',callback_data:'a:'+T(1)},{text:'1. Keep the old date',callback_data:'a:'+T(2)}],[{text:'1. Open',url:'https://a.b/1'}],[{text:'2. Done',callback_data:'a:'+T(3)}]]
  assert.deepEqual(labels(keyboardWithout({inline_keyboard:rows},'a:'+T(1),'item')),[['1. Open'],['2. Done']])
  assert.deepEqual(labels(keyboardWithout({inline_keyboard:rows},'a:'+T(3))),[['1. Agree','1. Keep the old date'],['1. Open']])
})

test('Monday summary counts, singulars and escaping',()=>{
  const message=telegramWeekMessage(link,{scope:'committee',name:'Stage',due:4,late:1,lateTitle:'Label <crates>',unassigned:2,ok:3})!
  assert.equal(message.text,'<b>Stage this week</b>\n<blockquote><b>4</b> tasks are due.\n<b>1</b> task is late: <b>Label &lt;crates&gt;</b>\n<b>2</b> tasks have no person yet.\n<b>3</b> things need your OK.</blockquote>')
  assert.deepEqual(message.keyboard.map(row=>'url'in row[0]&&row[0].url),['https://example.github.io/portal/approve','https://example.github.io/portal/committee'])
  assert.match(telegramWeekMessage(link,{scope:'all',due:1})!.text,/All committees this week<\/b>\n<blockquote><b>1<\/b> task is due\.<\/blockquote>$/)
  assert.equal(telegramWeekMessage(link,{due:0}),null);assert.equal(telegramWeekMessage(link,null),null)
})

test('bot copy has no dashes used as punctuation',()=>{
  const texts=[...Object.values(REPLY),...['asked','moved','stuck','agreed','refused','changed','added','cancelled','gone','choose_time','ask_reason','failed','expired']
    .flatMap(r=>{const a=telegramActionReply(r,false,'X','2026-12-31');return [a.toast,a.line??'']}),
  ...['ask_title','not_connected','failed','cancelled','stuck'].map(result=>telegramCommandMessage(link,{result},now)!.text),
  telegramFollowUp(link,{result:'people',people:[],search:'zed'})!.text]
  for(const text of texts)assert.doesNotMatch(text,/[\u2013\u2014]/)
})

test('the command menu lists the new commands',async()=>{
  let body:{commands:{command:string;description:string}[]}={commands:[]}
  const bot=telegramBot('123456:'+'a'.repeat(35),(async(url:string,init:RequestInit)=>{if(String(url).endsWith('/setMyCommands'))body=JSON.parse(init.body as string);return Response.json({ok:true,result:true})}) as typeof fetch)
  assert.equal(await bot.commands!(),true)
  assert.deepEqual(body.commands.map(c=>c.command),['today','week','links','add','help','stop','start'])
})

test('the dispatcher sends the Monday summary once and records it',async()=>{
  const encryptionKey=Buffer.alloc(32,7).toString('base64url'),secret='d'.repeat(40),chatHash=await driveHash('x')
  const sealedChat=await sealDriveToken(await importDriveKey(encryptionKey),'telegram-chat:'+chatHash,'42')
  const jobs=[{id:randomUUID(),lease:randomUUID(),chatHash,sealedChat,summary:{scope:'all',due:2}},{skipped:true},null],finished:unknown[]=[],sent:string[]=[]
  const handler=await telegramDispatch(async(name,fields)=>{
    if(name==='telegram_bot_seen')return true
    if(fields.p_action==='finish'){finished.push([name,fields.p_outcome]);return {recorded:true}}
    return name==='telegram_weekly'?jobs.shift()??null:null
  },{async send(_,text){sent.push(text);return {outcome:'sent'}},async answer(){return true},async edit(){return true},async me(){return 'TestingBot'}},
  {origin:'https://example.github.io',basePath:'/portal/',secret,encryptionKey})
  const response=await handler(new Request('https://x/',{method:'POST',headers:{'x-telegram-dispatch-secret':secret}}))
  assert.deepEqual(await response.json(),{bot:'ok',checked:0,sent:0,deferred:0,daily:0,weekly:1,group:0,tests:0})
  assert.deepEqual(finished,[['telegram_weekly','sent']]);assert.match(sent[0],/<b>2<\/b> tasks are due\./)
})

test('a picture sits above the text, and without one there is no preview',async()=>{
  const bodies:{link_preview_options:unknown}[]=[]
  const bot=telegramBot('123456:'+'a'.repeat(35),(async(_:string,init:RequestInit)=>{bodies.push(JSON.parse(init.body as string));return Response.json({ok:true,result:{message_id:1}})}) as typeof fetch)
  await bot.send('123','Hi',undefined,'https://example.github.io/portal/email/topdue.jpg')
  await bot.send('123','Hi')
  await bot.send('123','Hi',undefined,'http://not-secure.example/a.jpg')
  assert.deepEqual(bodies.map(b=>b.link_preview_options),[
    {url:'https://example.github.io/portal/email/topdue.jpg',prefer_large_media:true,show_above_text:true},{is_disabled:true},{is_disabled:true}])
})

test('an edit keeps only our own picture',()=>{
  assert.equal(keptPicture(link,{url:'https://example.github.io/portal/email/topdue.jpg'}),'https://example.github.io/portal/email/topdue.jpg')
  for(const url of ['https://evil.example/email/topdue.jpg','https://example.github.io/portal/email/top.html',null])assert.equal(keptPicture(link,{url}),undefined)
  assert.equal(keptPicture(null,{url:'https://example.github.io/portal/email/topdue.jpg'}),undefined)
})

test('the bot gets its picture only when it has none',async()=>{
  for(const has of [0,1]) {
    const asked:string[]=[];let form:FormData|undefined
    const bot=telegramBot('123456:'+'a'.repeat(35),(async(url:string,init:RequestInit)=>{
      asked.push(String(url).split('/').pop()!)
      if(String(url).endsWith('/getUserProfilePhotos'))return Response.json({ok:true,result:{total_count:has,photos:[]}})
      if(String(url).endsWith('.jpg'))return new Response(new Uint8Array([255,216,255]))
      form=init.body as FormData;return Response.json({ok:true,result:true})}) as typeof fetch)
    assert.equal(await bot.profile!('https://example.github.io/portal/brand/telegram-bot.jpg'),!has)
    assert.deepEqual(asked,has?['getUserProfilePhotos']:['getUserProfilePhotos','telegram-bot.jpg','setMyProfilePhoto'])
    if(!has){assert.deepEqual(JSON.parse(form!.get('photo') as string),{type:'static',photo:'attach://picture'});assert.equal((form!.get('picture') as File).size,3)}
  }
})

test('a core team announcement is posted once in the group topic, escaped and without private buttons',async()=>{
  const encryptionKey=Buffer.alloc(32,7).toString('base64url'),secret='d'.repeat(40),id=randomUUID()
  const jobs=[{id,lease:randomUUID(),chat:'-1001234567890',thread:2,title:'GA <moved>',body:'Hello & hi\n\nSee you',confirm:true,who:'Ana'},null]
  const finished:unknown[]=[],posts:Record<string,unknown>[]=[]
  const bot=telegramBot('123456:'+'a'.repeat(35),(async(url:string,init:RequestInit)=>{
    if(!String(url).endsWith('/sendMessage'))return Response.json({ok:true,result:{is_bot:true,username:'TestingBot'}})
    posts.push(JSON.parse(init.body as string));return Response.json({ok:true,result:{message_id:1,chat:{id:-1001234567890}}})}) as typeof fetch)
  const handler=await telegramDispatch(async(name,fields)=>{
    if(name==='telegram_bot_seen')return true
    if(fields.p_action==='finish'){finished.push(fields.p_outcome);return {recorded:true}}
    return name==='telegram_group'?jobs.shift()??null:null
  },bot,{origin:'https://example.github.io',basePath:'/portal/',secret,encryptionKey})
  const response=await handler(new Request('https://x/',{method:'POST',headers:{'x-telegram-dispatch-secret':secret}}))
  assert.equal((await response.json()).group,1);assert.deepEqual(finished,['sent']);assert.equal(posts.length,1)
  assert.equal(posts[0].message_thread_id,2);assert.equal('protect_content' in posts[0],false)
  assert.match(posts[0].text as string,/GA &lt;moved&gt;[\s\S]*From Ana, for the core team\n\nHello &amp; hi\n\nSee you/)
  assert.deepEqual((posts[0].reply_markup as {inline_keyboard:unknown}).inline_keyboard,[[{text:'Open and confirm',url:'https://example.github.io/portal/announcements/'+id,style:'danger'}]])
})

test('a personal message can never go to a group, and a group post never to a person',async()=>{
  const bot=telegramBot('123456:'+'a'.repeat(35),(async()=>{throw Error('must not be called')}) as unknown as typeof fetch)
  assert.deepEqual(await bot.send('-1001234567890','Hi'),{outcome:'failed'})
  assert.deepEqual(await bot.post!({chat:'42',thread:null},'Hi',[]),{outcome:'failed'})
})

test('an edit rewrites the group post, and a removal deletes it or says so once Telegram refuses',async()=>{
  const encryptionKey=Buffer.alloc(32,7).toString('base64url'),secret='d'.repeat(40),chat='-1001234567890'
  const row={id:randomUUID(),chat,thread:2,title:'GA',body:'Hello',confirm:false,who:'Ana',message:9}
  const jobs=[{...row,lease:randomUUID(),message:null,removed:false},{...row,lease:randomUUID(),removed:false},{...row,lease:randomUUID(),removed:true},{...row,lease:randomUUID(),message:10,removed:true},null]
  const finished:unknown[]=[],calls:[string,Record<string,unknown>][]=[]
  const bot=telegramBot('123456:'+'a'.repeat(35),(async(url:string,init:RequestInit)=>{
    const method=String(url).split('/').pop()!,body=JSON.parse(init.body as string)
    if(method==='getMe')return Response.json({ok:true,result:{is_bot:true,username:'TestingBot'}})
    calls.push([method,body])
    if(method==='deleteMessage'&&body.message_id===10)return Response.json({ok:false,error_code:400,description:"Bad Request: message can't be deleted"},{status:400})
    return Response.json({ok:true,result:method==='deleteMessage'?true:{message_id:9,chat:{id:Number(chat)}}})}) as typeof fetch)
  const handler=await telegramDispatch(async(name,fields)=>{
    if(name==='telegram_bot_seen')return true
    if(fields.p_action==='finish'){finished.push([fields.p_outcome,fields.p_message]);return {recorded:true}}
    return name==='telegram_group'?jobs.shift()??null:null
  },bot,{origin:'https://example.github.io',basePath:'/portal/',secret,encryptionKey})
  await handler(new Request('https://x/',{method:'POST',headers:{'x-telegram-dispatch-secret':secret}}))
  assert.deepEqual(calls.map(c=>c[0]),['sendMessage','editMessageText','deleteMessage','deleteMessage','editMessageText'])
  assert.deepEqual(finished,[['sent',9],['sent',null],['sent',null],['sent',null]])
  assert.match(calls[1][1].text as string,/^<b>Updated announcement/);assert.match(calls[4][1].text as string,/was removed/)
})

test('changing a post that is already right, or already gone, counts as done',async()=>{
  const answer=(description:string)=>telegramBot('123456:'+'a'.repeat(35),(async()=>Response.json({ok:false,error_code:400,description},{status:400})) as unknown as typeof fetch)
  assert.deepEqual(await answer('Bad Request: message is not modified').repost!('-1001234567890',9,'Hi',[]),{outcome:'sent'})
  assert.deepEqual(await answer('Bad Request: message to delete not found').unpost!('-1001234567890',9),{outcome:'sent'})
  assert.deepEqual(await answer('Bad Request: other').repost!('-1001234567890',9,'Hi',[]),{outcome:'failed'})
})
