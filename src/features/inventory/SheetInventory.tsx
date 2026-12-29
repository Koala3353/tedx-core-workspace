import {useCallback,useEffect,useMemo,useRef,useState} from 'react'
import {Link,useNavigate} from 'react-router'
import {ExternalLink,Package,RefreshCw} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {Button,SelectField,Sheet,SheetActions,StatusPill,TextAreaField,TextField,announce,focusFirstInvalid,toast} from '../../components/stage'
import {EmptyState,ErrorState,LoadingState} from '../../components/FeedbackState'
import {EmptyInbox,EmptySearch} from '../../components/illustrations'
import {addDays,manilaDay} from '../timeline/dates'
import type {CatalogApi,CatalogEntry} from '../requests/catalog/api'
import type {RequestReceipt,RequestsApi,RequestState} from '../requests/api'
import type {InventoryApi} from './api'
import {sheetProblem,type SheetCatalog,type SheetItem} from './sheetApi'
import {BORROW_SERVICE_KEY,borrowLink,findBorrowService,newBorrowSend,requestTitle,requestsByItem,sendBorrowRequest,type ItemRequest} from './borrowRequest'
import './inventory.css'

// The live catalog of the Logistics inventory sheet, read only. "Borrow" starts an ordinary workspace request
// to Logistics, filled in with the item, code, quantity and dates; Logistics handles it and updates the sheet.

type Show='all'|'available'|'approval'|'requested'
const time=(iso:string)=>new Date(iso).toLocaleTimeString('en-US',{timeZone:'Asia/Manila',hour:'numeric',minute:'2-digit'})
const requestLabels:Record<RequestState,{label:string;tone:'ok'|'info'|'warn'|'neutral'}>={
  draft:{label:'Request draft',tone:'neutral'},revision_draft:{label:'Request draft',tone:'neutral'},paused:{label:'Requested',tone:'info'},
  in_review:{label:'Requested',tone:'info'},needs_revision:{label:'Request needs changes',tone:'warn'},approved:{label:'Request accepted',tone:'ok'},
  rejected:{label:'Request declined',tone:'neutral'},completed:{label:'Request done',tone:'ok'},cancelled:{label:'Request cancelled',tone:'neutral'},
}

