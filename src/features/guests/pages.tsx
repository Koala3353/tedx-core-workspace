import { appPath } from '../../lib/basePath'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useLoaderData, useNavigate, useRouteLoaderData } from 'react-router'
import { PageHeading } from '../../components/Page'
import { Avatar, Button, Card, confirmSheet, CopyLine, InlineError, Row, RowList, Skeleton, StageEmptyState, StageLight, StatusPill, toast } from '../../components/stage'
import { FileText, ListChecks } from 'lucide-react'
import { eventName, licenseLine } from '../../components/TedxLockup'
import { GoogleG } from '../auth/SignInCountdown'
import '../auth/signin.css'
import './guests.css'
import { TextField } from '../../components/TextField'
import { EmptyResults, ListToolbar, useListFilter } from '../../components/list'
import { isGuest,type AuthGateway,type AuthResult,type WorkspaceContext } from '../auth/gateway'
import { formatDateTime } from '../shared/dates'
import { refreshKey, settled } from '../shared/settled'
import { invitationUrl, readInvitationFragment, type GuestGateway, type GuestInvitation, type GuestWork } from './gateway'

export function SharedWork({api}:{api?:GuestGateway}) {
  const context=useRouteLoaderData('workspace') as WorkspaceContext|undefined
  return context&&isGuest(context)&&api?.listShared
    ?<SharedWorkList key={context.termId+':'+context.guestAccessId} api={api} term={context.termId}/>:null
}

function SharedWorkList({api,term}:{api:GuestGateway;term:string}) {
  const [page,setPage]=useState(1)
  const [revision,setRevision]=useState(0)
  const [loaded,setLoaded]=useState<{key:string;work:GuestWork|null}|null>(null)
  const [paging,setPaging]=useState('')
  // Scope is the term only, so paging keeps the current page up (with a spinner on the pressed
  // button) instead of blanking, and focus refreshes never flash the loading line.
  const key=refreshKey(term,revision)+'.'+page
  useEffect(()=>{
    if(!api.listShared)return
    let active=true
    void api.listShared(term,page).then(work=>{if(active)setLoaded({key,work})})
      .catch(()=>{if(active)setLoaded({key,work:null})}).finally(()=>{if(active)setPaging('')})
    return()=>{active=false}
  },[api,key,page,term])
  useEffect(()=>{
    const check=()=>{if(document.visibilityState!=='hidden')setRevision(value=>value+1)}
    window.addEventListener('focus',check)
    document.addEventListener('visibilitychange',check)
    return()=>{
      window.removeEventListener('focus',check)
      document.removeEventListener('visibilitychange',check)
    }
  },[])
  const current=settled(loaded,key)
  return <section className="guest-shared" aria-label="Shared work">
    {!current?<Skeleton rows={3} label="Loading your shared work"/>:current.work?<>{current.work.items.length?
      <RowList title="Tasks and deliverables" count={current.work.items.length}>{current.work.items.map(item=><Row key={item.id}
        icon={item.kind==='task'?<ListChecks/>:<FileText/>} title={item.title} meta={item.kind==='task'?'Task':'Deliverable'}
        to={(item.kind==='task'?'/tasks/':'/deliverables/')+item.id}/>)}</RowList>
      :<StageEmptyState art="nothingAssigned" level={3} title="Nothing shared with you yet" description="The organizer who invited you hasn't shared any tasks or deliverables yet. Ask them if you expected something."/>}
      {page>1||current.work.hasMore?<div className="guest-pager">
        {page>1?<Button size="sm" variant="secondary" pending={paging==='prev'} disabled={!!paging} onClick={()=>{setPaging('prev');setPage(page-1)}}>Newer</Button>:<span/>}
        {current.work.hasMore?<Button size="sm" variant="secondary" pending={paging==='next'} disabled={!!paging} onClick={()=>{setPaging('next');setPage(page+1)}}>Older</Button>:null}
      </div>:null}
    </>:<InlineError title="Couldn't load your shared work" description="Try again, or ask the organizer who invited you." onRetry={()=>setRevision(value=>value+1)}/>}
  </section>
}

