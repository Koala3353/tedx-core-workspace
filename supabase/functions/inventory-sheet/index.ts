import { inventorySheetHandler,type Actor } from './handler.ts'

declare const Deno:{env:{get(name:string):string|undefined};serve(handler:(request:Request)=>Promise<Response>):void}
const url=Deno.env.get('SUPABASE_URL')
const anon=Deno.env.get('SUPABASE_ANON_KEY')
const origin=Deno.env.get('APP_ORIGIN')
// The deployed Apps Script web app (".../macros/s/<id>/exec"). Set with `supabase secrets set INVENTORY_SCRIPT_URL=...`.
const scriptUrl=Deno.env.get('INVENTORY_SCRIPT_URL')
// Optional: the sheet link shown to Logistics heads, who add and edit items in the sheet itself.
const sheetUrl=Deno.env.get('INVENTORY_SHEET_URL')||null
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
const SCRIPT_TIMEOUT=25000

function allowedScriptHost(target:URL) {
  return target.protocol==='https:'&&(target.hostname==='script.google.com'||target.hostname==='script.googleusercontent.com')
}

// The one read: GET ?action=inventory. Apps Script answers with a 302 to script.googleusercontent.com, which
// serves the JSON. Redirects are followed by hand so they can only go to Google's script hosts.
// Stale-while-revalidate: the script takes 10 to 15 seconds, so a warm instance answers from a copy up to
// 60 seconds old at once, and a copy up to 15 minutes old while it fetches a fresh one in the background.
let cached:{at:number;data:unknown}|null=null
let refreshing:Promise<unknown>|null=null
async function readCatalog():Promise<unknown> {
  const age=cached?Date.now()-cached.at:Infinity
  if(cached&&age<60_000)return cached.data
  const fresh=refreshing??=fetchCatalog().then(data=>{cached={at:Date.now(),data};return data}).finally(()=>{refreshing=null})
  if(cached&&age<15*60_000){fresh.catch(()=>{});return cached.data}
  return fresh
}

async function fetchCatalog():Promise<unknown> {
  const signal=AbortSignal.timeout(SCRIPT_TIMEOUT)
  let target=new URL(scriptUrl!)
  target.searchParams.set('action','inventory')
  let response:Response
  try {
    response=await fetch(target,{method:'GET',redirect:'manual',signal})
    for(let hop=0;response.status>=300&&response.status<400;hop++) {
      const next=response.headers.get('location')
      await response.body?.cancel()
      if(!next||hop>=3)throw Error('redirect')
      target=new URL(next,target)
      if(!allowedScriptHost(target))throw Error('redirect')
      response=await fetch(target,{method:'GET',redirect:'manual',signal})
    }
  } catch(error) {
    throw Error(error instanceof DOMException&&error.name==='TimeoutError'?'timeout':'unreachable',{cause:error})
  }
  if(!response.ok)throw Error('unreachable')
  const text=await response.text()
  if(text.length>2_000_000)throw Error('unreachable')
  try {return JSON.parse(text)} catch {throw Error('unreachable')}
}

function configuredHandler() {
  if(!url||!anon||!origin||!scriptUrl)return null
  const script=new URL(scriptUrl)
  if(!allowedScriptHost(script)||!/^\/macros\/s\/[A-Za-z0-9_-]{20,200}\/exec$/.test(script.pathname))return null
  const source=url.replace(/\/$/,'')
  async function call(path:string,jwt:string,body?:unknown) {
    const response=await fetch(source+path,{method:body?'POST':'GET',redirect:'error',signal:AbortSignal.timeout(8000),
      headers:{Authorization:jwt,apikey:anon!,'Content-Type':'application/json'},body:body?JSON.stringify(body):undefined})
    if(response.status===401||response.status===403)return null
    if(!response.ok)throw Error('identity unavailable')
    return response.json()
  }
  return inventorySheetHandler({
    async identify(jwt):Promise<Actor|null> {
      const user=await call('/auth/v1/user',jwt)
      if(!user||!uuid.test(user.id))return null
      // Same check the app runs at sign-in. Inventory is for people on this term's roster, not invited guests.
      const context=await call('/rest/v1/rpc/resolve_auth_context',jwt,{})
      if(!context||context.state!=='authorized'||context.audience==='guest'
        ||typeof context.termId!=='string'||!uuid.test(context.termId))return null
      const capabilities:string[]=Array.isArray(context.capabilities)?context.capabilities:[]
      // Logistics heads and admins get the sheet link; Logistics adds and edits items in the sheet itself.
      const mine=await call('/rest/v1/rpc/read_my_committee_links',jwt,{p_term_id:context.termId,p_limit:1}).catch(()=>null)
      const units:{code?:unknown;name?:unknown;canManage?:unknown}[]=Array.isArray(mine?.units)?mine.units:[]
      const logistics=(u:typeof units[number])=>u.code==='LOG'||typeof u.name==='string'&&/logistic/i.test(u.name)
      return {id:user.id,steward:capabilities.includes('admin.configure')||units.some(u=>logistics(u)&&u.canManage===true)}
    },
    catalog:readCatalog,
  },{origin,sheetUrl})
}

// Fail closed until every secret is set.
const blocked=async()=>Response.json({error:{code:'not_configured'}},{status:503,headers:{'Cache-Control':'no-store'}})
let handler:ReturnType<typeof inventorySheetHandler>|null=null
try {handler=configuredHandler()} catch { /* Malformed configuration is held closed. */ }
Deno.serve(handler??blocked)
