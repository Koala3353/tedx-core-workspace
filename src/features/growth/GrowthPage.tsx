import {useCallback,useEffect,useRef,useState} from 'react'
import {useAutoRefresh} from '../shared/useAutoRefresh'
import {Link,useRouteLoaderData,useSearchParams} from 'react-router'
import {EmptyState,ErrorState,LoadingState} from '../../components/FeedbackState'
import {CalendarClock,CalendarPlus,Pencil,Plus,Target} from 'lucide-react'
import {PageHeading} from '../../components/Page'
import {Button,Card,Disclosure,HeroCard,Row,RowList,StatusPill,toast} from '../../components/stage'
import type {WorkspaceContext} from '../auth/gateway'
import {forgetRecordDrafts} from '../auth/draftScope'
import {privateAppointmentIcs} from '../calendar/ics'
import {categoryLabels,type Assignment,type Assignments,type Checkin,type Goal,type GrowthApi,type GrowthWorkspace,type Relationship} from './api'
import {GoalProgress,GrowthAction,GrowthEditor,type GrowthEdit} from './GrowthEditor'
import {formatDateTime,formatDay,formatTime} from '../shared/dates'
import './growth.css'
import { NoAccess, NotSwitchedOn } from '../../components/illustrations'

const during=(start:string,end:string)=>formatDateTime(start)+' to '+(formatDay(start)===formatDay(end)?formatTime(end):formatDateTime(end))
const states={scheduled:'Scheduled',completed:'Completed',missed:'Missed',cancelled:'Cancelled',ended:'Mentorship ended'}
type Choice={kind:'goal';id:string|null}|{kind:'share'|'schedule'|'reschedule'|'note';id:string}
type Actions={api:GrowthApi;term:string;checking:boolean;refresh:()=>void;saved:(notice:string)=>void}

function resolveEdit(w:GrowthWorkspace,q:Choice):GrowthEdit|null{
  if(!w.editable)return null
  const goal=w.goals.find(g=>g.id===q.id&&g.own)
  if(q.kind==='goal')return q.id===null||goal?{kind:'goal',goal}:null
  if(q.kind==='share')return goal?{kind:'share',goal,choices:w.relationships.filter(r=>!r.asMentor&&r.state==='active')}:null
  if(q.kind==='schedule'){
    const relationship=w.relationships.find(r=>r.id===q.id&&r.state==='active')
    return relationship?{kind:'schedule',relationship}:null
  }
  const checkin=w.checkins.find(c=>c.id===q.id&&c.canAct)
  if(!checkin)return null
  if(q.kind==='note')return {kind:'note',checkin}
  const relationship=w.relationships.find(r=>r.id===checkin.relationship&&r.state==='active')
  return relationship?{kind:'schedule',relationship,checkin}:null
}

export function GrowthLink({api,term}:{api:GrowthApi;term:string}){
  const [search]=useSearchParams(),[enabled,setEnabled]=useState<string|null>(null)
  useEffect(()=>{
    let live=true,sequence=0
    const check=()=>{
      const current=++sequence
      void api.enabled(term).then(active=>{if(live&&current===sequence)setEnabled(active?term:null)})
        .catch(()=>{if(live&&current===sequence)setEnabled(null)})
    }
    check();window.addEventListener('focus',check)
    return()=>{live=false;window.removeEventListener('focus',check)}
  },[api,term])
  return enabled===term?<Link className="button button--secondary" to={'/mentoring'+(search.has('term')?'?term='+term:'')}>Goals and mentoring</Link>:null
}

export function GrowthPage({api}:{api:GrowthApi}){
  const workspace=useRouteLoaderData('workspace')as WorkspaceContext
  if(!('memberId'in workspace))return <EmptyState illustration={<NoAccess />} title="Goals and mentoring aren't available" description="Only organizers on this term's roster can use goals and mentoring."/>
  return <GrowthBody key={workspace.termId+':'+workspace.memberId} term={workspace.termId} api={api}/>
}

