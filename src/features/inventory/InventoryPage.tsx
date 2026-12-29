import {useCallback,useEffect,useRef,useState} from 'react'
import {Link,useNavigate,useParams,useRouteLoaderData,useSearchParams} from 'react-router'
import {Package,PackageCheck,Search} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {Button,Disclosure,HeroCard,Row,RowList,StatusPill,TextField,toast} from '../../components/stage'
import {EmptyState,ErrorState,LoadingState} from '../../components/FeedbackState'
import type {WorkspaceContext} from '../auth/gateway'
import {forgetRecordDrafts} from '../auth/draftScope'
import {manilaDay} from '../timeline/dates'
import {InventoryEditor,type InventoryAction} from './InventoryEditor'
import {SheetInventory} from './SheetInventory'
import type {RequestsApi} from '../requests/api'
import type {CatalogApi} from '../requests/catalog/api'
import type {InventoryApi,InventoryEntry,InventoryReceipt,InventoryWorkspace,Loan,StockItem} from './api'
import {formatDay,formatDateTime} from '../shared/dates'
import './inventory.css'
import { NoAccess, NotSwitchedOn, EmptyCalendar, EmptyInbox, EmptySearch } from '../../components/illustrations'

const loanStates={reserved:'Reserved',issued:'Picked up',partial:'Partial return',complete:'Complete',cancelled:'Cancelled'}
const historyNames={reserve:'Reserved',issue:'Picked up',consume:'Picked up to use up',return:'Returned to stock',
  damage:'Damaged · set aside',loss:'Reported lost',cancel:'Reservation cancelled'}
const conditions={usable:'Usable',worn:'Worn · still usable',damaged:'Damaged',missing:'Missing'}
const details=(w:InventoryWorkspace,choice:InventoryAction)=>{
  const loan='loan'in choice?w.loans.find(l=>l.id===choice.loan):undefined
  return {loan,item:w.items.find(i=>i.id===('item'in choice?choice.item:loan?.itemId))}
}
const canIssue=(loan:Loan)=>{
  const today=manilaDay(new Date().toISOString())
  return loan.borrowerActive&&loan.startsOn<=today&&today<=loan.dueOn
}
const canUse=(w:InventoryWorkspace,choice:InventoryAction,loan?:Loan,item?:StockItem)=>{
  if(!w.editable)return false
  if(choice.kind==='register')return w.steward
  if(choice.kind==='reserve')return item?.canReserve===true
  if(choice.kind==='reassign')return item?.canReassign===true
  if(choice.kind==='finance')return item?.canStartFinance===true
  if(choice.kind==='replacement')return loan?.canStartFinance===true&&loan.history.some(e=>e.incidentId===choice.incident&&!e.financeStarted)
  if(!loan||choice.kind!=='movement')return false
  if(choice.action==='cancel')return loan.state==='reserved'
  if(!loan.custodian)return false
  return choice.action==='issue'?loan.state==='reserved'&&canIssue(loan):loan.outstanding>0
}

export function InventoryOverviewActions({api,term}: {api:InventoryApi;term:string}){
  const [search]=useSearchParams(),[entry,setEntry]=useState<{term:string;value:InventoryEntry}|null>(null)
  useEffect(()=>{
    let live=true,sequence=0
    const check=()=>{
      const current=++sequence
      void api.entry(term).then(value=>{if(live&&current===sequence)setEntry({term,value})})
        .catch(()=>{if(live&&current===sequence)setEntry(null)})
    }
    check()
    window.addEventListener('focus',check)
    const timer=setInterval(()=>{if(document.visibilityState!=='hidden')check()},30000)
    return()=>{live=false;clearInterval(timer);window.removeEventListener('focus',check)}
  },[api,term])
  const [sheet,setSheet]=useState(false)
  useEffect(()=>{let live=true;void api.sheetEnabled().then(on=>{if(live)setSheet(on)}).catch(()=>undefined);return()=>{live=false}},[api])
  const current=entry?.term===term?entry.value:null
  if(sheet)return <Link className="button button--secondary" to={'/inventory'+(search.has('term')?'?term='+term:'')}>Borrow inventory</Link>
  if(!current?.enabled)return null
  const query=search.has('term')?'?term='+term:''
  return <>
    <Link className="button button--secondary" to={'/inventory'+query}>Borrow inventory</Link>
    {current.checkout?<Link className="button button--secondary" to={'/inventory/'+current.checkout.id+query}>
      Check out {current.checkout.item} · {current.checkout.reference}</Link>:null}
    {current.dueReturn?<Link className="button button--secondary" to={'/inventory/'+current.dueReturn.id+query}>
      Return {current.dueReturn.item} · {current.dueReturn.reference}</Link>:null}
  </>
}

