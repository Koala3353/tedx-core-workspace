import type {CatalogApi,CatalogEntry} from '../requests/catalog/api'
import type {RequestsApi,RequestState} from '../requests/api'
import type {SheetItem} from './sheetApi'

// Borrowing an item from the sheet is an ordinary workspace request to Logistics ("Request from another
// committee"). Logistics handles it in the workspace and updates the sheet themselves. The request title carries
// the item code in brackets, "(IT-001)", which is how an item finds its open requests again.
// The service is Logistics' "Borrow equipment" (stable key borrow_equipment, set up by
// supabase/snippets/setup-borrow-equipment.sql). Its form is filled in directly; any other matching service
// gets the details as text to copy.

/** Stable key of the Logistics borrowing service and its form fields. */
export const BORROW_SERVICE_KEY='borrow_equipment'

export type BorrowDraft={item:SheetItem;qty:number;pickup:string;giveBack:string}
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
    `Pickup: ${d.pickup}`,`Return: ${d.giveBack}`,d.item.special?'Needs Logistics\' OK (Special Inventory)':''].filter(Boolean).join('\n')
}

/** Opens the new-request page for the service with the title and needed-by date filled in. The borrow_equipment
 *  form gets the item, code, quantity and dates as answers; any other service gets them as details to copy. */
export function borrowLink(service:Pick<CatalogEntry,'id'|'key'>|null,d:BorrowDraft){
  const q=new URLSearchParams({title:requestTitle(d),neededBy:d.pickup})
  if(service?.key===BORROW_SERVICE_KEY){
    const code=d.item.code||d.item.id.slice(0,13)
    q.set('a.items',`${d.item.title} (${code})`);q.set('a.how_many',String(d.qty));q.set('a.pickup_date',d.pickup);q.set('a.return_date',d.giveBack)
    const notes=[d.item.location?`Kept in: ${d.item.location}`:'',d.item.special?'Needs Logistics\' OK (Special Inventory)':''].filter(Boolean).join('\n')
    if(notes)q.set('a.notes',notes)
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
