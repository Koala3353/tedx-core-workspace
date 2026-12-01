import type {ReactNode} from 'react'
import {Link} from 'react-router'
import {ChevronLeft} from 'lucide-react'
import {Button,StatusPill} from '../../../components/stage'
import {stateNames,type RequestState} from './api'
import './privacy.css'

/** Shared Stage pieces for the privacy and recovery pages (Batch D). Presentation only. */

/** Back link, title and one muted line, the same on every privacy page. */
export function PrivacyHead({back,title,description,children}:{back?:{to:string;label:string};title:ReactNode;description?:ReactNode;children?:ReactNode}){
 return <>
  {back?<Link className="pv-back" to={back.to}><ChevronLeft size={18} strokeWidth={2} aria-hidden="true"/>{back.label}</Link>:null}
  <header className="pv-head"><h1>{title}</h1>{description?<p>{description}</p>:null}{children}</header>
 </>
}

const requestTone:Record<RequestState,'ok'|'warn'|'info'|'neutral'>={received:'neutral',identity_check:'warn',in_review:'info',referred:'info',fulfilled:'ok'}
/** A privacy request state as a pill: icon plus words, never colour alone. */
export function RequestStatus({state}:{state:RequestState}){return <StatusPill state={state} label={stateNames[state]} tone={requestTone[state]}/>}

/** Previous / Next for paged lists. */
export function Pager({label,page,hasMore,disabled,onPage}:{label:string;page:number;hasMore:boolean;disabled?:boolean;onPage:(next:number)=>void}){
 if(page<=1&&!hasMore)return null
 return <nav className="pv-pager" aria-label={label}>
  <Button variant="secondary" size="sm" disabled={disabled||page<=1} onClick={()=>onPage(page-1)}>Previous</Button>
  <span className="pv-pager__n" aria-live="polite">Page {page}</span>
  <Button variant="secondary" size="sm" disabled={disabled||!hasMore} onClick={()=>onPage(page+1)}>Next</Button>
 </nav>
}

/** A short alert line in amber (errors keep what the person typed). */
export function PvAlert({children}:{children:ReactNode}){return <p className="pv-alert" role="alert">{children}</p>}
/** A calm confirmation line (green). */
export function PvOk({children}:{children:ReactNode}){return <p className="pv-ok" role="status">{children}</p>}

/** Resolve a useFinDecision run for the kit Button: truthy shows the success label, anything else skips it. */
export const settle=(p:Promise<unknown>)=>p.then(r=>r?true:false)
