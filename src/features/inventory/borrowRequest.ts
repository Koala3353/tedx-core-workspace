import type {CatalogApi,CatalogEntry} from '../requests/catalog/api'
import type {RequestsApi,RequestState} from '../requests/api'
import type {SheetItem} from './sheetApi'

// Borrowing an item from the sheet is an ordinary workspace request to Logistics ("Request from another
// committee"). Logistics handles it in the workspace and updates the sheet themselves. The request title carries
// the item code in brackets, "(IT-001)", which is how an item finds its open requests again.

export type BorrowDraft={item:SheetItem;qty:number;pickup:string;giveBack:string}
export type ItemRequest={id:string;termId:string;state:RequestState;trackingId:string|null;title:string}

const logistics=(e:CatalogEntry)=>/logistic/i.test(e.receivingUnit??'')
const aboutEquipment=(e:CatalogEntry)=>/equip|borrow|inventor|loan/i.test(e.key+' '+e.label+' '+e.need)

/** The open service for borrowing equipment: Logistics' own first, else any equipment service. Null if none. */
export async function findBorrowService(catalog:CatalogApi,termId:string):Promise<CatalogEntry|null>{
  const open=((await catalog.read(termId))??[]).filter(e=>e.liveEnabled&&e.serviceReady&&aboutEquipment(e))
  return open.find(logistics)??open[0]??null
}

export const requestTitle=(d:BorrowDraft)=>`Borrow ${d.item.title} (${d.item.code||d.item.id.slice(0,13)}) x${d.qty}`.slice(0,240)

export function requestDetails(d:BorrowDraft){
  return [`Item: ${d.item.title}`,d.item.code?`Code: ${d.item.code}`:'',`Quantity: ${d.qty}`,d.item.location?`Kept in: ${d.item.location}`:'',
    `Pickup: ${d.pickup}`,`Return: ${d.giveBack}`,d.item.special?'Needs Logistics\' OK (Special Inventory)':''].filter(Boolean).join('\n')
}

/** Opens the existing new-request page for the service, with the title, needed-by date and item details filled in. */
export function borrowLink(serviceId:string|null,d:BorrowDraft){
  const q=new URLSearchParams({title:requestTitle(d),neededBy:d.pickup,details:requestDetails(d)})
  return serviceId?'/requests/services/'+serviceId+'/new?'+q.toString():'/requests?'+q.toString()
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