function GrowthBody({term,api}:{term:string;api:GrowthApi}){
  const [workspace,setWorkspace]=useState<GrowthWorkspace|null>(null)
  const [checking,setChecking]=useState(true),[failed,setFailed]=useState(false)
  const [choice,setChoice]=useState<Choice|null>(null)
  const generation=useRef(0),activeChoice=useRef<Choice|null>(null),lastWorkspace=useRef<GrowthWorkspace|null>(null)
  const editor=useRef<HTMLDivElement>(null),top=useRef<HTMLDivElement>(null)
  const load=useCallback(async()=>{
    const current=++generation.current
    setChecking(true);setFailed(false)
    try{
      const next=await api.read(term)
      if(generation.current!==current)return
      const old=lastWorkspace.current
      if(old){
        const visible=new Set(next?[...next.goals,...next.checkins,...next.relationships].map(r=>r.id):[])
        for(const record of [...old.goals,...old.checkins,...old.relationships])if(!visible.has(record.id))forgetRecordDrafts(record.id)
      }
      if(activeChoice.current&&(!next||!resolveEdit(next,activeChoice.current))){
        forgetRecordDrafts(activeChoice.current.id??'new-goal')
        activeChoice.current=null;setChoice(null)
        if(next)toast('That form was closed because your mentoring assignment or sharing changed.',{tone:'info'})
      }
      lastWorkspace.current=next
      setWorkspace(next)
    }catch{if(generation.current===current)setFailed(true)}
    finally{if(generation.current===current)setChecking(false)}
  },[api,term])
  useEffect(()=>{
    void load()
    return()=>{generation.current++}
  },[load])
  useAutoRefresh(()=>void load(),{intervalMs:30_000})
  useEffect(()=>{
    const expires=workspace?.relationships.filter(r=>r.state==='active').map(r=>Date.parse(r.endsAt)).sort((a,b)=>a-b)[0]
    if(!expires)return
    const delay=Math.min(Math.max(expires-Date.now()+50,50),2147483647)
    const timer=setTimeout(()=>void load(),delay)
    return()=>clearTimeout(timer)
  },[load,workspace])
  useEffect(()=>{if(choice)editor.current?.focus()},[choice])

  function open(q:Choice){activeChoice.current=q;setChoice(q)}
  function close(){activeChoice.current=null;setChoice(null)}
  function saved(message:string){close();toast(message);top.current?.focus({preventScroll:true});void load()}
  const actions={api,term,checking,refresh:()=>void load(),saved}
  const edit=workspace&&choice?resolveEdit(workspace,choice):null
  const own=workspace?.goals.filter(g=>g.own)??[],shared=workspace?.goals.filter(g=>!g.own)??[]
  const live=workspace?.relationships.filter(r=>r.state==='active'&&!r.asMentor)??[]
  const next=workspace?.checkins.find(c=>c.state==='scheduled'&&Date.parse(c.endsAt)>Date.now())
  return <div className="growth">
    <div ref={top} tabIndex={-1} className="growth-anchor">
      <PageHeading title="Goals and mentoring" description="Set a private goal for yourself or share one with a current mentor. Check-ins are optional."/>
    </div>
    {failed?<ErrorState title="Couldn't load goals and mentoring" description="Check your connection and try again. What you typed is still here."
      action={<Button variant="secondary" pending={checking} pendingLabel="Trying again…" onClick={()=>load()}>Try again</Button>}/>:null}
    {!workspace&&checking?<LoadingState title="Loading goals and mentoring"/>:null}
    {!workspace&&!checking&&!failed?<EmptyState illustration={<NotSwitchedOn />} title="Mentoring isn't switched on yet" description="Goals and mentoring aren't open for this term yet. Ask your committee head about mentoring."
      action={<Link className="button button--secondary" to="/people">Find a contact</Link>}/>:null}
    {workspace?<div className="growth-stack" hidden={failed}>
      {next?<HeroCard label={<><CalendarClock size={14} aria-hidden="true"/> Next check-in</>} title={next.title??'Mentoring check-in'}
        subtitle={during(next.startsAt,next.endsAt)}/>:null}
      <p className="growth-muted growth-term">{workspace.termLabel}{checking?<span role="status"> · Updating…</span>:null}</p>
      <div className="growth-stack" inert={checking}>
        {edit?<div ref={editor} tabIndex={-1} className="growth-anchor"><GrowthEditor key={choice?.kind+':'+choice?.id} edit={edit}
          {...actions} close={close}/></div>:null}
        <section className="growth-section" aria-labelledby="growth-mine">
          <div className="st-group__head"><h2 id="growth-mine">My goals</h2>{own.length?<span className="st-group__n">{own.length}</span>:null}
            {workspace.editable&&!edit&&own.length?<span className="st-group__act"><Button size="sm" icon={<Plus/>} onClick={()=>open({kind:'goal',id:null})}>Add a goal</Button></span>:null}</div>
          {!own.length?<Card className="growth-empty"><p>Start with one small goal. You can keep it private and add a target when you are ready.</p>
            {workspace.editable&&!edit?<Button icon={<Plus/>} onClick={()=>open({kind:'goal',id:null})}>Add a personal goal</Button>:null}</Card>:null}
          {own.map(g=><Card key={g.id} className="growth-card">
            <GoalDetails goal={g} relationship={workspace.relationships.find(r=>r.id===g.sharedWith)}/>
            {workspace.editable?<GoalProgress goal={g} {...actions} checking={checking||!!edit}/>:null}
            {!edit?<div className="growth-actions">
              {workspace.editable?<Button variant="secondary" size="sm" icon={<Pencil/>} onClick={()=>open({kind:'goal',id:g.id})}>Edit goal</Button>:null}
              {workspace.editable&&live.length?<Button variant="secondary" size="sm" onClick={()=>open({kind:'share',id:g.id})}>
                {g.sharedWith?'Change who sees it':'Share with a mentor'}</Button>:null}
              {g.hasSharingRecord?<GrowthAction {...actions} command={{kind:'share',term,id:g.id,version:g.version,relationship:null}}
                label="Stop sharing" notice="Sharing stopped. Your goal is still saved."
                confirm={{title:'Stop sharing this goal?',body:'Your mentor stops seeing this goal and its progress, but your goal stays saved.',confirmLabel:'Stop sharing'}}/>:null}
            </div>:null}
          </Card>)}
        </section>
        {shared.length?<RowList title="Goals your mentees shared" count={shared.length}>{shared.map(g=><Row key={g.id} icon={<Target/>}
          title={g.title} meta={'Shared by '+g.learner+' · '+(categoryLabels[g.category]??'Goal')} value={g.progress+'%'}/>)}</RowList>:null}
        <section className="growth-section" aria-labelledby="growth-mentoring">
          <div className="st-group__head"><h2 id="growth-mentoring">Mentoring</h2></div>
          {!workspace.relationships.length?<Card className="growth-empty"><p>No mentor yet. When one is set up for you, you can choose whether to join here.</p>
            <Link className="button button--secondary" to="/people">Find a contact</Link></Card>:null}
          {workspace.relationships.map(r=><Card key={r.id} className="growth-card">
            <div className="growth-card__head"><h3>{r.asMentor?'Mentee: '+r.mentee:'Mentor: '+r.mentor}</h3><RelationshipPill state={r.state}/></div>
            <p className="growth-muted">{during(r.startsAt,r.endsAt)}</p>
            {!edit?<div className="growth-actions">
              {r.state==='offered'&&workspace.editable?<div className="growth-offer"><p>Joining lets you both set up check-ins. You choose which goals to share.</p>
                <GrowthAction {...actions} command={{kind:'consent',term,id:r.id,version:r.version,accept:true}}
                  label="Join mentoring" notice="Mentoring accepted."/></div>:null}
              {r.state==='active'&&workspace.editable?<Button variant="secondary" size="sm" icon={<CalendarPlus/>} onClick={()=>open({kind:'schedule',id:r.id})}>
                Schedule a check-in</Button>:null}
              {r.state!=='ended'?<GrowthAction {...actions} danger command={{kind:'consent',term,id:r.id,version:r.version,accept:false}}
                label={r.state==='offered'?'Decline':'End mentoring'}
                notice="Mentoring ended." confirm={r.state==='offered'?{title:'Decline this mentor?',body:'The offer closes, but you can ask your head if you want a mentor later.',confirmLabel:'Decline'}:
                  {title:'End mentoring?',body:'Your mentor will no longer see your shared goals. You keep your own goals.',confirmLabel:'End mentoring'}}/>:null}
            </div>:null}
          </Card>)}
        </section>
        <section className="growth-section" id="check-ins" aria-labelledby="growth-checkins">
          <div className="st-group__head"><h2 id="growth-checkins">Check-ins</h2>{workspace.checkins.length?<span className="st-group__n">{workspace.checkins.length}</span>:null}</div>
          {!workspace.checkins.length?<p className="growth-muted">No check-ins yet. You can schedule the first one with your mentor.</p>:null}
          {workspace.checkins.map(c=><Card key={c.id} className="growth-card">
            <CheckinDetails checkin={c} relationship={workspace.relationships.find(r=>r.id===c.relationship)}
              {...actions} open={edit?undefined:open}/>
          </Card>)}
        </section>
        {workspace.canManage?<MentoringAssignments {...actions}/>:null}
        <div className="growth-more">
          <Disclosure title="Who can see my goals and notes?">
            <p>Each goal shows who can see it. You can always see your own check-in history. The app's database admins can access stored records for backups and recovery.</p>
            <Link className="button button--secondary" to="/privacy">Privacy information</Link>
          </Disclosure>
          <Disclosure title="Download my goals and notes">
            <p>Download a file (JSON) with your goals and the notes you wrote.</p>
            <DownloadAction label="Download my goals and notes" disabled={checking}
              download={async()=>({name:'my-learning-record.json',type:'application/json;charset=utf-8',data:JSON.stringify(await api.exportOwn(term),null,2)+'\n'})}/>
          </Disclosure>
        </div>
      </div>
    </div>:null}
  </div>
}

