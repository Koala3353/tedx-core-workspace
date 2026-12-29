import type {createSupabaseClient} from '../../lib/supabase'
import {mapCommandError,type CommandResult} from '../../lib/commands'
export type Bulletin={version:1|2;title:string;body:string;requiredAck:boolean;pinned:boolean;expiresAt:string;attachments?:string[];guests?:string[]}
/** `people` is how many others the announcement reaches. */
export type Target={kind:'term'|'unit';id:string;name:string;people?:number;/** The Telegram group that gets it too. */telegram?:string}
export type Options={targets:Target[];attachments:{id:string;name:string;workTitle:string}[];guests:{id:string;name:string;expiresAt:string}[]}
export type Announcement={id:string;revisionId:string;materialRevisionId:string;version:number;title:string;body?:string;requiredAck:boolean;acknowledged:boolean;acknowledgedAt:string|null;pinned:boolean;expired:boolean;expiresAt:string;publishedAt:string;editedAt?:string|null;publisherName:string;audience:{kind:'core'|'unit'|'shared';id:string|null;name:string};attachments:{assetId:string;workId:string;name:string}[]
 /** Only for people who can change it: what they would edit, and how many people have confirmed it. */
 edit?:Bulletin;confirmed?:{done:number;of:number}}
export type AnnouncementPage={items:Announcement[];total:number;pinnedCount:number;page:number;hasMore:boolean}
export type AnnouncementCommand=
 |{action:'post';term:string;target:Pick<Target,'kind'|'id'>;definition:Bulletin}
 |{action:'edit';term:string;id:string;definition:Bulletin;version:number}
 |{action:'remove';term:string;id:string}
 |{action:'ack';term:string;id:string;materialRevisionId:string;version:number}
