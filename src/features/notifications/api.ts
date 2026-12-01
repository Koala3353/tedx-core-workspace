import {createNotificationRulesApi,type NotificationRulesApi} from '../admin/notifications/rules-api'
import type {createSupabaseClient} from '../../lib/supabase'
import {createTelegramApi,telegramBotName,type TelegramApi} from '../integrations/telegram/api'
import type {EmailDigestApi} from '../integrations/email/api'
import type {PushApi} from './push'
import{mapCommandError,type CommandResult}from '../../lib/commands'
export type NotificationRow={id:string;version:number;label:string;href:string;actionable:boolean;state:string;read:boolean;at:string;count?:number;action?:string;digestDay?:string|null;snapshot?:string;subject?:string;owner?:string;dueOn?:string|null;reference?:string|null}
export type NotificationPage={items:NotificationRow[];unread:number;hasMore:boolean;preference:{mode:string;version:number};canManage:boolean}
export type Failure={id:string;version:number;state:string;attempts:number;code:string|null;nextAt:string}
export type NotificationCommand={kind:'read';id:string;read:boolean;version:number;snapshot?:string}|{kind:'preference';term:string;mode:string;version:number}|{kind:'retry';term:string;id:string;version:number;reason:string}
/** Email, Telegram and device delivery problems from the last 7 days, grouped by reason (admins only). */
export type DeliveryProblem={channel:'email'|'telegram'|'device';reason:string;count:number;people:number;names:string[];lastAt:string}
/** Setup checks: email or Telegram not set up, paused, or not run recently. */
export type DeliverySetup={channel:'email'|'telegram';code:string;at:string|null}
export type DeliveryProblems={items:DeliveryProblem[];setup:DeliverySetup[]}
export interface NotificationsApi{rules?:NotificationRulesApi;telegram?:TelegramApi;email?:EmailDigestApi;push?:PushApi;read(term:string,page:number):Promise<NotificationPage>;failures(term:string):Promise<Failure[]>;problems?(term:string):Promise<DeliveryProblems>;run(command:NotificationCommand,key:string):Promise<CommandResult<{version:number}>>}
const uuid=(v:unknown)=>typeof v==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v)
const validProblem=(p:DeliveryProblem)=>!!p&&['email','telegram','device'].includes(p.channel)&&typeof p.reason==='string'&&/^[a-z_]{1,40}$/.test(p.reason)
 &&Number.isSafeInteger(p.count)&&p.count>0&&Number.isSafeInteger(p.people)&&p.people>0&&Number.isFinite(Date.parse(p.lastAt))
 &&(p.names===null||Array.isArray(p.names)&&p.names.length<=5&&p.names.every(n=>typeof n==='string'&&n.length<=200))
const validSetup=(s:DeliverySetup)=>!!s&&['email','telegram'].includes(s.channel)&&typeof s.code==='string'&&/^[a-z_]{1,40}$/.test(s.code)
 &&(s.at===null||Number.isFinite(Date.parse(s.at)))
/**
 * Telegram without a build-time bot setting: once the server knows the bot (dispatch-telegram records
 * it from Telegram), the Telegram controls appear. Before that, nothing Telegram-related is shown.
 */