const relationshipPill={offered:['pending','Waiting for your answer'],upcoming:['scheduled','Starts later'],active:['active','Active'],ended:['cancelled','Ended']} as const
function RelationshipPill({state}:{state:Relationship['state']}){const [s,l]=relationshipPill[state];return <StatusPill state={s} label={l}/>}
const checkinTone={scheduled:'info',completed:'ok',missed:'warn',cancelled:'neutral',ended:'neutral'} as const

function GoalDetails({goal,relationship}:{goal:Goal;relationship?:Relationship}){
  return <>
    <div className="growth-card__head"><h3>{goal.title}</h3></div>
    <p className="growth-muted">{categoryLabels[goal.category]??'Goal'}{goal.own?' · '+(relationship?'Shared with '+relationship.mentor:'Only you can see this'):''}</p>
    {goal.target?<p className="record-text">{goal.target}</p>:null}
  </>
}

function CheckinDetails({checkin:c,relationship:r,open,...actions}:Actions&{
  checkin:Checkin;relationship?:Relationship;open?:((c:Choice)=>void)
}){
  const now=Date.now(),date=Date.parse(c.startsAt),scheduled=c.state==='scheduled'
  return <>
    <div className="growth-card__head"><h3>{c.title??'Mentoring check-in'}</h3><StatusPill state={c.state} tone={checkinTone[c.state]} label={states[c.state]}/></div>
    <p className="growth-muted">{during(c.startsAt,c.endsAt)}{r?' · With '+(r.asMentor?r.mentee:r.mentor):''}</p>
    {open&&c.canAct?<div className="growth-actions">
      {c.state!=='cancelled'?<Button variant="secondary" size="sm" onClick={()=>open({kind:'note',id:c.id})}>Add a note</Button>:null}
      {scheduled&&date>now?<Button variant="secondary" size="sm" onClick={()=>open({kind:'reschedule',id:c.id})}>Change time</Button>:null}
      {scheduled?(['completed','missed','cancelled'] as const).filter(action=>action==='cancelled'||
        action==='completed'&&date<=now||action==='missed'&&Date.parse(c.endsAt)<=now).map(action=><GrowthAction key={action} {...actions}
        command={{kind:'checkin',term:actions.term,id:c.id,version:c.version,relationship:c.relationship,action,startsAt:null,endsAt:null,title:null}}
        label={action==='completed'?'Mark completed':action==='missed'?'Mark missed':'Cancel check-in'} danger={action==='cancelled'}
        notice={'Check-in '+action+'.'} confirm={action==='cancelled'?{title:'Cancel this check-in?',body:'It is marked cancelled for both of you. You can schedule a new one anytime.',confirmLabel:'Cancel check-in'}:undefined}/>):null}
    </div>:null}
    {c.notes.length?<Disclosure title="Check-in notes" meta={c.notes.length}>
      <ul className="growth-list">{c.notes.map(n=><li key={n.id}>
        <strong>{n.author}</strong> <span className="growth-muted">· {formatDateTime(n.at)}</span>
        {n.body?<p className="record-text">{n.body}</p>:null}
        {n.nextAction?<p className="record-text">Next step: {n.nextAction}</p>:null}
      </li>)}</ul></Disclosure>:null}
    {c.canExport?<Disclosure title="Add to my calendar">
      <p>The calendar file only shows the time and "Private appointment". If the check-in changes later, update it here and download a new file.</p>
      <DownloadAction label="Add to my calendar (.ics)" disabled={actions.checking}
        download={async()=>({name:'private-appointment.ics',type:'text/calendar;charset=utf-8',
          data:privateAppointmentIcs(await actions.api.calendar(actions.term,c.id,c.version))})}/>
    </Disclosure>:null}
  </>
}

