import type {createSupabaseClient} from '../../lib/supabase'

// The live catalog of the Logistics inventory sheet, read through the `inventory-sheet` edge function. Read only:
// borrowing is a workspace request to Logistics, who update the sheet themselves.

export type SheetItem={id:string;code:string;title:string;section:string;special:boolean;qtyText:string;qty:number|null
  location:string;category:string;notes:string}
export type SheetMe={steward:boolean;sheetUrl:string|null}
export type SheetCatalog={items:SheetItem[];fetchedAt:string;me:SheetMe}
export type SheetFailureCode='offline'|'denied'|'not_configured'|'sheet_setup'|'timeout'|'busy'|'invalid'|'rejected'|'unreachable'|'unavailable'

export class SheetError extends Error {
  constructor(readonly code:SheetFailureCode,readonly detail:string|null=null){super(code)}
}

const known:SheetFailureCode[]=['denied','not_configured','sheet_setup','timeout','busy','invalid','rejected','unreachable','unavailable']
const asCode=(v:unknown):SheetFailureCode=>known.includes(v as SheetFailureCode)?v as SheetFailureCode:'unavailable'

// Friendly copy for each failure. `detail` is the sheet's own message when it is safe to show.
export function sheetProblem(error:unknown):string{
  const e=error instanceof SheetError?error:new SheetError('unavailable')
  switch(e.code){
    case 'offline':return 'You seem to be offline. Check your connection and try again.'
    case 'denied':return 'Only people on this term\'s roster can use inventory. Sign in again if this looks wrong.'
    case 'not_configured':return 'The inventory sheet connection isn\'t set up yet. Ask the workspace admin.'
    case 'sheet_setup':return 'The inventory sheet is still being set up. Please try again later or ask Logistics.'
    case 'timeout':return 'The inventory sheet is taking too long. Please try again in a moment.'
    case 'busy':return 'The inventory sheet is busy right now. Please try again in a moment.'
    case 'rejected':return e.detail??'The inventory sheet couldn\'t be read. Try again, or ask Logistics.'
    default:return 'Couldn\'t reach the inventory sheet. Try again.'
  }
}

export function createSheetApi(ready:ReturnType<typeof createSupabaseClient>,supabaseUrl:string,publishableKey:string){
  const endpoint=supabaseUrl.replace(/\/$/,'')+'/functions/v1/inventory-sheet'
  async function call<T>(body:Record<string,unknown>):Promise<T>{
    const client=await ready
    if(!client)throw new SheetError('unavailable')
    if(typeof navigator!=='undefined'&&navigator.onLine===false)throw new SheetError('offline')
    const {data}=await client.auth.getSession()
    const token=data.session?.access_token
    if(!token)throw new SheetError('denied')
    let response:Response
    try{
      response=await fetch(endpoint,{method:'POST',cache:'no-store',credentials:'omit',
        headers:{Authorization:'Bearer '+token,apikey:publishableKey,'Content-Type':'application/json'},body:JSON.stringify(body)})
    }catch{throw new SheetError('unreachable')}
    const value=await response.json().catch(()=>null) as {error?:{code?:unknown;message?:unknown}}|null
    if(!response.ok||!value||value.error){
      if(response.status===404)throw new SheetError('not_configured')
      throw new SheetError(response.status===401?'denied':asCode(value?.error?.code),typeof value?.error?.message==='string'?value.error.message:null)
    }
    return value as T
  }
  return {list:()=>call<SheetCatalog>({action:'list'})}
}
export type SheetApi=ReturnType<typeof createSheetApi>