export function SheetInventory({api,term,requests,catalog:services}:{api:InventoryApi;term:string;requests?:RequestsApi;catalog?:CatalogApi}){
  // The sheet's script is slow (10 to 15 seconds), so the last list shows at once and refreshes behind it.
  const cacheKey='tedx.inventory.sheet.v1:'+term
  const [catalog,setCatalog]=useState<SheetCatalog|null>(()=>{try{const raw=localStorage.getItem(cacheKey);const v=raw?JSON.parse(raw) as SheetCatalog:null;return v&&Array.isArray(v.items)&&typeof v.fetchedAt==='string'?v:null}catch{return null}}),[listError,setListError]=useState<unknown>(null),[loading,setLoading]=useState(true)
  const [mine,setMine]=useState<Map<string,ItemRequest>>(new Map()),[service,setService]=useState<CatalogEntry|null>(null)
  const [query,setQuery]=useState(''),[category,setCategory]=useState(''),[show,setShow]=useState<Show>('all')
  const [borrowing,setBorrowing]=useState<SheetItem|null>(null)
  const generation=useRef(0),navigate=useNavigate()

  const load=useCallback(async()=>{
    const current=++generation.current
    setLoading(true)
    const [list,linked]=await Promise.allSettled([api.sheetList(),requests?requestsByItem(requests,term):Promise.resolve(new Map<string,ItemRequest>())])
    if(generation.current!==current)return
    if(list.status==='fulfilled'){setCatalog(list.value);try{localStorage.setItem(cacheKey,JSON.stringify(list.value))}catch{/* Storage full or private mode: just not cached. */}setListError(null);announce('Inventory updated from the sheet')}else setListError(list.reason)
    // Request status is extra: if it can't load, the catalog still shows.
    if(linked.status==='fulfilled')setMine(linked.value)
    setLoading(false)
  },[api,requests,term,cacheKey])
  useEffect(()=>{void load();return()=>{generation.current++}},[load])
  // The borrowing service is looked up once in the background; if that hasn't finished or failed, Borrow asks again.
  const lookup=useRef<Promise<CatalogEntry|null>|null>(null)
  const resolveService=useCallback(async()=>{
    if(service)return service
    if(!services)return null
    lookup.current??=findBorrowService(services,term).finally(()=>{lookup.current=null})
    const e=await lookup.current;setService(e);return e
  },[service,services,term])
  useEffect(()=>{void resolveService().catch(()=>undefined)},[resolveService])
  const sent=useCallback((r:RequestReceipt,title:string)=>{
    const code=borrowing?.code
    setBorrowing(null)
    if(code)setMine(m=>new Map(m).set(code,{id:r.requestId,termId:r.termId,state:r.state,trackingId:r.trackingId,title}))
    toast((r.trackingId?'Request '+r.trackingId+' sent':'Request sent')+' to Logistics',{action:{label:'View request',run:()=>{void navigate('/requests/'+r.termId+'/'+r.requestId)}}})
    announce('Request sent to Logistics')
  },[borrowing,navigate])

  const categories=useMemo(()=>[...new Set((catalog?.items??[]).map(i=>i.category).filter(Boolean))].sort(),[catalog])
  const items=useMemo(()=>{
    const words=query.toLowerCase().split(/\s+/).filter(Boolean)
    return (catalog?.items??[]).filter(i=>{
      if(category&&i.category!==category)return false
      if(show==='available'&&(i.qty===0||i.special))return false
      if(show==='approval'&&!i.special)return false
      if(show==='requested'&&!mine.has(i.code))return false
      const hay=(i.title+' '+i.code+' '+i.location+' '+i.category+' '+i.notes).toLowerCase()
      return words.every(w=>hay.includes(w))
    })
  },[catalog,query,category,show,mine])
  const me=catalog?.me
  const filtered=!!(query||category||show!=='all')

  if(!catalog&&loading)return <div className="inventory"><Heading/><LoadingState title="Loading inventory from the sheet"/></div>
  if(!catalog)return <div className="inventory"><Heading/>
    <ErrorState title="Couldn't load the inventory sheet" description={sheetProblem(listError)}
      action={<Button variant="secondary" pending={loading} pendingLabel="Trying again…" onClick={()=>load()}>Try again</Button>}/></div>

  return <div className="inventory">
    <Heading/>
    <div className="inventory-stack">
      <div className="inventory-sync card" role="note">
        <p><strong>Synced from the Logistics inventory sheet</strong></p>
        <p className="inventory-muted">Updated {time(catalog.fetchedAt)} · Tap Borrow to send Logistics a request. They update the sheet.</p>
        <div className="inventory-actions">
          <Button variant="secondary" size="sm" icon={<RefreshCw/>} pending={loading} pendingLabel="Refreshing…" onClick={()=>load()}>Refresh</Button>
          {me?.steward&&me.sheetUrl?<a className="button button--quiet button--sm" href={me.sheetUrl} target="_blank" rel="noreferrer noopener">
            <ExternalLink size={16} aria-hidden="true"/>Open the sheet</a>:null}
          {requests?<Link className="button button--quiet button--sm" to="/requests/mine">My requests</Link>:null}
        </div>
      </div>
      {listError?<p className="inventory-note" role="status">{sheetProblem(listError)} Showing the last list we loaded.</p>:null}
      <section className="inventory-section" aria-labelledby="sheet-items">
        <div className="st-group__head"><h2 id="sheet-items">What you can borrow</h2><span className="inventory-muted tnum">{items.length} of {catalog.items.length}</span></div>
        <div className="inventory-filters inventory-filters--wide" role="search">
          <TextField id="sheet-search" label="Search" type="search" maxLength={120} value={query} placeholder="Item, code or location"
            onChange={e=>setQuery(e.target.value)}/>
          <SelectField id="sheet-category" label="Category" value={category} onChange={e=>setCategory(e.target.value)}>
            <option value="">All categories</option>{categories.map(c=><option key={c} value={c}>{c}</option>)}
          </SelectField>
          <SelectField id="sheet-show" label="Show" value={show} onChange={e=>setShow(e.target.value as Show)}>
            <option value="all">Everything</option><option value="available">Ready to borrow</option>
            <option value="approval">Needs Logistics' OK</option><option value="requested">I've requested</option>
          </SelectField>
        </div>
        {items.length?<ul className="inventory-list inventory-grid">{items.map(i=>{
          const asked=mine.get(i.code),status=asked?requestLabels[asked.state]:null
          return <li key={i.id} className="card inventory-item">
            <div className="inventory-item__head">
              <span className="inventory-item__ic" aria-hidden="true"><Package size={18}/></span>
              <div className="inventory-item__txt"><h3>{i.title}</h3>
                <p className="inventory-muted">{[i.code,i.location,i.category].filter(Boolean).join(' · ')}</p>
                {i.notes?<p className="inventory-muted">{i.notes}</p>:null}
                {i.special||status?<p className="inventory-tags">
                  {i.special?<StatusPill state="in_review" tone="info" label="Needs Logistics' OK"/>:null}
                  {asked&&status?<Link to={'/requests/'+asked.termId+'/'+asked.id} className="inventory-tag-link" aria-label={'Open your request for '+i.title+', '+status.label}>
                    <StatusPill state={asked.state==='paused'?'in_review':asked.state} tone={status.tone} label={status.label+(asked.trackingId?' · '+asked.trackingId:'')}/></Link>:null}</p>:null}
              </div>
              {i.qty===null?<span className="inventory-item__count"><span>{/^[\p{L}\p{N}]/u.test(i.qtyText)?i.qtyText:'Ask Logistics'}</span></span>
                :<span className="inventory-item__count"><b className="tnum">{i.qty}</b><span>{i.qtyText.replace(/^\d+\s*/,'')||'in stock'}</span></span>}
            </div>
            {i.qty===0?<p className="inventory-muted">The sheet says none are left. Ask Logistics.</p>:<div className="inventory-actions">
              <Button variant="secondary" size="sm" onClick={()=>setBorrowing(i)} aria-label={'Borrow '+i.title}>Borrow</Button>
            </div>}
          </li>})}</ul>
          :<EmptyState level={3} illustration={filtered?<EmptySearch size={96}/>:<EmptyInbox size={96}/>}
            title={filtered?'Nothing matches':'The sheet has no items yet'}
            description={filtered?'Try another word, or clear the filters to see everything.':'Logistics lists equipment in the inventory sheet.'}
            action={filtered?<Button variant="secondary" size="sm" onClick={()=>{setQuery('');setCategory('');setShow('all')}}>Clear filters</Button>:undefined}/>}
      </section>
    </div>
    {borrowing?<BorrowSheet key={borrowing.id} item={borrowing} term={term} requests={requests} resolveService={resolveService} sent={sent} close={()=>setBorrowing(null)}/>:null}
  </div>
}