function runtimeTelegram(ready:ReturnType<typeof createSupabaseClient>){
 let api:TelegramApi|undefined
 if(typeof location!=='undefined')void ready.then(async c=>{if(!c)return;const{data,error}=await c.rpc('telegram_bot_name' as never);
  if(!error&&typeof data==='string'&&telegramBotName.test(data))api=createTelegramApi(ready,location.origin,data)}).catch(()=>undefined)
 return()=>api
}
export const safeNotificationHref=(v:unknown)=>typeof v==='string'&&/^\/(tasks|deliverables|working-together)\/[0-9a-f-]{36}$|^\/working-together\/handoffs\/[0-9a-f-]{36}$|^\/(requests|reviews|finance|finance\/reviews|publicity)\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i.test(v)
export function createNotificationsApi(ready:ReturnType<typeof createSupabaseClient>,telegram?:TelegramApi,email?:EmailDigestApi,push?:PushApi):NotificationsApi{const serverTelegram=telegram?()=>telegram:runtimeTelegram(ready);return{
 rules:createNotificationRulesApi(ready),
 get telegram(){return serverTelegram()},
 ...(email?{email}:{}),
 ...(push?{push}:{}),
 async read(term,page){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_notification_groups',{p_term_id:term,p_page:page});const r=data as unknown as NotificationPage;if(error||!r||!Array.isArray(r.items)||r.items.length>20||!Number.isSafeInteger(r.unread)||r.unread<0||typeof r.hasMore!=='boolean'||typeof r.canManage!=='boolean'||!r.preference||!['immediate','digest','mute'].includes(r.preference.mode)||!Number.isSafeInteger(r.preference.version)||!r.items.every(n=>uuid(n.id)&&Number.isSafeInteger(n.version)&&n.version>0&&['Committee agreement update','Handoff update','Restricted request update','You were mentioned','Task assignment or progress update','Deliverable review update','Work due reminder','Overdue work reminder'].includes(n.label)&&safeNotificationHref(n.href)&&typeof n.read==='boolean'&&typeof n.actionable==='boolean'&&typeof n.state==='string'&&Number.isFinite(Date.parse(n.at))&&(n.digestDay===undefined||n.digestDay===null||/^\d{4}-\d{2}-\d{2}$/.test(n.digestDay))&&typeof n.snapshot==='string'&&/^[a-f0-9]{64}$/.test(n.snapshot)&&(n.subject===undefined||typeof n.subject==='string'&&n.subject.length<=500)&&(n.owner===undefined||typeof n.owner==='string'&&n.owner.length<=500)&&(n.dueOn===undefined||n.dueOn===null||/^\d{4}-\d{2}-\d{2}$/.test(n.dueOn))&&(n.reference===undefined||n.reference===null||/^(TASK|DEL)-[0-9]{3,16}$/.test(n.reference))&&(n.count===undefined||Number.isSafeInteger(n.count)&&n.count>0)&&(n.action===undefined||['Open task and update progress','Open deliverable and check submission','Open handoff and review response','Open agreement and review response','Open request and review current decision','Open current update','Open task and start work','Open task and resume work','Open task and send for review','Open task and accept evidence','Open task and complete work','Open task and check blockers','Open task and check progress','Open deliverable and send for review','Open deliverable and accept submission','Open deliverable and check readiness','Open deliverable and reopen review'].includes(n.action))))throw Error('Current notifications could not be confirmed');return r},
 async failures(term){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_notification_failures',{p_term_id:term});const r=data as unknown as{items:Failure[]};if(error||!r||!Array.isArray(r.items)||r.items.length>50||!r.items.every(j=>uuid(j.id)&&Number.isSafeInteger(j.version)&&['pending','claimed','failed'].includes(j.state)&&Number.isSafeInteger(j.attempts)&&j.attempts>=0&&[null,'dispatch_failed','lease_expired'].includes(j.code)&&Number.isFinite(Date.parse(j.nextAt))))throw Error();return r.items},
 async problems(term){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_delivery_problems' as never,{p_term_id:term} as never);const r=data as unknown as DeliveryProblems;if(error||!r||!Array.isArray(r.items)||r.items.length>50||!r.items.every(validProblem)||!Array.isArray(r.setup)||r.setup.length>10||!r.setup.every(validSetup))throw Error();return{items:r.items.map(p=>({...p,names:p.names??[]})),setup:r.setup}},
 async run(input,key){try{const c=await ready;if(!c)throw Error();const response=input.kind==='read'?await c.rpc('set_notification_group_read',{p_notification_id:input.id,p_read:input.read,p_expected_version:input.version,p_request_id:key,p_expected_snapshot:input.snapshot??''}):input.kind==='preference'?await c.rpc('set_notification_preference',{p_term_id:input.term,p_mode:input.mode,p_expected_version:input.version,p_request_id:key}):await c.rpc('retry_notification_job',{p_term_id:input.term,p_job_id:input.id,p_expected_version:input.version,p_reason:input.reason,p_request_id:key});if(response.error)return{ok:false,error:mapCommandError(response.error)};const r=response.data as unknown as{version:number;id?:string;read?:boolean;mode?:string};if(!r||!Number.isSafeInteger(r.version)||r.version<=input.version||(input.kind==='read'&&(r.id!==input.id||r.read!==input.read))||(input.kind==='preference'&&r.mode!==input.mode)||(input.kind==='retry'&&r.id!==input.id))throw Error();return{ok:true,value:r}}catch{return{ok:false,error:mapCommandError({code:'COMMAND_UNAVAILABLE'})}}}
}}
