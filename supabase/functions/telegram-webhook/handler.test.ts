// Run: node supabase/functions/telegram-webhook/handler.test.ts
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { telegramWebhook,REPLY,type ActionOutcome,type TypedCommand } from './handler.ts'
import type { TelegramKeyboard } from '../_shared/notification-adapters/telegram.ts'

const secret='s'.repeat(40),encryptionKey=Buffer.alloc(32,7).toString('base64url')
const T=(n:number)=>String(n).padStart(32,'0')
const task='tasks/11111111-1111-4111-8111-111111111111'
// Saturday 26 December 2026, 10:00 in Manila.
const now=()=>new Date('2026-12-26T02:00:00Z')

async function setup(reply:{command?:ActionOutcome|null;action?:ActionOutcome|null}={}) {
  const log={commands:[] as TypedCommand[],hashes:[] as string[],sent:[] as {text:string;keyboard?:TelegramKeyboard;picture?:string}[],
    edits:[] as {text:string;keyboard:TelegramKeyboard}[],toasts:[] as string[],menus:0,connects:0,blocks:0}
  const handler=await telegramWebhook({
    async connect() {log.connects++;return 'linked'},
    async block() {log.blocks++;return true},
    async action(hash) {log.hashes.push(hash);return reply.action??null},
    async command(_,input) {log.commands.push(input);return reply.command??null},
  },{
    async send(_,text,keyboard,picture) {log.sent.push({text,keyboard,picture});return {outcome:'sent'}},
    async answer(_,text) {log.toasts.push(text);return true},
    async edit(_,__,text,keyboard) {log.edits.push({text,keyboard});return true},
    async me() {return null},
    async commands() {log.menus++;return true},
  },{secret,encryptionKey,origin:'https://example.github.io',basePath:'/portal/',now})
  const post=(body:unknown,key=secret)=>handler(new Request('https://x/telegram-webhook',{method:'POST',
    headers:{'x-telegram-bot-api-secret-token':key},body:JSON.stringify(body)}))
  const say=(text:string,extra:Record<string,unknown>={})=>post({update_id:1,message:{message_id:5,date:1,text,chat:{id:42,type:'private'},from:{id:42,is_bot:false},...extra}})
  const press=(token:string,rows:TelegramKeyboard)=>post({update_id:2,callback_query:{id:'q1',data:'a:'+token,from:{id:42,is_bot:false},
    message:{message_id:9,text:'Original',chat:{id:42,type:'private'},reply_markup:{inline_keyboard:rows}}}})
  return {log,post,say,press}
}
const labels=(keyboard?:TelegramKeyboard)=>(keyboard??[]).map(row=>row.map(b=>b.text))

test('/add reads the title and day, and only asks for confirmation',async()=>{
  const {log,say}=await setup({command:{result:'draft',title:'Call the caterer',due:'2027-01-01',add:T(1),cancel:T(2),other:T(3)}})
  assert.equal((await say('/add Call the caterer Friday')).status,200)
  assert.deepEqual(log.commands,[{command:'add',text:'Call the caterer Friday',title:'Call the caterer',due:'2027-01-01'}])
  assert.match(log.sent[0].text,/Add this task\?<\/b>\n<blockquote><b>Call the caterer<\/b>\nFor you\nDue Fri, Jan 1<\/blockquote>/)
  assert.deepEqual(labels(log.sent[0].keyboard),[['Add','Cancel'],['Give it to someone else']])
})

test('/today shows the list and what needs an OK',async()=>{
  const {log,say}=await setup({command:{result:'today',ok:2,total:1,items:[{kind:'task',title:'A <b> title',path:task,due:'2026-12-26',done:T(1),snooze:T(2),more:T(3),stuck:T(4)}]}})
  await say('/today@SomeBot')
  assert.equal(log.commands[0].command,'today')
  assert.match(log.sent[0].text,/You have 1 thing for today and tomorrow/)
  assert.match(log.sent[0].text,/A &lt;b&gt; title/)
  assert.match(log.sent[0].text,/<b>2<\/b> more things are waiting for your OK\./)
  assert.deepEqual(labels(log.sent[0].keyboard).slice(-2),[['See what needs my OK'],['See this week','Open My tasks']])
  assert.match(log.sent[0].picture??'',/email\/topdue\.jpg$/)
})

