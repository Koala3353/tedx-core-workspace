import {useAutoRefresh} from '../shared/useAutoRefresh'
import {refreshKey,settled} from '../shared/settled'
import{createContext,useCallback,useContext,useEffect,useRef,useState,type ReactNode}from 'react'
import{Link,useLocation}from 'react-router'
import{Bell}from 'lucide-react'
import type{NotificationsApi,NotificationPage}from './api'
import {syncDevice} from './push'
import '../overview/overview.css'
import './notifications.css'
export type Center={api:NotificationsApi;term:string;page:number;setPage:(v:number)=>void;value:NotificationPage|null;error:boolean;refresh:()=>void;
 /** Change the loaded page in place (optimistic), so the bell badge updates before the server answers. */
 patch:(update:(value:NotificationPage)=>NotificationPage)=>void}
export const Context=createContext<Center|null>(null)
export function NotificationCenter({api,term,identity,children}:{api?:NotificationsApi;term:string;identity:string;children:ReactNode}){return api?<CenterBody key={term+identity} api={api} term={term}>{children}</CenterBody>:children}
function CenterBody({api,term,children}:{api:NotificationsApi;term:string;children:ReactNode}){const[page,setPage]=useState(1),[epoch,setEpoch]=useState(0),[state,setState]=useState<{key:string;value:NotificationPage|null;error:boolean}|null>(null),{pathname}=useLocation(),key=refreshKey(term+':'+page,epoch),refresh=useCallback(()=>setEpoch(n=>n+1),[]),loadedAt=useRef(0);
 useEffect(()=>{let live=true;void api.read(term,page).then(value=>{if(live){loadedAt.current=Date.now();setState({key,value,error:false})}}).catch(()=>{if(live)setState({key,value:null,error:true})});return()=>{live=false}},[api,key,page,term]);
 // Every signed-in page shows the bell, so this is the busiest poll in the app: once a minute
 // while visible (slower when idle, jittered), on return to the tab, when a command reports a
 // change, and on navigation only when the count is more than 15 seconds old.
 useAutoRefresh(refresh,{intervalMs:60_000});
 useEffect(()=>{window.addEventListener('notifications-changed',refresh);return()=>window.removeEventListener('notifications-changed',refresh)},[refresh]);
 // Device notifications: re-save this browser's subscription if the browser rotated it. Never prompts.
 useEffect(()=>{const push=api.push;if(!push)return;const sync=()=>void syncDevice(push,term).catch(()=>undefined);sync();
  const listen=(event:MessageEvent)=>{if((event.data as{type?:unknown}|null)?.type==='push-subscription-changed')sync()}
  if(!('serviceWorker' in navigator))return;navigator.serviceWorker.addEventListener('message',listen);return()=>navigator.serviceWorker.removeEventListener('message',listen)},[api,term]);
 useEffect(()=>{if(loadedAt.current&&Date.now()-loadedAt.current>15_000)refresh()},[pathname,refresh]);
 const patch=useCallback((update:(value:NotificationPage)=>NotificationPage)=>setState(s=>s?.value?{...s,value:update(s.value)}:s),[])
 const current=settled(state,key),value=current?.value??null;
 // Opening a task (from anywhere, not just the bell) marks the updates about it as read. Updates that
 // arrive while the page is already open stay unread, because the person may not be looking.
 const visit=useRef({pathname:'',at:0,done:''});
 useEffect(()=>{if(visit.current.pathname!==pathname)visit.current={pathname,at:Date.now(),done:''};
  const n=value?.items.find(i=>!i.read&&i.href===pathname&&Date.parse(i.at)<=visit.current.at);
  if(!n||visit.current.done===n.id+n.version)return;visit.current.done=n.id+n.version;
  void api.run({kind:'read',id:n.id,read:true,version:n.version,snapshot:n.snapshot},crypto.randomUUID()).then(r=>{if(r.ok)refresh()}).catch(()=>undefined)},[pathname,value,api,refresh]);
 return <Context.Provider value={{api,term,page,setPage,value,error:current?.error??false,refresh,patch}}>{children}</Context.Provider>
}
/** Unread count from the already-loaded notification page; null when unavailable. No extra request. */
export function useUnreadCount():number|null{const c=useContext(Context);return c?.value?.unread??null}
export function NotificationBadge(){const c=useContext(Context);if(!c)return null;const unread=c.value?.unread
 return <Link className="icon-button" to="/notifications" aria-label={c.value?`Notifications · ${c.value.unread} unread`:'Notifications'} title="Notifications"><Bell className="icon" size={20} strokeWidth={1.5} aria-hidden="true"/>{unread?<span className="icon-button__count" aria-hidden="true">{unread>99?'99+':unread}</span>:null}</Link>}