export type PublisherAccess={publishers:{membershipId:string;name:string;targetKind:'term'|'unit';targetId:string;audience:string;allowedBy:string;allowedAt:string|null}[];people:{membershipId:string;name:string}[];audiences:{kind:'term'|'unit';id:string;name:string}[]}
export type PublisherCommand={term:string;membershipId:string;targetKind:'term'|'unit';targetId:string;allow:boolean}
export interface AnnouncementsApi{publishers?(term:string):Promise<PublisherAccess|null>;setPublisher?(command:PublisherCommand,key:string):Promise<CommandResult<PublisherAccess>>;list(term:string,page?:number,query?:string):Promise<AnnouncementPage>;detail(term:string,id:string):Promise<Announcement|null>;options(term:string):Promise<Options>;run(command:AnnouncementCommand,key:string):Promise<CommandResult<{version:number;id?:string}>>}
export class AnnouncementReadError extends Error{constructor(public denied:boolean){super('Announcements unavailable')}}
const uuid=(x:unknown):x is string=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
const integer=(x:unknown)=>Number.isSafeInteger(x)&&Number(x)>=0
const text=(x:unknown,max:number,lines=false)=>typeof x==='string'&&x.trim().length>0&&x.length<=max&&!/[<>]/.test(x)&&!Array.from(x).some(c=>!(lines&&c==='\n')&&(c.charCodeAt(0)<32||c.charCodeAt(0)===127))
export function validBulletin(x:unknown):x is Bulletin{if(!x||typeof x!=='object')return false;const d=x as Bulletin;return [1,2].includes(d.version)&&text(d.title,200)&&text(d.body,10000,true)&&typeof d.requiredAck==='boolean'&&typeof d.pinned==='boolean'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/.test(d.expiresAt)&&Number.isFinite(Date.parse(d.expiresAt))&&(d.version===1?d.attachments===undefined&&d.guests===undefined:Array.isArray(d.attachments)&&d.attachments.length<=10&&d.attachments.every(uuid)&&new Set(d.attachments).size===d.attachments.length&&Array.isArray(d.guests)&&d.guests.length<=20&&d.guests.every(uuid)&&new Set(d.guests).size===d.guests.length)}
function row(x:Announcement){return x&&uuid(x.id)&&uuid(x.revisionId)&&uuid(x.materialRevisionId)&&integer(x.version)&&x.version>0&&text(x.title,200)&&(x.body===undefined||text(x.body,10000,true))&&(x.edit===undefined||validBulletin(x.edit))&&(x.confirmed===undefined||integer(x.confirmed.done)&&integer(x.confirmed.of))&&typeof x.requiredAck==='boolean'&&typeof x.acknowledged==='boolean'&&(x.acknowledgedAt===null||Number.isFinite(Date.parse(x.acknowledgedAt)))&&typeof x.pinned==='boolean'&&typeof x.expired==='boolean'&&Number.isFinite(Date.parse(x.expiresAt))&&Number.isFinite(Date.parse(x.publishedAt))&&typeof x.publisherName==='string'&&x.audience&&['core','unit','shared'].includes(x.audience.kind)&&(x.audience.id===null||uuid(x.audience.id))&&typeof x.audience.name==='string'&&Array.isArray(x.attachments)&&x.attachments.every(a=>a&&uuid(a.assetId)&&uuid(a.workId)&&typeof a.name==='string')}
function publisherAccess(v:unknown):v is PublisherAccess{if(!v||typeof v!=='object')return false;const a=v as PublisherAccess;return Array.isArray(a.publishers)&&a.publishers.every(p=>p&&uuid(p.membershipId)&&typeof p.name==='string'&&['term','unit'].includes(p.targetKind)&&uuid(p.targetId)&&typeof p.audience==='string'&&typeof p.allowedBy==='string'&&(p.allowedAt===null||Number.isFinite(Date.parse(p.allowedAt))))&&Array.isArray(a.people)&&a.people.every(p=>p&&uuid(p.membershipId)&&typeof p.name==='string')&&Array.isArray(a.audiences)&&a.audiences.every(x=>x&&['term','unit'].includes(x.kind)&&uuid(x.id)&&typeof x.name==='string')}
export function createAnnouncementsApi(ready:ReturnType<typeof createSupabaseClient>):AnnouncementsApi{
 async function rpc(name:string,args:Record<string,unknown>){const c=await ready;if(!c)throw new AnnouncementReadError(false);const{data,error}=await c.rpc(name as never,args as never);if(error)throw error;return data as unknown}
 async function read<T>(name:string,args:Record<string,unknown>,validate:(v:T)=>boolean){try{const value=await rpc(name,args)as T;if(!validate(value))throw Error();return value}catch(e){throw new AnnouncementReadError((e as{code?:string}).code==='42501')}}
 return{
 /** Full admins only. Null when the caller can't manage publishers or the backend function is not deployed. */
 async publishers(term){try{const v=await rpc('read_announcement_publishers',{p_term_id:term});return publisherAccess(v)?v:null}catch{return null}},
 async setPublisher(c,key){try{const v=await rpc('set_announcement_publisher',{p_term_id:c.term,p_membership_id:c.membershipId,p_target_kind:c.targetKind,p_target_id:c.targetId,p_allow:c.allow,p_reason:c.allow?'Allowed from Announcements':'Stopped from Announcements',p_request_id:key});if(!publisherAccess(v))throw Error();return{ok:true,value:v}}catch(e){return{ok:false,error:mapCommandError(e)}}},
 list:(term,page=1,query='')=>read<AnnouncementPage>(query?'search_announcements':'read_announcements',query?{p_term_id:term,p_query:query,p_page:page}:{p_term_id:term,p_page:page},v=>!!v&&Array.isArray(v.items)&&v.items.length<=20&&v.items.every(row)&&integer(v.total)&&integer(v.pinnedCount)&&v.pinnedCount<=v.total&&v.page===page&&typeof v.hasMore==='boolean'),
 detail:(term,id)=>read<Announcement|null>('read_announcement',{p_term_id:term,p_announcement_id:id},v=>v===null||row(v)&&typeof v.body==='string'),
 options:term=>read<Options>('read_announcement_publishing_options',{p_term_id:term},v=>!!v&&Array.isArray(v.targets)&&v.targets.every(t=>t&&['term','unit'].includes(t.kind)&&uuid(t.id)&&typeof t.name==='string')&&Array.isArray(v.attachments)&&v.attachments.every(a=>a&&uuid(a.id)&&typeof a.name==='string'&&typeof a.workTitle==='string')&&Array.isArray(v.guests)&&v.guests.every(g=>g&&uuid(g.id)&&typeof g.name==='string'&&Number.isFinite(Date.parse(g.expiresAt)))),
 async run(c,key){
  if((c.action==='post'||c.action==='edit')&&!validBulletin(c.definition))return{ok:false,error:mapCommandError({code:'22023'})}
  try{
   const value=await(c.action==='post'?rpc('post_announcement',{p_term_id:c.term,p_target_kind:c.target.kind,p_target_id:c.target.id,p_definition:c.definition,p_request_id:key})
    :c.action==='edit'?rpc('edit_announcement',{p_term_id:c.term,p_announcement_id:c.id,p_definition:c.definition,p_expected_version:c.version,p_request_id:key})
    :c.action==='remove'?rpc('remove_announcement',{p_term_id:c.term,p_announcement_id:c.id,p_request_id:key})
    :rpc('acknowledge_announcement',{p_term_id:c.term,p_announcement_id:c.id,p_material_revision_id:c.materialRevisionId,p_expected_version:c.version,p_request_id:key}))as{version:number;id?:string;materialRevisionId?:string;acknowledgedAt?:string}
   if(!value||!integer(value.version)||value.version<1||(c.action==='ack'?!uuid(value.materialRevisionId)||!Number.isFinite(Date.parse(value.acknowledgedAt??'')):!uuid(value.id)))throw Error()
   return{ok:true,value}
  }catch(e){return{ok:false,error:mapCommandError(e)}}},
 }
}