export function InventoryPage({api,requests,catalog}:{api:InventoryApi;requests?:RequestsApi;catalog?:CatalogApi}){
  const c=useRouteLoaderData('workspace')as WorkspaceContext,{inventoryLoanId}=useParams(),[search]=useSearchParams()
  // null while checking which inventory is switched on: the Logistics sheet, or the built-in one as a fallback.
  const [sheet,setSheet]=useState<boolean|null>(null)
  useEffect(()=>{let live=true;void api.sheetEnabled().then(on=>{if(live)setSheet(on)}).catch(()=>{if(live)setSheet(false)});return()=>{live=false}},[api])
  if(!('memberId'in c))return <EmptyState illustration={<NoAccess />} title="Inventory isn't available" description="Only organizers on this term's roster can borrow inventory."/>
  if(sheet===null)return <LoadingState title="Loading inventory"/>
  if(sheet)return <SheetInventory key={c.termId+':'+c.memberId} api={api} term={c.termId} requests={requests} catalog={catalog}/>
  return <InventoryBody key={c.termId+':'+c.memberId+':'+inventoryLoanId} api={api} term={c.termId}
    loanId={inventoryLoanId??null} termQuery={search.has('term')?'?term='+c.termId:''}
    focusItem={/^[0-9a-f-]{36}$/i.test(search.get('item')??'')?search.get('item'):null}/>
}

