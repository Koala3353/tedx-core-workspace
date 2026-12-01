import type {createSupabaseClient} from '../../lib/supabase'
import type {Json} from '../../lib/database.types'

// ---------- Legacy paged search (search_workspace(p_term_id,p_query,p_filters,p_cursor)) ----------
// Kept so the harness and any old caller still type-check; new code uses `find`.
export const searchKinds=['task','deliverable','request','guide','glossary','contact']as const
export type SearchKind=typeof searchKinds[number]
export type SearchRow={id:string;kind:SearchKind;title:string;reference:string|null;termId:string;termLabel:string;href:string;matchedAlias?:string|null}
export type SearchResult={items:SearchRow[];total:number;nextCursor:{after:string;kind:SearchKind;scope:string}|null}

// ---------- Ranked search (search_workspace(p_term,p_query,p_limit,p_kinds)) ----------
export const findKinds=['task','deliverable','request','person','committee','guide','glossary','announcement','event','file','link']as const
export type FindKind=typeof findKinds[number]
/** Why a row ranks where it does. Shown as a small hint ("Assigned to you"). */
export type FindReason='reference'|'assigned'|'collaborating'|'created'|'owner'|'committee'|'recent'|'soon'|'match'
export type FindRow={kind:FindKind;id:string;title:string;subtitle:string;href:string;rank:number;reason:FindReason;reference:string|null;state:string|null;dueOn:string|null}
export type FindOptions={limit?:number;kinds?:readonly FindKind[];signal?:AbortSignal}

export interface SearchApi{
 terms?(term:string):Promise<{id:string;label:string}[]>
 read(term:string,query:string,kind:string,cursor:SearchResult['nextCursor']):Promise<SearchResult>
 /** Ranked, personal, permission-filtered search. Empty query returns the caller's open work, soonest due first. */
 find?(term:string,query:string,options?:FindOptions):Promise<FindRow[]>
}
export class SearchError extends Error{constructor(public denied:boolean){super('Search unavailable')}}

const uuid=(x:unknown)=>typeof x==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(x)
const reasons:readonly FindReason[]=['reference','assigned','collaborating','created','owner','committee','recent','soon','match']
/** Same-origin app paths only: a result can never send someone off the workspace. */
const safeHref=(x:unknown)=>typeof x==='string'&&/^\/(?!\/)[^\s\\]*$/.test(x)&&x.length<=400
function canonicalHref(r:SearchRow){const suffix='term='+r.termId;switch(r.kind){case'task':return'/tasks/'+r.id+'?'+suffix;case'deliverable':return'/deliverables/'+r.id+'?'+suffix;case'request':return'/requests/'+r.termId+'/'+r.id+'?'+suffix;case'contact':return'/people?contact='+r.id+'&'+suffix;default:return'/resources?resource='+r.id+'&'+suffix}}
function validReference(r:SearchRow){if(r.reference===null)return true;if(typeof r.reference!=='string')return false;return r.kind==='task'?/^TASK-[0-9]{3,}$/.test(r.reference):r.kind==='deliverable'?/^DEL-[0-9]{3,}$/.test(r.reference):r.kind==='request'&&/^[A-Z][A-Z0-9_-]{0,39}-[0-9]{3,}$/.test(r.reference)}

type Raw={kind?:unknown;id?:unknown;title?:unknown;subtitle?:unknown;href?:unknown;rank?:unknown;reason?:unknown;reference?:unknown;state?:unknown;due_on?:unknown}
/** Server rows to FindRow, dropping anything malformed rather than failing the whole search. */
export function toFindRows(data:unknown):FindRow[]{
 if(!Array.isArray(data))throw new SearchError(false)
 const out:FindRow[]=[]
 for(const r of data as Raw[]){
  if(!r||typeof r!=='object'||!uuid(r.id)||!(findKinds as readonly unknown[]).includes(r.kind)||typeof r.title!=='string'||!r.title.trim()||!safeHref(r.href))continue
  out.push({kind:r.kind as FindKind,id:r.id as string,title:r.title,subtitle:typeof r.subtitle==='string'?r.subtitle:'',href:r.href as string,
   rank:typeof r.rank==='number'&&Number.isFinite(r.rank)?r.rank:0,reason:(reasons as readonly unknown[]).includes(r.reason)?r.reason as FindReason:'match',
   reference:typeof r.reference==='string'&&r.reference?r.reference:null,state:typeof r.state==='string'&&r.state?r.state:null,
   dueOn:typeof r.due_on==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(r.due_on)?r.due_on:null})
 }
 return out
}

