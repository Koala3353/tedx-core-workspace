import type {CatalogApi,CatalogEntry} from '../requests/catalog/api'
import type {RequestsApi,RequestReceipt,RequestState} from '../requests/api'
import type {CommandError} from '../../lib/commands'
import type {SheetItem} from './sheetApi'

// Borrowing an item from the sheet is an ordinary workspace request to Logistics ("Request from another
// committee"). Logistics handles it in the workspace and updates the sheet themselves. The request title carries
// the item code in brackets, "(IT-001)", which is how an item finds its open requests again.
// The service is Logistics' "Borrow equipment" (stable key borrow_equipment, set up by
// supabase/snippets/setup-borrow-equipment.sql). Its form is filled in directly; any other matching service
// gets the details as text to copy.

/** Stable key of the Logistics borrowing service and its form fields. */
export const BORROW_SERVICE_KEY='borrow_equipment'

export type BorrowDraft={item:SheetItem;qty:number;pickup:string;giveBack:string;purpose?:string;notes?:string}
export type ItemRequest={id:string;termId:string;state:RequestState;trackingId:string|null;title:string}

const logistics=(e:CatalogEntry)=>/logistic/i.test(e.receivingUnit??'')
const aboutEquipment=(e:CatalogEntry)=>/equip|borrow|inventor|loan/i.test(e.key+' '+e.label+' '+e.need)

/** The open service for borrowing equipment: borrow_equipment, else Logistics' own, else any equipment service. Null if none. */
export async function findBorrowService(catalog:CatalogApi,termId:string):Promise<CatalogEntry|null>{
  const open=((await catalog.read(termId))??[]).filter(e=>e.liveEnabled&&e.serviceReady)
  const equipment=open.filter(aboutEquipment)
  return open.find(e=>e.key===BORROW_SERVICE_KEY)??equipment.find(logistics)??equipment[0]??null
}

export const requestTitle=(d:BorrowDraft)=>`Borrow ${d.item.title} (${d.item.code||d.item.id.slice(0,13)}) x${d.qty}`.slice(0,240)

export function requestDetails(d:BorrowDraft){
  return [`Item: ${d.item.title}`,d.item.code?`Code: ${d.item.code}`:'',`Quantity: ${d.qty}`,d.item.location?`Kept in: ${d.item.location}`:'',
    `Pickup: ${d.pickup}`,`Return: ${d.giveBack}`,d.purpose?.trim()?`For: ${d.purpose.trim()}`:'',d.notes?.trim()?`Notes: ${d.notes.trim()}`:'',
    d.item.special?'Needs Logistics\' OK (Special Inventory)':''].filter(Boolean).join('\n')
}

const itemsAnswer=(d:BorrowDraft)=>`${d.item.title} (${d.item.code||d.item.id.slice(0,13)})`.slice(0,500)
const notesAnswer=(d:BorrowDraft)=>[d.notes?.trim()??'',d.item.location?`Kept in: ${d.item.location}`:'',d.item.special?'Needs Logistics\' OK (Special Inventory)':''].filter(Boolean).join('\n').slice(0,2000)

/** Answers for the borrow_equipment form (keys from supabase/snippets/setup-borrow-equipment.sql). */
export function borrowValues(d:BorrowDraft):Record<string,string|number>{
  const v:Record<string,string|number>={items:itemsAnswer(d),how_many:d.qty,pickup_date:d.pickup,return_date:d.giveBack,purpose:(d.purpose??'').replace(/\n/g,' ').trim().slice(0,300)}
  const notes=notesAnswer(d);if(notes)v.notes=notes
  return v
}

/** Keys that make a retry of the same send safe: the same create and submit are never applied twice. */
export type BorrowSend={createKey:string;submitKey:string|null;created:RequestReceipt|null}
export const newBorrowSend=():BorrowSend=>({createKey:crypto.randomUUID(),submitKey:null,created:null})
export type BorrowResult={ok:true;receipt:RequestReceipt}|{ok:false;error:CommandError;draftId:string|null}

/** Creates the draft (once), then submits it with the answers, in one step. `send` keeps the keys between tries. */
export async function sendBorrowRequest(api:RequestsApi,service:CatalogEntry,termId:string,d:BorrowDraft,send:BorrowSend):Promise<BorrowResult>{
  const title=requestTitle(d)
  if(!send.created){
    const r=await api.run({kind:'create',termId,typeId:service.id,formVersionId:service.formVersionId,workflowVersionId:service.workflowVersionId,title},send.createKey)
    if(!r.ok){if(!r.error.retryable)send.createKey=crypto.randomUUID();return {ok:false,error:r.error,draftId:null}}
    send.created=r.value
  }
  send.submitKey??=crypto.randomUUID()
  const r=await api.run({kind:'submit',input:{id:send.created.requestId,values:borrowValues(d),centavos:null,requestedOn:d.pickup,title,version:send.created.version}},send.submitKey)
  if(!r.ok){if(!r.error.retryable)send.submitKey=null;return {ok:false,error:r.error,draftId:send.created.requestId}}
  return {ok:true,receipt:r.value}
}

/** Opens the new-request page for the service with the title and needed-by date filled in. The borrow_equipment
 *  form gets the item, code, quantity and dates as answers; any other service gets them as details to copy. */
export function borrowLink(service:Pick<CatalogEntry,'id'|'key'>|null,d:BorrowDraft){
  const q=new URLSearchParams({title:requestTitle(d),neededBy:d.pickup})
  if(service?.key===BORROW_SERVICE_KEY){
    for(const [k,v] of Object.entries(borrowValues(d)))if(v!==''&&!(k==='how_many'&&!d.qty))q.set('a.'+k,String(v))
  }else q.set('details',requestDetails(d))
  return service?'/requests/services/'+service.id+'/new?'+q.toString():'/requests?'+q.toString()
}

/** My requests that name a sheet item code, newest first per code. Reads the first two pages only. */
export async function requestsByItem(requests:RequestsApi,termId:string):Promise<Map<string,ItemRequest>>{
  const found=new Map<string,ItemRequest>()
  for(const page of [1,2]){
    const list=await requests.list(termId,page)
    if(!list)break
    for(const r of list.items){
      const code=/\((IT-\d+)\)/.exec(r.title)?.[1]
      if(code&&!found.has(code)&&r.state!=='cancelled')found.set(code,{id:r.id,termId:r.termId,state:r.state,trackingId:r.trackingId,title:r.title})
    }
    if(page*list.pageSize>=list.total)break
  }
  return found
}