test('empty /today and /week still answer',async()=>{
  const a=await setup({command:{result:'today',ok:0,total:0,items:[]}});await a.say('/today')
  assert.match(a.log.sent[0].text,/Nothing is due today or tomorrow/)
  const b=await setup({command:{result:'week',ok:0,total:0,items:[]}});await b.say('/week')
  assert.match(b.log.sent[0].text,/Nothing is due in the next seven days/)
})

test('/links opens only safe https links',async()=>{
  const {log,say}=await setup({command:{result:'links',units:[{name:'Logistics',links:[{title:'Drive',url:'https://drive.google.com/x'},{title:'Bad',url:'javascript:alert(1)'},{title:'Local',url:'https://localhost/x'}]}]}})
  await say('/links')
  assert.match(log.sent[0].text,/Logistics links/)
  assert.deepEqual(labels(log.sent[0].keyboard),[['Drive'],['Open Files and links']])
})

test('a chat that is not connected is told how to connect',async()=>{
  const {log,say}=await setup({command:{result:'not_connected'}})
  await say('/week')
  assert.equal(log.sent[0].text,REPLY.connectFirst)
  assert.deepEqual(labels(log.sent[0].keyboard),[['Open Settings']])
})

test('plain text answers an open question, otherwise it gets the help',async()=>{
  const a=await setup({command:{result:'stuck',title:'Quotes'}});await a.say('The supplier has not replied')
  assert.equal(a.log.commands[0].command,'text');assert.match(a.log.sent[0].text,/Marked as stuck/)
  const b=await setup({command:{result:'none'}});await b.say('hello');assert.equal(b.log.sent[0].text,REPLY.helpConnected)
  assert.deepEqual(labels(b.log.sent[0].keyboard),[['Today','This week'],['Committee links'],['Open the workspace']])
})

test('groups, bots, forwards and wrong secrets never reach a command',async()=>{
  const {log,say,post}=await setup({command:{result:'today'}})
  await say('/today',{chat:{id:-5,type:'group'}});await say('/today',{from:{id:42,is_bot:true}})
  await say('/today',{from:{id:43,is_bot:false}});await say('/add x',{forward_origin:{type:'user'}})
  assert.equal((await post({update_id:1},'x'.repeat(40))).status,403)
  assert.equal(log.commands.length,0);assert.equal(log.sent.length,0)
})

test('/help registers the menu, unknown commands do nothing, /start and /stop still work',async()=>{
  const {log,say}=await setup()
  await say('/help');assert.equal(log.menus,1);assert.equal(log.sent[0].text,REPLY.help)
  await say('/budget');assert.equal(log.sent[1].text,REPLY.unknown)
  await say('/start '+'A'.repeat(43));assert.equal(log.connects,1)
  await say('/stop');assert.equal(log.blocks,1)
  assert.deepEqual(log.commands.map(c=>c.command),['links'])
})

test('/start tells a connected person what they can ask, and everyone else how to connect',async()=>{
  const a=await setup({command:{result:'links',units:[]}});await a.say('/start')
  assert.equal(a.log.sent[0].text,REPLY.helpConnected);assert.match(a.log.sent[0].picture??'',/toptelegram\.jpg$/)
  const b=await setup({command:{result:'not_connected'}});await b.say('/start')
  assert.equal(b.log.sent[0].text,REPLY.help);assert.deepEqual(labels(b.log.sent[0].keyboard),[['Open Settings']])
})

