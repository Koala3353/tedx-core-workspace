import { isUuid as uuid } from '../../lib/uuid'
import type {NotificationRulesApi} from '../admin/notifications/rules-api'
import {lazyApi} from '../../lib/lazyApi'
import type {createSupabaseClient} from '../../lib/supabase'
import {createTelegramApi,telegramBotName,type TelegramApi} from '../integrations/telegram/api'
import type {EmailDigestApi} from '../integrations/email/api'
import type {PushApi} from './push'
import{mapCommandError,type CommandResult}from '../../lib/commands'
/** kind: set for updates beyond tasks and deliverables (migration 20261208120000), e.g. 'developer.report', 'feature.status', 'announcement', 'review.waiting', 'handoff.proposed', 'request'. */
export type NotificationRow={id:string;version:number;kind?:string;label:string;href:string;actionable:boolean;state:string;read:boolean;at:string;count?:number;action?:string;digestDay?:string|null;snapshot?:string;subject?:string;owner?:string;dueOn?:string|null;reference?:string|null}
export type NotificationPage={items:NotificationRow[];unread:number;hasMore:boolean;preference:{mode:string;version:number};canManage:boolean}
export type Failure={id:string;version:number;state:string;attempts:number;code:string|null;nextAt:string}
export type NotificationCommand={kind:'read';id:string;read:boolean;version:number;snapshot?:string}|{kind:'preference';term:string;mode:string;version:number}|{kind:'retry';term:string;id:string;version:number;reason:string}
/** Email, Telegram and device delivery problems from the last 7 days, grouped by reason (admins only). */
export type DeliveryProblem={channel:'email'|'telegram'|'device';reason:string;count:number;people:number;names:string[];lastAt:string}
/** Setup checks: email or Telegram not set up, paused, or not run recently. */
export type DeliverySetup={channel:'email'|'telegram';code:string;at:string|null}
export type DeliveryProblems={items:DeliveryProblem[];setup:DeliverySetup[]}
/** Switch groups in Settings > Alerts (migration 20261208120000). Off: no email, Telegram or device alert; still under the bell. */
export type NotificationKindGroup='requests'|'reviews'|'handoffs'|'announcements'|'feature_requests'|'developer'
export type NotificationKindSetting={group:NotificationKindGroup;enabled:boolean}
export interface NotificationKindsApi{read(term:string):Promise<NotificationKindSetting[]>;set(term:string,group:NotificationKindGroup,enabled:boolean):Promise<void>}
/** Alert settings by topic and channel (migration 20261227100000). Every call resolves to null while that migration is not live yet. */
export type AlertPreset='needs_me'|'everything'|'daily'
export type AlertTiming='now'|'morning'|'week'|'off'
export type AlertChannel='email'|'telegram'|'device'
export type AlertTopic='assigned'|'deadlines'|'reviews'|'requests'|'handoffs'|'answers'|'comments'|'changes'|'helping'|'announcements'|'calendar'|'team'|'feature_requests'|'developer'|'daily'|'weekly'
/** null: this topic never goes to that channel. */
export type AlertTopicSetting={topic:AlertTopic;email:boolean|null;telegram:boolean|null;device:boolean|null}
/** leads: this person heads a committee or is a PM, so their Monday summary covers the committees too. */
export type AlertPlan={preset:AlertPreset|null;timing:AlertTiming;leads:boolean;topics:AlertTopicSetting[]}
export type TestEmailResult='queued'|'limited'|'off'|'unavailable'|'failed'
export interface AlertPlanApi{
 read(term:string):Promise<AlertPlan|null>
 setPreset(term:string,preset:AlertPreset):Promise<AlertPlan|null>
 setTiming(term:string,timing:AlertTiming):Promise<AlertPlan|null>
 setTopics(term:string,topics:AlertTopic[],channel:AlertChannel,enabled:boolean):Promise<AlertPlan|null>
 testEmail(term:string):Promise<TestEmailResult>
}
export interface NotificationsApi{plan?:AlertPlanApi;rules?:NotificationRulesApi;kinds?:NotificationKindsApi;telegram?:TelegramApi;email?:EmailDigestApi;push?:PushApi;read(term:string,page:number):Promise<NotificationPage>;failures(term:string):Promise<Failure[]>;problems?(term:string):Promise<DeliveryProblems>;run(command:NotificationCommand,key:string):Promise<CommandResult<{version:number}>>;
 /** Mark every unread update read (ids omitted), or Undo: mark exactly these ids unread. Migration 20261208150000. */
 markAll?(term:string,read:boolean,ids:string[]|null,key:string):Promise<CommandResult<{ids:string[];count:number}>>}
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
export const safeNotificationHref=(v:unknown)=>typeof v==='string'&&(/^\/(tasks|deliverables|working-together|announcements|feature-requests|developer\/requests)\/[0-9a-f-]{36}$|^\/working-together\/handoffs\/[0-9a-f-]{36}$|^\/(requests|reviews|finance|finance\/reviews|publicity)\/[0-9a-f-]{36}\/[0-9a-f-]{36}$/i.test(v)||/^\/(developer(\?view=(inbox|errors))?|calendar(\?month=\d{4}-\d{2})?|committee|account)$/.test(v))
const knownLabels=['Committee agreement update','Handoff update','Restricted request update','You were mentioned','You were mentioned in permitted work','Task assignment or progress update','Deliverable review update','Work due reminder','Overdue work reminder']
/** Fixed labels for work updates; updates with a kind carry their own short label. */
const validLabel=(n:NotificationRow)=>knownLabels.includes(n.label)||(typeof n.kind==='string'&&/^[a-z_]{2,20}(\.[a-z_]{2,30})?$/.test(n.kind)&&typeof n.label==='string'&&n.label.length>0&&n.label.length<=120)
const kindGroups:readonly NotificationKindGroup[]=['requests','reviews','handoffs','announcements','feature_requests','developer']
export function createNotificationsApi(ready:ReturnType<typeof createSupabaseClient>,telegram?:TelegramApi,email?:EmailDigestApi,push?:PushApi):NotificationsApi{const serverTelegram=telegram?()=>telegram:runtimeTelegram(ready);return{
 rules:lazyApi<NotificationRulesApi>(()=>import('../admin/notifications/rules-api').then(m=>m.createNotificationRulesApi(ready))),
 plan:lazyApi<AlertPlanApi>(()=>import('./alertPlan').then(m=>m.createAlertPlanApi(ready))),
 kinds:{
  async read(term){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_notification_kinds' as never,{p_term_id:term} as never);const r=data as unknown as{groups?:NotificationKindSetting[]};if(error||!r||!Array.isArray(r.groups)||!r.groups.every(g=>kindGroups.includes(g.group)&&typeof g.enabled==='boolean'))throw Error();return r.groups},
  async set(term,group,enabled){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('set_notification_kind' as never,{p_term_id:term,p_group:group,p_enabled:enabled} as never);const r=data as unknown as{group?:string;enabled?:boolean};if(error||!r||r.group!==group||r.enabled!==enabled)throw Error()},
 },
 get telegram(){return serverTelegram()},
 ...(email?{email}:{}),
 ...(push?{push}:{}),
 async read(term,page){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_notification_groups',{p_term_id:term,p_page:page});const r=data as unknown as NotificationPage;if(error||!r||!Array.isArray(r.items)||r.items.length>20||!Number.isSafeInteger(r.unread)||r.unread<0||typeof r.hasMore!=='boolean'||typeof r.canManage!=='boolean'||!r.preference||!['immediate','digest','mute'].includes(r.preference.mode)||!Number.isSafeInteger(r.preference.version)||!r.items.every(n=>uuid(n.id)&&Number.isSafeInteger(n.version)&&n.version>0&&validLabel(n)&&safeNotificationHref(n.href)&&typeof n.read==='boolean'&&typeof n.actionable==='boolean'&&typeof n.state==='string'&&Number.isFinite(Date.parse(n.at))&&(n.digestDay===undefined||n.digestDay===null||/^\d{4}-\d{2}-\d{2}$/.test(n.digestDay))&&typeof n.snapshot==='string'&&/^[a-f0-9]{64}$/.test(n.snapshot)&&(n.subject===undefined||typeof n.subject==='string'&&n.subject.length<=500)&&(n.owner===undefined||typeof n.owner==='string'&&n.owner.length<=500)&&(n.dueOn===undefined||n.dueOn===null||/^\d{4}-\d{2}-\d{2}$/.test(n.dueOn))&&(n.reference===undefined||n.reference===null||/^(TASK|DEL)-[0-9]{3,16}$/.test(n.reference))&&(n.count===undefined||Number.isSafeInteger(n.count)&&n.count>0)&&(n.action===undefined||['Open task and update progress','Open deliverable and check submission','Open handoff and review response','Open agreement and review response','Open request and review current decision','Open current update','Open task and start work','Open task and resume work','Open task and send for review','Open task and accept evidence','Open task and complete work','Open task and check blockers','Open task and check progress','Open deliverable and send for review','Open deliverable and accept submission','Open deliverable and check readiness','Open deliverable and reopen review'].includes(n.action))))throw Error('Current notifications could not be confirmed');return r},
 async failures(term){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_notification_failures',{p_term_id:term});const r=data as unknown as{items:Failure[]};if(error||!r||!Array.isArray(r.items)||r.items.length>50||!r.items.every(j=>uuid(j.id)&&Number.isSafeInteger(j.version)&&['pending','claimed','failed'].includes(j.state)&&Number.isSafeInteger(j.attempts)&&j.attempts>=0&&[null,'dispatch_failed','lease_expired'].includes(j.code)&&Number.isFinite(Date.parse(j.nextAt))))throw Error();return r.items},
 async problems(term){const c=await ready;if(!c)throw Error();const{data,error}=await c.rpc('read_delivery_problems' as never,{p_term_id:term} as never);const r=data as unknown as DeliveryProblems;if(error||!r||!Array.isArray(r.items)||r.items.length>50||!r.items.every(validProblem)||!Array.isArray(r.setup)||r.setup.length>10||!r.setup.every(validSetup))throw Error();return{items:r.items.map(p=>({...p,names:p.names??[]})),setup:r.setup}},
 async markAll(term,read,ids,key){try{const c=await ready;if(!c)throw Error();const response=await c.rpc('set_notifications_read' as never,{p_term_id:term,p_read:read,p_ids:ids,p_request_id:key} as never);if(response.error)return{ok:false,error:mapCommandError(response.error)};const r=response.data as unknown as{read?:boolean;ids?:unknown;count?:unknown};if(!r||r.read!==read||!Array.isArray(r.ids)||!r.ids.every(uuid)||!Number.isSafeInteger(r.count)||r.count!==r.ids.length)throw Error();return{ok:true,value:{ids:r.ids as string[],count:r.count as number}}}catch{return{ok:false,error:mapCommandError({code:'COMMAND_UNAVAILABLE'})}}},
 async run(input,key){try{const c=await ready;if(!c)throw Error();const response=input.kind==='read'?await c.rpc('set_notification_group_read',{p_notification_id:input.id,p_read:input.read,p_expected_version:input.version,p_request_id:key,p_expected_snapshot:input.snapshot??''}):input.kind==='preference'?await c.rpc('set_notification_preference',{p_term_id:input.term,p_mode:input.mode,p_expected_version:input.version,p_request_id:key}):await c.rpc('retry_notification_job',{p_term_id:input.term,p_job_id:input.id,p_expected_version:input.version,p_reason:input.reason,p_request_id:key});if(response.error)return{ok:false,error:mapCommandError(response.error)};const r=response.data as unknown as{version:number;id?:string;read?:boolean;mode?:string};if(!r||!Number.isSafeInteger(r.version)||r.version<=input.version||(input.kind==='read'&&(r.id!==input.id||r.read!==input.read))||(input.kind==='preference'&&r.mode!==input.mode)||(input.kind==='retry'&&r.id!==input.id))throw Error();return{ok:true,value:r}}catch{return{ok:false,error:mapCommandError({code:'COMMAND_UNAVAILABLE'})}}}
}}