export function SponsorPage({api}:{api:GuestGateway}) {
  const context=useRouteLoaderData('workspace') as WorkspaceContext
  const [items,setItems]=useState<GuestInvitation[]>([])
  const [email,setEmail]=useState('')
  const [days,setDays]=useState('14')
  const [loading,setLoading]=useState(true)
  const [busy,setBusy]=useState(false)
  const [acting,setActing]=useState('')
  const [attempt,setAttempt]=useState(0)
  const [loadFailed,setLoadFailed]=useState(false)
  const [error,setError]=useState('')
  const [notice,setNotice]=useState('')
  const [link,setLink]=useState('')
  const invitationState=(item:GuestInvitation)=>item.revokedAt?'Revoked':Date.parse(item.expiresAt)<=Date.now()?'Expired':item.redeemedAt?'Accepted':'Not accepted yet'
  const invitations=useListFilter(items,{storageKey:'guest-invitations',text:item=>[item.email],filters:[{key:'state',label:'Status',get:invitationState,options:['Accepted','Not accepted yet','Expired','Revoked'].map(value=>({value,label:value}))}]})
  const request=useRef<{key:string;id:string;expiry:string}|null>(null)
  useEffect(()=>{
    let active=true
    void api.list(context.termId).then(rows=>{if(active){setItems(rows);setLoadFailed(false)}}).catch(()=>{if(active)setLoadFailed(true)}).finally(()=>{if(active)setLoading(false)})
    return ()=>{active=false}
  },[api,context.termId,attempt])
  async function mutate(action:()=>Promise<void>,which:string) {
    setBusy(true);setActing(which);setError('');setNotice('');setLink('')
    try {await action();setItems(await api.list(context.termId))}
    catch {setError('We couldn\'t confirm that change. Refresh the page and try again. If it keeps failing, you may no longer be an access admin.')}
    finally {setBusy(false);setActing('')}
  }
  async function create(event?:FormEvent,replaces?:GuestInvitation) {
    event?.preventDefault()
    if(!Number.isInteger(Number(days))||Number(days)<1||Number(days)>14){setError('Choose a whole number of days between 1 and 14.');return}
    const key=JSON.stringify([replaces?.id??'',replaces?.version??0,replaces?.email??email,days])
    if(request.current?.key!==key)request.current={key,id:crypto.randomUUID(),expiry:new Date(Date.now()+Number(days)*86400000).toISOString()}
    const current=request.current
    await mutate(async()=>{
      const result=await api.create(context.termId,replaces?.email??email,current.id,current.expiry,replaces)
      if(result.token)setLink(invitationUrl(window.location.origin,result.token))
      setNotice(result.token ? 'Invitation created. Copy the link now. You won\'t be able to see it again after you leave this page.' : 'This invitation was already created, but its link can\'t be shown again. Renew it to get a new link.')
      request.current=null
    },replaces?'renew:'+replaces.id:'create')
  }
  return <div className="guest-admin">
    <PageHeading title="Guest invitations" description="Invite people outside the org to see specific tasks or deliverables. Only access admins can invite guests." />
    <Card raised className="guest-card" aria-labelledby="guest-invite-h">
      <h2 id="guest-invite-h">Invite a guest</h2>
      <p className="guest-card__lede">A new guest starts with nothing shared. Share each task or deliverable with them separately. Guests can't see the member directory or committee pages.</p>
      <form className="guest-form" onSubmit={event=>void create(event)}>
        <TextField id="guest-email" label="Guest Google email" type="email" required value={email} autoComplete="off" onChange={event=>setEmail(event.target.value)} hint="The email they'll sign in with. It doesn't have to be a school account." />
        <TextField id="guest-days" label="Days of access" type="number" min="1" max="14" required value={days} onChange={event=>setDays(event.target.value)} hint="The default is 14 days. Renewing creates a new link, and the old one stops working." />
        <div className="guest-acts"><Button type="submit" variant={link?'secondary':'primary'} disabled={busy&&acting!=='create'||loading} pending={acting==='create'} pendingLabel="Creating…">Create invitation link</Button></div>
      </form>
      <p className="guest-card__note">We don't email this for you. Copy the link and share it yourself, and remember that the guest must sign in with this exact Google account.</p>
    </Card>
    {error?<p className="guest-alert" role="alert">{error}</p>:null}
    {notice?<p className="guest-notice" role="status">{notice}</p>:null}
    {link?<Card className="guest-card" aria-labelledby="guest-link-h">
      <h2 id="guest-link-h">Copy this invitation now</h2>
      <p className="guest-card__lede">This link disappears when you leave the page.</p>
      <CopyLine value={link} ariaLabel="Copy invitation link" />
      <div className="guest-acts"><Button variant="quiet" onClick={()=>setLink('')}>Hide invitation link</Button></div>
    </Card>:null}
    <section className="guest-list-section" aria-labelledby="guest-list-h">
      <div className="guest-list-head"><h2 id="guest-list-h">Your invitations</h2>{items.length?<span className="guest-list-n">{items.length}</span>:null}</div>
      <p className="guest-list-lede">See who has accepted and when their access ends.</p>
      {loading&&!items.length?<Skeleton rows={2} label="Loading invitations"/>
      :loadFailed?<InlineError title="Couldn't load your invitations" description="Check your connection and try again." onRetry={()=>{setLoading(true);setAttempt(n=>n+1)}}/>
      :items.length===0?<StageEmptyState level={3} compact framed art="noOneMatches" title="No invitations yet" description="Create one above, then share the link with the speaker or partner yourself. You can check here when each person's access ends."/>
      :<>{items.length>6?<ListToolbar filter={invitations} label="Search invitations" placeholder="Search by email" noun={['invitation','invitations']}/>:null}
        {!invitations.results.length?<EmptyResults query={invitations.query} noun="invitations" onClear={invitations.clear}/>
        :<ul className="guest-list">{invitations.results.map(item=>{const state=invitationState(item);return <li key={item.id}><Card className="guest-inv">
          <div className="guest-inv__top"><Avatar name={item.email} size="sm"/><h3>{item.email}</h3><StatusPill state={state==='Accepted'?'accepted':state==='Not accepted yet'?'proposed':'cancelled'} label={state} tone={state==='Accepted'?'ok':state==='Not accepted yet'?'info':'neutral'}/></div>
          <p className="guest-inv__meta">Ends {formatDateTime(item.expiresAt)} · {item.scopeMode === 'explicit_records' ? (item.sharedRecordCount === undefined ? 'Some work shared' : `${item.sharedRecordCount} ${item.sharedRecordCount === 1 ? 'item' : 'items'} shared`) : 'Nothing shared yet'}</p>
          {!item.revokedAt?<div className="guest-acts">
            <Button variant="secondary" size="sm" disabled={busy&&acting!=='renew:'+item.id} pending={acting==='renew:'+item.id} pendingLabel="Renewing…" aria-label={'Renew invitation for '+item.email} onClick={()=>void create(undefined,item)}>Renew</Button>
            <Button variant="danger" size="sm" disabled={busy&&acting!=='revoke:'+item.id} pending={acting==='revoke:'+item.id} pendingLabel="Revoking…" aria-label={'Revoke access for '+item.email} onClick={()=>{void(async()=>{if(await confirmSheet({title:`Revoke access for ${item.email}?`,body:'They are signed out of this invitation right away. You can invite them again later.',confirmLabel:'Revoke access',cancelLabel:'Cancel',tone:'danger'}))await mutate(async()=>{await api.revoke(item,crypto.randomUUID());toast('Access revoked. The guest is signed out of this invitation.')},'revoke:'+item.id)})()}}>Revoke access</Button>
          </div>:null}
        </Card></li>})}</ul>}</>}
    </section>
  </div>
}