function InventoryBody({api,term,loanId,termQuery,focusItem=null}:{api:InventoryApi;term:string;loanId:string|null;termQuery:string;focusItem?:string|null}){
  const [itemPage,changeItemPage]=useState(1),[loanPage,changeLoanPage]=useState(1)
  const [filter,setFilter]=useState(''),[query,setQuery]=useState('')
  const [workspace,setWorkspace]=useState<InventoryWorkspace|null>(null)
  // `loud`: a load the person is waiting on (first open, search, paging, retry, after saving).
  // Background checks (focus, every 30s) stay quiet: no status line, no inert list, no locked editor.
  const [checking,setChecking]=useState(true),[loud,setLoud]=useState(true),[pressed,setPressed]=useState(''),[failed,setFailed]=useState(false)
  const [choice,setChoice]=useState<InventoryAction|null>(null)
  const generation=useRef(0),initialized=useRef(false),activeChoice=useRef<InventoryAction|null>(null)
  const top=useRef<HTMLDivElement>(null),navigate=useNavigate()
  const editor=useRef<HTMLDivElement>(null),focusEditor=useRef(false)
  const focusedItem=useRef<string|null>(null)

  const load=useCallback(async(quiet=false)=>{
    const current=++generation.current
    setChecking(true);setFailed(false);if(!quiet)setLoud(true)
    try{
      const next=await api.read(term,loanId,itemPage,loanPage,query)
      if(generation.current!==current)return
      const opened=activeChoice.current
      if(opened){
        const records=next?details(next,opened):null
        const losesScope=!next||('loan'in opened&&!records?.loan)||
          ('item'in opened&&!records?.item)||opened.kind==='register'&&!next.steward||
          (opened.kind==='replacement'||opened.kind==='movement'&&opened.action!=='cancel')&&!records?.loan?.custodian||
          opened.kind==='reassign'&&!records?.item?.canReassign||opened.kind==='finance'&&!records?.item?.canStartFinance
        if(losesScope){
          forgetRecordDrafts('loan'in opened?opened.loan:'item'in opened?opened.item:'register')
          setChoice(null);activeChoice.current=null
        }
      }
      setWorkspace(next)
      if(next&&!initialized.current){
        initialized.current=true
        const l=loanId?next.loans[0]:undefined
        if(l?.custodian&&(l.outstanding>0||l.state==='reserved'&&canIssue(l))){
          const opening:InventoryAction={kind:'movement',loan:l.id,action:l.state==='reserved'?'issue':'return'}
          activeChoice.current=opening
          setChoice(opening)
        }
      }
    }catch{if(generation.current===current)setFailed(true)}
    finally{if(generation.current===current){setChecking(false);setLoud(false);setPressed('')}}
  },[api,term,loanId,itemPage,loanPage,query])

  useEffect(()=>{
    const check=()=>{if(document.visibilityState!=='hidden')void load(true)}
    void load();window.addEventListener('focus',check);document.addEventListener('visibilitychange',check)
    const timer=setInterval(check,30000)
    return()=>{generation.current++;clearInterval(timer);window.removeEventListener('focus',check);document.removeEventListener('visibilitychange',check)}
  },[load])
  // A scanned item label opens /inventory?item=<id>: bring that item into view once.
  const itemListed=!!focusItem&&!!workspace?.items.some(i=>i.id===focusItem)
  useEffect(()=>{
    if(!focusItem||!itemListed||focusedItem.current===focusItem)return
    focusedItem.current=focusItem
    const row=document.getElementById('inventory-item-'+focusItem)
    row?.scrollIntoView({block:'center'});row?.focus({preventScroll:true})
  },[focusItem,itemListed])
  useEffect(()=>{if(choice&&focusEditor.current){editor.current?.focus();focusEditor.current=false}},[choice])

  function choose(selected:InventoryAction){
    focusEditor.current=true
    activeChoice.current=selected
    setChoice(selected)
  }
  function close(){activeChoice.current=null;setChoice(null)}
  function saved(value:InventoryReceipt){
    close()
    if('loanId'in value)toast((loanId?'Saved':'Reserved')+' · '+value.reference,loanId?undefined:{action:{label:'Open booking',run:()=>navigate('/inventory/'+value.loanId+termQuery)}})
    else if('financeRequestId'in value)toast('Budget request (FIN) draft created.',{action:{label:'Open it',run:()=>navigate('/finance/'+term+'/'+value.financeRequestId+termQuery)}})
    else toast('Inventory item saved.')
    top.current?.focus({preventScroll:true})
    void load()
  }

  const retained=workspace&&choice?details(workspace,choice):null
  const itemForLoan=loanId?workspace?.items[0]:undefined
  return <div className="inventory">
    <div ref={top} tabIndex={-1} className="inventory-anchor">
      <PageHeading title={loanId?'Inventory booking':'Borrow inventory'} description={loanId?workspace?.termLabel:'Reserve equipment and supplies from Logistics, then collect them at pickup.'}/>
    </div>
    {failed?<ErrorState title="Couldn't load inventory" description="Check your connection and try again. What you typed is still here."
      action={<Button variant="secondary" pending={loud} pendingLabel="Trying again…" onClick={()=>load()}>Try again</Button>}/>:null}
    {!workspace&&checking?<LoadingState title="Loading inventory"/>:null}
    {!workspace&&!checking&&!failed?<EmptyState illustration={<NotSwitchedOn />} title="Inventory isn't switched on yet" description="Borrowing isn't open for this term yet. Ask Logistics if you need equipment."
      action={<Link className="button button--secondary" to="/people">Find a contact</Link>}/>:null}
    {workspace?<div className="inventory-stack" hidden={failed}>
      {loud&&!pressed?<p role="status" className="refreshing-hint"><span className="dot-ring" aria-hidden="true"/>Updating stock and bookings…</p>:null}
      {loanId&&workspace.loans[0]?<LoanSummary loan={workspace.loans[0]} item={itemForLoan} term={term}
        termQuery={termQuery} choose={choose} editing={!!choice} editable={workspace.editable}/>:null}
      {choice&&retained?<div ref={editor} tabIndex={-1} className="inventory-anchor">
        <InventoryEditor key={JSON.stringify(choice)} choice={choice} api={api} term={term} workspace={workspace}
          item={retained.item} loan={retained.loan} checking={loud}
          allowed={canUse(workspace,choice,retained.loan,retained.item)} refresh={()=>void load()} saved={saved} close={close}/>
      </div>:null}
      {!loanId?<div className="inventory-sections" aria-busy={loud||undefined}>
        <section className="inventory-section" aria-labelledby="inventory-items">
          <div className="st-group__head"><h2 id="inventory-items">What you can borrow</h2>
            {workspace.steward&&!choice?<span className="st-group__act"><Button variant="secondary" size="sm" onClick={()=>choose({kind:'register'})}>Add an item</Button></span>:null}</div>
          <form className="inventory-search" role="search" onSubmit={event=>{
            event.preventDefault()
            changeItemPage(1)
            if(filter.trim()!==query)setPressed('find')
            setQuery(filter.trim())
          }}>
            <TextField placeholder="Example: extension cord" id="inventory-item-search" label="Search by item or pickup location" type="search"
              maxLength={160} value={filter} disabled={!!choice} onChange={event=>setFilter(event.target.value)}/>
            <Button type="submit" variant="secondary" icon={<Search/>} disabled={!!choice} pending={loud&&pressed==='find'} pendingLabel="Finding…">Find</Button>
          </form>
          {focusItem&&!itemListed&&!loud&&!query&&itemPage===1?<p className="inventory-muted">The scanned item isn't on this page. Search for it by name.</p>:null}
          {workspace.items.length?<ul className="inventory-list">{workspace.items.map(i=><li key={i.id} id={'inventory-item-'+i.id} tabIndex={i.id===focusItem?-1:undefined}
            className={'card inventory-item'+(i.id===focusItem?' inventory-item--focused':'')} aria-current={i.id===focusItem?'true':undefined}>
            <div className="inventory-item__head">
              <span className="inventory-item__ic" aria-hidden="true"><Package size={18}/></span>
              <div className="inventory-item__txt"><h3>{i.name}</h3>
                <p className="inventory-muted">{i.kind==='returnable'?'Returnable':'Used up'} · {i.location}</p>
                <p className="inventory-muted">{i.custodian?'In charge: '+i.custodian:'Needs someone in charge'}</p></div>
              <span className="inventory-item__count"><b className="tnum">{i.available}</b><span>available</span></span>
            </div>
            {!choice?<div className="inventory-actions">
              {i.canReserve&&i.available>0?<Button variant="secondary" size="sm" onClick={()=>choose({kind:'reserve',item:i.id})} aria-label={'Reserve '+i.name}>Reserve</Button>:null}
              {i.canReassign&&(i.needsCustodian||workspace.custodians.some(person=>person.id!==i.custodianId))?
                <Button variant="quiet" size="sm" onClick={()=>choose({kind:'reassign',item:i.id})} aria-label={(i.needsCustodian?'Assign someone in charge of ':'Change who\'s in charge of ')+i.name}>
                  {i.needsCustodian?'Assign someone in charge':'Change who\'s in charge'}</Button>:null}
              {i.canStartFinance?<Button variant="quiet" size="sm" onClick={()=>choose({kind:'finance',item:i.id})} aria-label={'Request purchase of '+i.name}>Request purchase</Button>:null}
            </div>:null}
          </li>)}</ul>:<EmptyState level={3} illustration={query?<EmptySearch size={96} />:<EmptyInbox size={96} />} title={query?'No items match this search':'No items listed yet'} description={query?'Try another word, or clear the search to see everything.':'Logistics lists the equipment you can borrow here. Ask them about available stock.'}/>}
          {itemPage>1||workspace.moreItems?<div className="inventory-actions inventory-pager">
            <Button variant="secondary" size="sm" disabled={!!choice||itemPage===1} pending={loud&&pressed==='items-prev'} pendingLabel="Loading…" onClick={()=>{setPressed('items-prev');changeItemPage(v=>v-1)}}>Previous</Button>
            <Button variant="secondary" size="sm" disabled={!!choice||!workspace.moreItems} pending={loud&&pressed==='items-next'} pendingLabel="Loading…" onClick={()=>{setPressed('items-next');changeItemPage(v=>v+1)}}>Next</Button>
          </div>:null}
        </section>
        <section className="inventory-section">
          {workspace.loans.length?<RowList title={workspace.steward?'Bookings you look after':'My bookings'} count={workspace.loans.length}>
            {workspace.loans.map(l=><Row key={l.id} to={'/inventory/'+l.id+termQuery} icon={<PackageCheck/>}
              title={l.item} meta={l.reference+' · '+l.quantity+' '+(l.quantity===1?'unit':'units')+(l.custodian?' · '+l.borrower:'')+' · '+(l.kind==='returnable'?'Return by '+formatDay(l.dueOn):'Pickup '+formatDay(l.startsOn))}
              value={<StatusPill state={loanTone[l.state]} label={loanStates[l.state]}/>} label={'Open booking '+l.reference+', '+l.item+', '+loanStates[l.state]}/>)}
          </RowList>:<><div className="st-group__head"><h2>{workspace.steward?'Bookings you look after':'My bookings'}</h2></div>
            <EmptyState level={3} illustration={<EmptyCalendar size={96} />} title="No bookings yet" description="There are no bookings yet. After you reserve something, check here for its return date."/></>}
          {loanPage>1||workspace.moreLoans?<div className="inventory-actions inventory-pager">
            <Button variant="secondary" size="sm" disabled={!!choice||loanPage===1} pending={loud&&pressed==='loans-prev'} pendingLabel="Loading…" onClick={()=>{setPressed('loans-prev');changeLoanPage(v=>v-1)}}>Previous</Button>
            <Button variant="secondary" size="sm" disabled={!!choice||!workspace.moreLoans} pending={loud&&pressed==='loans-next'} pendingLabel="Loading…" onClick={()=>{setPressed('loans-next');changeLoanPage(v=>v+1)}}>Next</Button>
          </div>:null}
          <p className="inventory-muted inventory-help">Need something that isn't listed? <Link to="/people">Find inventory help</Link></p>
        </section>
      </div>:null}
    </div>:null}
  </div>
}

const loanTone={reserved:'scheduled',issued:'active',partial:'pending',complete:'completed',cancelled:'cancelled'} as const

function LoanSummary({loan:l,item,term,termQuery,choose,editing,editable}:{
  loan:Loan;item?:StockItem;term:string;termQuery:string;choose:(a:InventoryAction)=>void;editing:boolean;editable:boolean
}){
  const handover=l.custodian&&l.state==='reserved'&&canIssue(l),returning=l.custodian&&l.outstanding>0
  return <>
    <HeroCard label={<>{l.reference} <StatusPill state={loanTone[l.state]} label={loanStates[l.state]}/></>} title={l.item}
      subtitle={l.quantity+' '+(l.quantity===1?'unit':'units')+' · Pickup '+formatDay(l.startsOn)+(l.kind==='returnable'?' · Return by '+formatDay(l.dueOn):'')+(l.consumed?' · used up':'')}
      actions={editable&&!editing&&(handover||returning||l.state==='reserved')?<>
        {handover?<Button onClick={()=>choose({kind:'movement',loan:l.id,action:'issue'})}>Hand over</Button>:null}
        {returning?<Button onClick={()=>choose({kind:'movement',loan:l.id,action:'return'})}>Record return</Button>:null}
        {l.state==='reserved'?<Button variant="danger" onClick={()=>choose({kind:'movement',loan:l.id,action:'cancel'})}>Cancel booking</Button>:null}
      </>:undefined}>
      <p>{l.location} · {item?.custodian?'In charge: '+item.custodian:'Needs someone in charge'}</p>
      {l.custodian?<p>Borrower {l.borrower}{!l.borrowerActive?' · no longer on the roster':''}</p>:null}
      {l.state==='reserved'?<p className="inventory-muted">{l.custodian&&!canIssue(l)?'Check the pickup date and that the borrower is still on the roster before handing it over.':
        'Collect it at pickup, and the person in charge will record the handover.'}</p>:null}
      {l.kind==='returnable'&&l.state!=='reserved'&&l.state!=='cancelled'?<dl className="inventory-balance">
        <div><dt>Still out</dt><dd className="tnum">{l.outstanding}</dd></div><div><dt>Returned</dt><dd className="tnum">{l.returned}</dd></div>
        {l.damaged?<div><dt>Damaged</dt><dd className="tnum">{l.damaged}</dd></div>:null}
        {l.lost?<div><dt>Lost</dt><dd className="tnum">{l.lost}</dd></div>:null}
      </dl>:null}
    </HeroCard>
    {l.relatedWork?<RowList title="Related work"><Row to={'/'+(l.relatedWork.kind==='task'?'tasks':'deliverables')+'/'+l.relatedWork.id+termQuery} title={l.relatedWork.label}
      meta={l.relatedWork.kind==='task'?'Task':'Deliverable'}/></RowList>:null}
    {editable&&!editing&&l.custodian&&l.outstanding>0?<Disclosure title="Report damage or loss">
      <div className="inventory-actions">
        <Button variant="secondary" size="sm" onClick={()=>choose({kind:'movement',loan:l.id,action:'damage'})}>Record damaged units</Button>
        <Button variant="secondary" size="sm" onClick={()=>choose({kind:'movement',loan:l.id,action:'loss'})}>Record lost units</Button>
      </div></Disclosure>:null}
    <Disclosure title="Booking history" meta={l.history.length}>
      {l.history.length?<ol className="inventory-history">{l.history.map(h=><li key={h.version}>
        <p><strong>{historyNames[h.action]}</strong> · {h.quantity} {h.quantity===1?'unit':'units'}{h.condition?' · '+conditions[h.condition]:''}</p>
        <p className="inventory-muted">{formatDateTime(h.at)}</p>
        {h.note?<p className="record-text">{h.note}</p>:null}
        {h.evidence?<p className="inventory-muted">Photo or file attached</p>:null}
        {h.financeRequestId?<Link className="button button--secondary button--sm" to={'/finance/'+term+'/'+h.financeRequestId+termQuery}>Open budget follow-up</Link>:
          h.financeStarted?<p className="inventory-muted">Budget follow-up (FIN) started</p>:null}
        {h.incidentId&&l.canStartFinance&&!h.financeStarted&&!editing?
          <Button variant="secondary" size="sm" onClick={()=>choose({kind:'replacement',loan:l.id,incident:h.incidentId!})}>Request a replacement budget</Button>:null}
      </li>)}</ol>:<p className="inventory-muted">Nothing recorded yet.</p>}
    </Disclosure>
  </>
}