function DownloadAction({label,disabled,download}:{label:string;disabled:boolean;download:()=>Promise<{name:string;type:string;data:string}>}){
  const [error,setError]=useState(''),mounted=useRef(true)
  useEffect(()=>{mounted.current=true;return()=>{mounted.current=false}},[])
  async function prepare(){
    setError('')
    try{
      const file=await download()
      if(!mounted.current)return false
      const url=URL.createObjectURL(new Blob([file.data],{type:file.type})),link=document.createElement('a')
      link.href=url;link.download=file.name;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000)
      return true
    }catch{if(mounted.current){setError('Couldn\'t download the file. Reload the page and try again.');toast('Couldn\'t download the file.',{tone:'error'})}return false}
  }
  return <>{error?<p role="alert" className="field-error">{error}</p>:null}
    <Button variant="secondary" disabled={disabled} pendingLabel="Preparing…" successLabel="Downloaded" onClick={()=>prepare()}>{label}</Button></>
}

function MentoringAssignments(actions:Actions){
  const [open,setOpen]=useState(false),[data,setData]=useState<Assignments|null>(null),[failed,setFailed]=useState(false)
  const [version,setVersion]=useState(0),[choice,setChoice]=useState<Assignment|true|null>(null)
  const {api,term}=actions
  useEffect(()=>{
    if(!open)return
    let live=true
    void api.assignments(term).then(value=>{if(live){setData(value);setFailed(false)}})
      .catch(()=>{if(live){setData(null);setFailed(true)}})
    return()=>{live=false}
  },[api,term,open,version])
  function saved(message:string){setChoice(null);setVersion(v=>v+1);actions.saved(message)}
  const latest=data&&typeof choice==='object'&&choice?data.assignments.find(r=>r.id===choice.id):undefined
  return <Disclosure title="Manage mentor assignments" meta={data?data.assignments.length:undefined} onOpenChange={setOpen}>
    {open?<div className="growth-stack">
      {failed?<p role="alert" className="field-error">Couldn't load assignments. Sign in again, then try again.</p>:null}
      {data?<><p className="growth-muted">Approving sends the mentee an offer they can accept or decline. Replacing a mentor ends the old assignment and sends a new offer.</p>
        {choice?<GrowthEditor key={latest?.id??'new'} {...actions} edit={{kind:'assignment',data,previous:latest}}
          close={()=>setChoice(null)} saved={saved} refresh={()=>{setVersion(v=>v+1);actions.refresh()}}/>:
          <div className="growth-actions"><Button icon={<Plus/>} onClick={()=>setChoice(true)}>New assignment</Button>
            <Button variant="quiet" onClick={()=>setVersion(v=>v+1)}>Refresh list</Button></div>}
        {data.assignments.length?<ul className="growth-list">{data.assignments.map(r=><li key={r.id}>
          <strong>{r.mentee} · {r.mentor}</strong><p className="growth-muted">{r.state} · {during(r.startsAt,r.endsAt)}</p>
          {!choice?<div className="growth-actions"><Button variant="secondary" size="sm" onClick={()=>setChoice(r)}>Replace {r.mentee}'s mentor</Button>
            {!r.revoked?<GrowthAction {...actions} danger command={{kind:'consent',term,id:r.id,version:r.version,accept:false}}
              label="End assignment" notice="Assignment ended." saved={saved}
              confirm={{title:'End this mentoring assignment?',body:'The mentor loses access to shared goals, but the history stays.',confirmLabel:'End assignment'}}/>:null}
          </div>:null}
        </li>)}</ul>:<p className="growth-muted">No assignments yet.</p>}
      </>:!failed?<LoadingState title="Loading assignments" rows={2}/>:null}
    </div>:null}
  </Disclosure>
}