function Heading(){
  return <PageHeading title="Borrow equipment" description="The equipment and supplies that Logistics keeps in the inventory sheet."/>
}

// Asks what Logistics needs and sends the request in one step (create, fill and submit through the request API).
// "More options" opens the full request page with the same answers filled in.
const longDay=(day:string)=>new Date(day+'T00:00:00Z').toLocaleDateString('en-GB',{timeZone:'UTC',weekday:'short',month:'short',day:'numeric'})
function BorrowSheet({item,term,requests,resolveService,sent,close}:{item:SheetItem;term:string;requests?:RequestsApi;resolveService:()=>Promise<CatalogEntry|null>;sent:(r:RequestReceipt,title:string)=>void;close:()=>void}){
  const navigate=useNavigate(),today=manilaDay(new Date().toISOString())
  const [service,setService]=useState<CatalogEntry|null|undefined>(undefined)
  useEffect(()=>{let live=true;void resolveService().then(e=>{if(live)setService(e)}).catch(()=>{if(live)setService(null)});return()=>{live=false}},[resolveService])
  const [qty,setQty]=useState('1'),[pickup,setPickup]=useState(''),[giveBack,setGiveBack]=useState(''),[purpose,setPurpose]=useState(''),[notes,setNotes]=useState('')
  const [tried,setTried]=useState(false),[problem,setProblem]=useState(''),[draftId,setDraftId]=useState<string|null>(null)
  const send=useRef(newBorrowSend()),box=useRef<HTMLDivElement>(null)
  const lead=service?.leadTimeDays??0,earliest=addDays(today,lead),unit=service?.receivingUnit??'Logistics'
  const max=Math.min(item.qty&&item.qty>0?item.qty:500,500)
  const n=Number(qty),qtyOk=/^\d+$/.test(qty.trim())&&Number.isSafeInteger(n)&&n>=1&&n<=max
  const pickupOk=/^\d{4}-\d{2}-\d{2}$/.test(pickup)&&pickup>=earliest,backOk=/^\d{4}-\d{2}-\d{2}$/.test(giveBack)&&!!pickup&&giveBack>=pickup
  const purposeOk=purpose.trim().length>0
  const oneStep=!!service&&service.key===BORROW_SERVICE_KEY&&!!requests
  const draft={item,qty:qtyOk?n:1,pickup:/^\d{4}-\d{2}-\d{2}$/.test(pickup)?pickup:'',giveBack:/^\d{4}-\d{2}-\d{2}$/.test(giveBack)?giveBack:'',purpose,notes}
  const moreLink=draftId?'/requests/'+term+'/'+draftId:borrowLink(service??null,draft)
  const qtyError=(tried||qty)&&!qtyOk?(item.qty&&item.qty>0?`Enter a whole number from 1 to ${max}. The sheet lists ${item.qty}.`:`Enter a whole number from 1 to ${max}.`):undefined
  const pickupError=tried&&!pickupOk?(lead>0?`${unit} needs at least ${lead} day${lead===1?'':'s'} to prepare. Pick ${longDay(earliest)} or later.`:'Pick a date from today.'):pickup&&pickup<earliest&&lead>0?`${unit} needs at least ${lead} day${lead===1?'':'s'} to prepare. Pick ${longDay(earliest)} or later.`:undefined
  const backError=(tried||giveBack)&&!backOk&&(tried||!!pickup)?'Pick a return date on or after pickup.':undefined
  const invalid=()=>{setTried(true);requestAnimationFrame(()=>{if(box.current)focusFirstInvalid(box.current)})}
  async function go(){
    setProblem('')
    if(service===undefined)return false
    if(!oneStep){
      if(!qtyOk||!pickupOk||!backOk){invalid();return false}
      navigate(moreLink);return false
    }
    if(!qtyOk||!pickupOk||!backOk||!purposeOk){invalid();return false}
    const r=await sendBorrowRequest(requests!,service!,term,{item,qty:n,pickup,giveBack,purpose,notes},send.current)
    if(!r.ok){
      setDraftId(r.draftId)
      setProblem(r.error.message+(r.draftId?' Your request is saved as a draft. Try again, or open it under More options.':''))
      return false
    }
    sent(r.receipt,requestTitle({item,qty:n,pickup,giveBack}))
    return true
  }
  const primary=service===undefined?'Finding Logistics…':oneStep?'Send request to '+unit:service?'Continue to request':'Choose a service'
  return <Sheet open onClose={close} title={'Borrow '+item.title} description={[item.code,item.location,item.qtyText?item.qtyText+' in the sheet':''].filter(Boolean).join(' · ')}
    footer={<>
      {problem?<p className="inventory-note inventory-send-error" role="alert">{problem}</p>:null}
      <SheetActions><Button block onClick={go} pending={service===undefined?true:undefined} pendingLabel={service===undefined?'Finding Logistics…':'Sending…'} successLabel="Sent">{primary}</Button>
        <Button block variant="quiet" onClick={close}>Cancel</Button></SheetActions>
      <p className="inventory-more"><Link to={moreLink}>More options</Link><span className="inventory-muted"> · attach files or change the title</span></p></>}>
    <div className="inventory-editor" ref={box}>
      <p className="inventory-muted">{oneStep?`This goes straight to ${unit}. ${service?.primaryContact?service.primaryContact+(service.backupContact?' or '+service.backupContact:'')+' checks it and confirms':'They check it and confirm'} when to pick it up.`:service===null?'We couldn\'t find Logistics\' borrowing service. Continue to pick a service; these details come with you.':'Fill in the details, then continue to the request.'}{item.special?' This item needs Logistics\' OK first.':''}{lead>0?` Pickup must be at least ${lead} day${lead===1?'':'s'} away, so ${longDay(earliest)} or later.`:''}</p>
      <TextField placeholder="Example: 4" id="sheet-qty" label="How many" type="number" inputMode="numeric" min={1} max={max} step={1} value={qty} required
        onChange={e=>setQty(e.target.value)} error={qtyError}/>
      <div className="inventory-dates">
        <TextField id="sheet-pickup" label="Pickup date" type="date" min={earliest} value={pickup} required onChange={e=>setPickup(e.target.value)} error={pickupError}/>
        <TextField id="sheet-return" label="Return date" type="date" min={pickup||earliest} value={giveBack} required onChange={e=>setGiveBack(e.target.value)}
          error={backError}/>
      </div>
      <TextField placeholder="Example: Registration tables" id="sheet-purpose" label="What it's for" hint="The event or activity, like Speaker rehearsal, Day 1." maxLength={300} value={purpose} required={oneStep}
        onChange={e=>setPurpose(e.target.value)} error={tried&&oneStep&&!purposeOk?'Say what it\'s for in a few words.':undefined}/>
      <TextAreaField placeholder="Example: I will return these on Friday" id="sheet-notes" label="Notes (optional)" hint="Anything Logistics should know, like where you'll use it." maxLength={1500} rows={2} value={notes}
        onChange={e=>setNotes(e.target.value)}/>
    </div>
  </Sheet>
}
