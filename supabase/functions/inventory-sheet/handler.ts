// Read-only inventory from the Logistics inventory sheet, through the sheet's Apps Script web app (INVENTORY_SCRIPT_URL).
// The sheet stays the single source of truth and this function writes nothing to it. The only script call is the
// public catalog read, GET ?action=inventory -> {ok,version,checkoutVersion,items:[{id,itemCode,inventorySection,
// requiresManualVerification,title,qty,location,category,notes}]}; errors come back as HTTP 200 {ok:false,error,code}.
// Borrowing goes through the workspace's own request to Logistics, who update the sheet themselves.

export type SheetItem={id:string;code:string;title:string;section:string;special:boolean;qtyText:string;qty:number|null
  location:string;category:string;notes:string}
export type Actor={id:string;steward:boolean}
export type ProxyRequest={action:'list'}

export interface InventoryBackend {
  identify(jwt:string):Promise<Actor|null>
  catalog():Promise<unknown>
}
export type InventoryConfig={origin:string;sheetUrl:string|null;now?:()=>Date}

const CONTROL=new RegExp('[\\x00-\\x08\\x0b\\x0c\\x0e-\\x1f\\x7f'+String.fromCharCode(0x2028,0x2029)+']','g')
const itemId=/^ITEM-[0-9a-f-]{36}$/i
const str=(v:unknown,max=500)=>typeof v==='string'?v.replace(CONTROL,'').replace(/\s+/g,' ').trim().slice(0,max):''
const isObject=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==='object'&&!Array.isArray(v)

export function parseRequest(body:unknown):ProxyRequest|null {
  return isObject(body)&&body.action==='list'?{action:'list'}:null
}

export function normalizeItem(v:unknown):SheetItem|null {
  if(!isObject(v))return null
  const id=str(v.id,120),title=str(v.title,200)
  if(!itemId.test(id)||!title)return null
  const qtyText=str(v.qty,40),lead=/^\s*(\d{1,6})\b/.exec(qtyText)
  return {id,code:str(v.itemCode,20),title,section:str(v.inventorySection,60)||'Inventory',special:v.requiresManualVerification===true,
    qtyText,qty:lead?Number(lead[1]):null,location:str(v.location,120),category:str(v.category,80),notes:str(v.notes,500)}
}

// Script error codes the person can act on. Anything else becomes a generic "try again".
const scriptProblems:Record<string,{code:string;status:number}>={SETUP_REQUIRED:{code:'sheet_setup',status:503}}
const safeMessage=(v:unknown)=>{const m=str(v,240);return m&&!/https?:|token|secret|exception|line \d/i.test(m)?m:null}

export function inventorySheetHandler(backend:InventoryBackend,config:InventoryConfig) {
  return async (request:Request)=>{
    const headers:Record<string,string>={'Cache-Control':'no-store, private','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Origin'}
    const reply=(value:unknown,status=200)=>Response.json(value,{status,headers})
    const fail=(code:string,status:number,message?:string|null)=>reply({error:{code,...(message?{message}:{})}},status)
    if(request.headers.get('origin')!==config.origin)return fail('denied',403)
    headers['Access-Control-Allow-Origin']=config.origin
    if(request.method==='OPTIONS')return new Response(null,{status:204,headers:{...headers,'Access-Control-Allow-Methods':'POST',
      'Access-Control-Allow-Headers':'authorization,apikey,x-client-info,content-type','Access-Control-Max-Age':'600'}})
    if(request.method!=='POST')return fail('invalid',405)
    const auth=request.headers.get('authorization')??''
    if(!/^Bearer [A-Za-z0-9._-]{20,4096}$/.test(auth))return fail('denied',401)
    const raw=await request.text()
    if(raw.length>32768)return fail('invalid',413)
    let parsed:ProxyRequest|null
    try {parsed=parseRequest(JSON.parse(raw))} catch {parsed=null}
    if(!parsed)return fail('invalid',400)
    let actor:Actor|null
    try {actor=await backend.identify(auth)} catch {return fail('unavailable',503)}
    if(!actor)return fail('denied',403)
    const me={steward:actor.steward,sheetUrl:actor.steward?config.sheetUrl:null}
    let value:unknown
    try {value=await backend.catalog()} catch(error) {
      return fail(error instanceof Error&&error.message==='timeout'?'timeout':'unreachable',504)
    }
    if(!isObject(value))return fail('unreachable',502)
    if(value.ok!==true) {
      const known=scriptProblems[str(value.code,40)]
      return fail(known?.code??(value.retryable===true?'busy':'rejected'),known?.status??(value.retryable===true?503:422),safeMessage(value.error))
    }
    if(!Array.isArray(value.items))return fail('unreachable',502)
    const items=value.items.map(normalizeItem).filter((i):i is SheetItem=>!!i)
    return reply({items,fetchedAt:(config.now?.()??new Date()).toISOString(),me})
  }
}