export function RedeemPage({gateway}:{gateway:AuthGateway}) {
  const auth=useLoaderData() as AuthResult
  // Lazy state survives StrictMode replay; never persist the bearer through an OAuth redirect.
  const [token]=useState(()=>readInvitationFragment(window.location.hash))
  const [busy,setBusy]=useState<''|'redeem'|'signin'>('')
  const [error,setError]=useState('')
  const [otherShared,setOtherShared]=useState(()=>auth.state==='authorized'&&isGuest(auth))
  const navigate=useNavigate()
  useEffect(()=>{window.history.replaceState(window.history.state,'',appPath('/guest/redeem'))},[])
  async function redeem() {
    if(!token||!gateway.guests)return
    setBusy('redeem');setError('')
    try {await gateway.guests.redeem(token);await navigate('/my-part',{replace:true})}
    catch {
      setError('Couldn\'t accept this invitation. Make sure you\'re signed in with the Google account it was sent to. If the link expired or was already used, ask the organizer who invited you for a new one.')
      const current=await gateway.readContext().catch(()=>null)
      setOtherShared(current?.state==='authorized'&&isGuest(current))
      setBusy('')
    }
  }
  async function signIn() {
    setBusy('signin');setError('')
    try {await gateway.signOut();await gateway.beginGoogle('/guest/redeem')}
    catch {setError('Couldn\'t start Google sign-in. Try again, or ask the organizer who invited you.');setBusy('')}
  }
  return <div className="signin stage">
    <StageLight haze={10} />
    <div className="si-grain" aria-hidden="true" />
    <main className="si-main">
      <div className="si si--single">
        <div className="si-card">
          <img className="si-logo si-logo--card" src={`${import.meta.env.BASE_URL}brand/tedx-logo-on-dark.png`} width={2087} height={322} alt={`${eventName}, x = independently organized TED event`} />
          <h1>Accept your guest invitation</h1>
          <p>Sign in with the Google account the invite was sent to. It doesn't have to be a school account. You'll see only the work shared with you, until your invitation ends.</p>
          {!token?<p className="si-note" role="status">Open the invite link again after signing in, and accept it here. If you lost the link, ask the organizer who invited you for a new one.</p>:null}
          {auth.state==='unavailable'?<p className="si-note si-note--alert" role="status">Google sign-in isn't working right now. Ask the organizer who invited you.</p>:null}
          {error?<p className="si-note si-note--alert" role="alert">{error}</p>:null}
          {token?<button type="button" className="si-btn si-btn--primary" aria-disabled={!!busy||!gateway.guests||['unavailable','signed_out','error'].includes(auth.state)||undefined} aria-busy={busy==='redeem'||undefined}
            onClick={()=>{if(!busy&&gateway.guests&&!['unavailable','signed_out','error'].includes(auth.state))void redeem()}}>{busy==='redeem'?<><span className="si-spin" aria-hidden="true"/>Accepting…</>:'Accept invitation'}</button>:null}
          <button type="button" className={token?'si-btn si-btn--glass':'si-btn si-btn--primary'} aria-disabled={!!busy||auth.state==='unavailable'||undefined} aria-busy={busy==='signin'||undefined}
            onClick={()=>{if(!busy&&auth.state!=='unavailable')void signIn()}}>{busy==='signin'?<><span className="si-spin" aria-hidden="true"/>Opening Google…</>:<><span className="si-g"><GoogleG/></span>Sign in or switch Google account</>}</button>
          {otherShared?<Link className="si-btn si-btn--glass" to="/shared">Open work already shared with you</Link>:null}
          <Link className="si-guest" to="/login">Back to sign-in</Link>
        </div>
      </div>
    </main>
    <p className="si-foot">{licenseLine}</p>
  </div>
}