/** The old paged results in the new shape: used only until the ranked function is deployed. */
export function legacyToFind(rows:SearchRow[]):FindRow[]{
 return rows.map((r,i)=>({kind:r.kind==='contact'?'person':r.kind,id:r.id,title:r.title,subtitle:'',href:r.href,rank:rows.length-i,reason:'match',reference:r.reference,state:null,dueOn:null}))
}

type RpcBuilder=PromiseLike<{data:unknown;error:{code?:string;message?:string}|null}>&{abortSignal(signal:AbortSignal):RpcBuilder}
type Rpc=(name:string,args:Record<string,unknown>)=>RpcBuilder
const missingFunction=(code?:string)=>code==='PGRST202'||code==='42883'||code==='PGRST203'

export function createSearchApi(ready:ReturnType<typeof createSupabaseClient>):SearchApi{
 let ranked=true
 const api:SearchApi={async terms(term){const c=await ready;if(!c)throw new SearchError(false);const{data,error}=await c.rpc('read_search_terms',{p_term_id:term});if(error)throw new SearchError(error.code==='42501');if(!Array.isArray(data)||!data.every(t=>t&&typeof t==='object'&&!Array.isArray(t)&&uuid(t.id)&&typeof t.label==='string'))throw new SearchError(false);return data as {id:string;label:string}[]},async read(term,query,kind,cursor){const c=await ready;if(!c)throw new SearchError(false);const{data,error}=await c.rpc('search_workspace',{p_term_id:term,p_query:query,p_filters:{kind},p_cursor:cursor as Json});if(error)throw new SearchError(error.code==='42501');const v=data as unknown as SearchResult;
 if(!v||!Array.isArray(v.items)||v.items.length>20||!Number.isSafeInteger(v.total)||v.total<0||!v.items.every(r=>r&&uuid(r.id)&&searchKinds.includes(r.kind)&&r.termId===term&&typeof r.title==='string'&&typeof r.termLabel==='string'&&(r.matchedAlias==null||typeof r.matchedAlias==='string')&&validReference(r)&&r.href===canonicalHref(r))||v.nextCursor!==null&&(!uuid(v.nextCursor.after)||!searchKinds.includes(v.nextCursor.kind)||!/^[0-9a-f]{64}$/.test(v.nextCursor.scope)))throw new SearchError(false);return v},
 async find(term,query,options={}){
  const c=await ready;if(!c)throw new SearchError(false)
  const q=query.trim().slice(0,120),limit=Math.min(Math.max(Math.trunc(options.limit??20),1),50)
  const kinds=options.kinds?.length?[...new Set(options.kinds)]:null
  if(ranked){
   const rpc=(c.rpc.bind(c)as unknown as Rpc)
   let call=rpc('search_workspace',{p_term:term,p_query:q,p_limit:limit,p_kinds:kinds})
   if(options.signal)call=call.abortSignal(options.signal)
   const{data,error}=await call
   if(!error)return toFindRows(data)
   if(!missingFunction(error.code))throw new SearchError(error.code==='42501')
   // The ranked function is not deployed yet: fall back to the paged search for the rest of the session.
   ranked=false
  }
  if(q.length<2)return[]
  const legacyKind=kinds&&kinds.length===1?(kinds[0]==='person'?'contact':kinds[0]):'all'
  if(legacyKind!=='all'&&!(searchKinds as readonly string[]).includes(legacyKind))return[]
  const v=await api.read(term,q,legacyKind,null)
  return legacyToFind(v.items).filter(r=>!kinds||kinds.includes(r.kind)).slice(0,limit)
 }}
 return api
}