test('the Today, This week and Committee links buttons answer like the typed command',async()=>{
  const {log,post}=await setup({command:{result:'week',ok:0,total:0,items:[]}})
  const tap=(data:string)=>post({update_id:3,callback_query:{id:'q2',data,from:{id:42,is_bot:false},message:{message_id:9,text:'Original',chat:{id:42,type:'private'}}}})
  await tap('c:week');await tap('c:stop')
  assert.deepEqual(log.commands.map(c=>c.command),['week']);assert.deepEqual(log.toasts,['']);assert.equal(log.sent.length,1);assert.equal(log.edits.length,0)
})

test('/links groups several committees into cards with their links inside',async()=>{
  const {log,say}=await setup({command:{result:'links',units:[{name:'Logistics',links:[{title:'Drive <1>',url:'https://drive.google.com/x?a=1&b=2'}]},{name:'Marketing',links:[{title:'Plan',url:'https://docs.google.com/y'}]},{name:'Empty',links:[]}]}})
  await say('/links')
  assert.match(log.sent[0].text,/<b>Logistics<\/b>\n<a href="https:\/\/drive\.google\.com\/x\?a=1&amp;b=2">Drive &lt;1&gt;<\/a>/)
  assert.doesNotMatch(log.sent[0].text,/Empty/);assert.deepEqual(labels(log.sent[0].keyboard),[['Open Files and links']])
})

test('More time asks for a date, keeps the other buttons and hashes the token',async()=>{
  const {log,press}=await setup({action:{result:'choose_time',title:'Quotes',due:'2026-12-28',choices:[
    {days:1,due:'2026-12-29',token:T(5)},{days:3,due:'2026-12-31',token:T(6)},{days:7,due:'2027-01-04',token:T(7)}]}})
  await press(T(3),[[{text:'Mark done',callback_data:'a:'+T(1)},{text:'More time',callback_data:'a:'+T(3)},{text:"I'm stuck",callback_data:'a:'+T(4)}]])
  assert.equal(log.hashes[0],createHash('sha256').update(T(3)).digest('hex'))
  assert.deepEqual(labels(log.edits[0].keyboard),[['Mark done',"I'm stuck"]]);assert.equal(log.edits[0].text,'Original')
  assert.deepEqual(labels(log.sent[0].keyboard),[['+1 day, Tue, Dec 29'],['+3 days, Thu, Dec 31'],['+1 week, Mon, Jan 4']])
})

test('choosing a date says that the old one stays until the head agrees',async()=>{
  const {log,press}=await setup({action:{result:'asked',due:'2026-12-31',title:'Quotes'}})
  await press(T(6),[[{text:'+1 day',callback_data:'a:'+T(5)}],[{text:'+3 days',callback_data:'a:'+T(6)}]])
  assert.match(log.edits[0].text,/Your head has been asked to move it to Thu, Dec 31\. The old date stays until they agree\./)
  assert.deepEqual(log.edits[0].keyboard,[]);assert.equal(log.sent.length,0)
})

test('Add confirms with a link; a repeat press sends nothing new',async()=>{
  const rows=[[{text:'Add',callback_data:'a:'+T(1)},{text:'Cancel',callback_data:'a:'+T(2)}]]
  const a=await setup({action:{result:'added',title:'Call',path:task}});await a.press(T(1),rows)
  assert.deepEqual(a.log.sent[0].keyboard,[[{text:'Open task',url:'https://example.github.io/portal/'+task,style:'danger'}]])
  const b=await setup({action:{result:'added',repeat:true}});await b.press(T(1),rows)
  assert.equal(b.log.sent.length,0);assert.equal(b.log.edits.length,0);assert.equal(b.log.toasts[0],'Already handled.')
})

test('a refused press changes nothing',async()=>{
  const {log,press}=await setup({action:{result:'failed',title:'Quotes'}})
  await press(T(1),[[{text:'Agree',callback_data:'a:'+T(1)}]])
  assert.match(log.toasts[0],/didn't work/);assert.equal(log.edits.length+log.sent.length,0)
})
