import {useEffect,useId,useRef,useState,type ComponentProps,type FormEvent} from 'react'
import {PersonPicker,personOptions} from '../../components/list'
import {Button,Card,ProgressBar,SelectField,TextAreaField,TextField,confirmSheet,focusFirstInvalid,toast} from '../../components/stage'
import {forgetRecordDrafts} from '../auth/draftScope'
import {useFinDecision} from '../finance/DecisionMemory'
import {labelPeople,usePeopleOptions} from '../people/peopleOptions'
import {EditorSaveBar,firstInvalid} from '../rooms/EditorSaveBar'
import {categoryLabels,type Assignment,type Assignments,type Category,type Checkin,type Goal,type GrowthApi,type GrowthCommand,type Relationship} from './api'

export const localTime=(value:string)=>new Date(Date.parse(value)+8*3600000).toISOString().slice(0,16)
export const manilaTime=(value:string)=>{
  if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return null
  const time=new Date(value+':00+08:00')
  return Number.isFinite(time.getTime())&&localTime(time.toISOString())===value?time.toISOString():null
}
const clean=(value:string)=>value.trim()||null
type InputOptions=Omit<ComponentProps<typeof TextField>,'id'|'label'|'value'|'onChange'>

export type GrowthEdit=
  {kind:'goal';goal?:Goal}|{kind:'share';goal:Goal;choices:Relationship[]}|
  {kind:'schedule';relationship:Relationship;checkin?:Checkin}|{kind:'note';checkin:Checkin}|
  {kind:'assignment';data:Assignments;previous?:Assignment}

const titleFor=(q:GrowthEdit)=>q.kind==='goal'?q.goal?'Edit goal':'Add a goal':
  q.kind==='share'?'Choose a mentor to share with':q.kind==='schedule'?q.checkin?'Change check-in':'Schedule a check-in':
  q.kind==='note'?'Add a check-in note':q.previous?'Replace mentor':'New mentor assignment'
const sendFor=(q:GrowthEdit)=>q.kind==='goal'?'Save goal':q.kind==='share'?'Share goal':q.kind==='schedule'?
  'Save check-in':q.kind==='note'?'Save check-in note':'Approve assignment'

/** Faded sample text, so each box shows what to type. */
const SAMPLES:Record<string,string>={title:'Example: Lead one meeting on my own',target:'Example: I ran a meeting from start to finish',next:'Example: Draft the agenda by Friday',approval:'Example: OSA-2027-0142'}

export function GrowthEditor({api,term,edit,checking,refresh,saved,close}:{
  api:GrowthApi;term:string;edit:GrowthEdit;checking:boolean;refresh:()=>void;saved:(notice:string)=>void;close:()=>void
}){
  const people=usePeopleOptions(term).people
  const goal='goal'in edit?edit.goal:undefined
  const checkin='checkin'in edit?edit.checkin:undefined
  const relationship=edit.kind==='schedule'?edit.relationship:undefined
  const previous=edit.kind==='assignment'?edit.previous:undefined
  const entity=goal?.id??checkin?.id??relationship?.id??previous?.id??(edit.kind==='assignment'?'new-assignment':'new-goal')
  const currentVersion=goal?.version??checkin?.version??previous?.version??relationship?.version??0
  const [base,setBase]=useState(currentVersion),[dirty,setDirty]=useState(false)
  const [error,setError]=useState<{field:string;message:string}|null>(null)
  const id=useId(),formId=id+'form',running=useRef(false),form=useRef<HTMLFormElement>(null)
  const m=useFinDecision(api,'learning:'+term+':'+entity+':'+edit.kind,{
    title:goal?.title??checkin?.title??'',category:goal?.category??'personal',target:goal?.target??'',
    sharing:goal?.sharedWith??'',startsAt:checkin?localTime(checkin.startsAt):'',
    endsAt:'',duration:checkin?String(Math.round((Date.parse(checkin.endsAt)-Date.parse(checkin.startsAt))/60000)):'30',
    body:'',next:'',mentee:previous?.menteeId??'',mentor:'',approval:'',
  })
  const fields=m.fields,stale=base!==currentVersion
  const success=edit.kind==='goal'?'Goal saved.':edit.kind==='share'?'Goal sharing saved.':
    edit.kind==='schedule'?'Check-in scheduled.':edit.kind==='note'?'Check-in note saved.':'Assignment approved. Now it\'s waiting for the mentee to accept.'
  useEffect(()=>{if(error&&form.current)focusFirstInvalid(form.current)},[error])
  function change(name:string,value:string){m.change({...fields,[name]:value});setDirty(true);setError(null)}
  const err=(name:string)=>error?.field===name?error.message:undefined
  const input=(name:string,label:string,options:InputOptions={})=><TextField id={id+name} label={label} placeholder={SAMPLES[name]}
    value={fields[name]} onChange={event=>change(name,event.target.value)} error={err(name)} {...options}/>
  async function send(command?:GrowthCommand){
    if(running.current)return
    running.current=true
    try{const result=await m.run(command);if(result){setDirty(false);saved(success)}else{toast('Couldn\'t save. What you typed is still here.',{tone:'error'});refresh()}}
    finally{running.current=false}
  }
  function submit(event:FormEvent){
    event.preventDefault()
    if(checking||m.locked||stale)return
    const invalid=form.current&&firstInvalid(form.current,id)
    if(invalid){setError(invalid);return}
    if(edit.kind==='goal'&&!Object.hasOwn(categoryLabels,fields.category)){setError({field:'category',message:'Choose a category.'});return}
    if(edit.kind==='goal'){
      void send({kind:'goal',term,id:goal?.id??null,version:base,title:fields.title,category:fields.category as Category,target:clean(fields.target),
        progress:goal?.progress??0})
    }else if(edit.kind==='share'){
      if(!edit.choices.some(r=>r.id===fields.sharing)){setError({field:'sharing',message:'Choose a mentor.'});return}
      void send({kind:'share',term,id:edit.goal.id,version:base,relationship:fields.sharing})
    }else if(edit.kind==='note'){
      const body=clean(fields.body),next=clean(fields.next)
      if(!body&&!next){setError({field:'body',message:'Write a note or a next step.'});return}
      void send({kind:'note',term,id:edit.checkin.id,version:base,body,next})
    }else if(edit.kind==='schedule'){
      const startsAt=manilaTime(fields.startsAt),duration=Number(fields.duration)
      if(!startsAt){setError({field:'startsAt',message:'Choose a start date and time.'});return}
      if(!Number.isInteger(duration)||duration<1||duration>120){setError({field:'duration',message:'Choose a duration up to 120 minutes.'});return}
      const endsAt=new Date(Date.parse(startsAt)+duration*60000).toISOString()
      void send({kind:'checkin',term,relationship:edit.relationship.id,id:checkin?.id??null,version:checkin?base:0,
        action:'schedule',startsAt,endsAt,title:clean(fields.title)})
    }else if(edit.kind==='assignment'){
      const startsAt=manilaTime(fields.startsAt),endsAt=manilaTime(fields.endsAt)
      if(fields.mentor===fields.mentee){setError({field:'mentor',message:'Choose a mentor who isn\'t the member.'});return}
      if(!startsAt){setError({field:'startsAt',message:'Choose when the mentoring starts.'});return}
      if(!endsAt||startsAt>=endsAt){setError({field:'endsAt',message:'Choose an end date after the start date.'});return}
      void send({kind:'assignment',term,previous:previous?.id??null,version:previous?base:null,mentor:fields.mentor,mentee:fields.mentee,
        startsAt,endsAt,approval:fields.approval})
    }
  }
  function discard(){forgetRecordDrafts(entity);close()}
  async function closeEditor(){
    if(dirty&&!await confirmSheet({title:'Discard these entries?',body:'What you typed in this form isn\'t saved yet. Closing removes it.',
      confirmLabel:'Discard entries',cancelLabel:'Keep editing',tone:'danger'}))return
    discard()
  }
  return <Card raised className="growth-editor" aria-labelledby={id+'title'}>
    <h2 className="growth-editor__title" id={id+'title'}>{titleFor(edit)}</h2>
    {goal?<p className="growth-muted"><strong>{goal.title}</strong></p>:null}
    {relationship?<p className="growth-muted">Check-in with {relationship.asMentor?relationship.mentee:relationship.mentor}</p>:null}
    {stale&&!m.pending?<div role="alert" className="growth-note"><p>This changed since you opened it. Check the latest details before saving.</p>
      <Button variant="secondary" size="sm" disabled={checking} onClick={()=>{setBase(currentVersion);m.change(fields);setError(null)}}>
        Keep my entries and continue</Button></div>:null}
    <form id={formId} ref={form} noValidate onSubmit={submit} data-unsaved-changes={dirty} data-pending-command={m.locked}>
      <fieldset disabled={m.locked||stale||checking}>
        {edit.kind==='goal'?<>
          {input('title','Goal title',{required:true,maxLength:160})}
          <SelectField id={id+'category'} label="Category" value={Object.hasOwn(categoryLabels,fields.category)?fields.category:''} error={err('category')} onChange={e=>change('category',e.target.value)}>
            {!Object.hasOwn(categoryLabels,fields.category)?<option value="">Choose a category</option>:null}
            {Object.entries(categoryLabels).map(([value,label])=><option value={value} key={value}>{label}</option>)}
          </SelectField>
          {input('target','What would progress look like?',{maxLength:1000,hint:'Optional'})}
        </>:null}
        {edit.kind==='share'?<>
          <p className="growth-muted">Your mentor will see this goal, its target and progress while you're paired. You can stop sharing anytime.</p>
          <SelectField id={id+'sharing'} label="Mentor" value={fields.sharing} required error={err('sharing')} onChange={e=>change('sharing',e.target.value)}>
            <option value="">Choose a mentor</option>{edit.choices.map(r=><option key={r.id} value={r.id}>{r.mentor}</option>)}
          </SelectField>
        </>:null}
        {edit.kind==='schedule'?<>
          {input('startsAt','Start (Manila time)',{required:true,type:'datetime-local'})}
          <SelectField id={id+'duration'} label="Duration" value={fields.duration} error={err('duration')} onChange={e=>change('duration',e.target.value)}>
            {[...new Set([15,30,45,60,90,120,Number(fields.duration)])].sort((a,b)=>a-b)
              .map(n=><option key={n} value={n}>{n} minutes</option>)}
          </SelectField>
          {input('title','Check-in title',{maxLength:160,hint:'Optional'})}
        </>:null}
        {edit.kind==='note'?<>
          <p className="growth-muted">You and your mentor or mentee can both read this note. It's kept in the mentee's history with your name on it.</p>
          <TextAreaField placeholder="Example: Finished the first draft this week" id={id+'body'} label="Note" value={fields.body} error={err('body')} onChange={e=>change('body',e.target.value)} maxLength={2000} rows={3}/>
          {input('next','Next step',{maxLength:1000,hint:'Write a note, a next step, or both.'})}
        </>:null}
        {edit.kind==='assignment'?<>
          {previous?<p className="growth-muted">{previous.mentee} · Current mentor {previous.mentor}. The mentee has to accept the new mentor and choose what to share again.</p>:
            <div className="form-field"><label htmlFor={id+'mentee'}>Member (required)</label>
              <PersonPicker id={id+'mentee'} value={fields.mentee} required onChange={value=>change('mentee',value)} options={personOptions(labelPeople(edit.data.people,people,'membershipId'))}/>
              {err('mentee')?<p className="field-error" role="alert">{err('mentee')}</p>:null}</div>}
          <div className="form-field"><label htmlFor={id+'mentor'}>Mentor (required)</label>
            <PersonPicker id={id+'mentor'} value={fields.mentor} required onChange={value=>change('mentor',value)} emptyText="No mentor matches. Only people marked as mentors are listed." options={personOptions(labelPeople(edit.data.people.filter(p=>p.mentor&&p.id!==fields.mentee&&p.id!==previous?.mentorId),people,'membershipId'))}/>
            {err('mentor')?<p className="field-error" role="alert">{err('mentor')}</p>:null}</div>
          {input('startsAt','Starts (Manila time)',{type:'datetime-local',required:true})}
          {input('endsAt','Ends (Manila time)',{type:'datetime-local',required:true})}
          {input('approval','School approval reference',{required:true,minLength:3,maxLength:500})}
        </>:null}
        {m.error?<p role="alert" className="field-error growth-error">{m.error}</p>:null}
        {m.pending?<p data-pending-command="true" className="growth-muted">We couldn't confirm this was saved.</p>:null}
        <div className="growth-actions">
          {m.pending?<Button pending={m.busy} pendingLabel="Retrying…" disabled={checking} onClick={()=>send()}>Retry</Button>:
            <Button type="submit" pending={m.busy} pendingLabel="Saving…">{sendFor(edit)}</Button>}
          <Button variant="quiet" disabled={m.locked} onClick={()=>void closeEditor()}>Close</Button>
        </div>
      </fieldset>
    </form>
    <EditorSaveBar dirty={dirty&&!m.locked&&!stale} formId={formId} saveLabel={sendFor(edit)} saving={m.busy}
      message={error?'1 field needs a look':undefined} onDiscard={discard}/>
  </Card>
}

export function GrowthAction({api,command,label,notice,checking,saved,refresh,confirm,danger}:{
  api:GrowthApi;command:GrowthCommand;label:string;notice:string;checking:boolean;
  saved:(notice:string)=>void;refresh:()=>void;confirm?:{title:string;body:string;confirmLabel?:string};danger?:boolean
}){
  const key='learning:'+command.term+':'+('id'in command?command.id:'assignment')+':'+label
  const m=useFinDecision(api,key,{})
  async function run(retry=false){
    const result=await m.run(retry?undefined:command)
    if(result){saved(notice);return true}
    refresh();return false
  }
  return <div className="growth-action" data-pending-command={m.locked}>
    {m.pending?<Button variant="secondary" size="sm" pending={m.busy} pendingLabel="Retrying…" disabled={checking} onClick={()=>run(true)}>Retry: {label}</Button>:
      <Button variant={danger?'danger':'secondary'} size="sm" disabled={checking} pending={m.busy} pendingLabel="Saving…" onClick={()=>{
        if(!confirm)return run()
        void (async()=>{if(await confirmSheet({title:confirm.title,body:confirm.body,confirmLabel:confirm.confirmLabel??label,cancelLabel:'Keep it',tone:danger?'danger':'default'}))await run()})()
      }}>{label}</Button>}
    {m.error?<p role="alert" className="field-error growth-error">{m.error}</p>:null}
    {m.pending?<p className="growth-muted">We couldn't confirm this was saved.</p>:null}
  </div>
}

export function GoalProgress({goal,api,term,checking,refresh,saved}:{
  goal:Goal;api:GrowthApi;term:string;checking:boolean;refresh:()=>void;saved:(notice:string)=>void
}){
  const id=useId(),[base,setBase]=useState<number|null>(null)
  const m=useFinDecision(api,'learning:'+term+':'+goal.id+':progress',{progress:''})
  const stale=base!==null&&base!==goal.version
  const value=base===null?String(goal.progress):m.fields.progress
  const [invalid,setInvalid]=useState(false)
  async function update(retry=false){
    const value=Number(m.fields.progress)
    if(!retry&&(stale||base===null||!m.fields.progress||!Number.isInteger(value)||value<0||value>100)){if(base!==null&&!stale)setInvalid(true);return false}
    const result=await m.run(retry?undefined:{kind:'goal',term,id:goal.id,version:base!,title:goal.title,category:goal.category,
      target:goal.target,progress:value})
    if(result){setBase(null);saved('Progress saved.');return true}
    refresh();return false
  }
  return <div className="goal-progress" data-pending-command={m.locked} data-unsaved-changes={base!==null}>
    <ProgressBar value={Number(value)||0} max={100} label={`${goal.title}: ${Number(value)||0}% done`}/>
    {stale&&!m.pending?<div role="alert" className="growth-note"><p>The goal changed while you were editing.</p><Button variant="secondary" size="sm" disabled={checking}
      onClick={()=>{setBase(goal.version);m.change(m.fields)}}>Keep my progress and continue</Button></div>:null}
    <form className="growth-inline" onSubmit={event=>{event.preventDefault();void update()}}>
      <TextField placeholder="Example: 50" id={id} type="number" label={'Progress for '+goal.title+' (%)'} min={0} max={100}
        disabled={checking||m.locked||stale} value={value} error={invalid?'Enter a whole number from 0 to 100.':undefined}
        onChange={event=>{setInvalid(false);setBase(v=>v??goal.version);m.change({progress:event.target.value})}}/>
      {m.pending?<Button variant="secondary" pending={m.busy} pendingLabel="Retrying…" disabled={checking} onClick={()=>update(true)}>Retry</Button>:
        <Button type="submit" variant="secondary" disabled={checking||stale||base===null} pending={m.busy} pendingLabel="Saving…">Save progress</Button>}
    </form>
    {m.error?<p role="alert" className="field-error growth-error">{m.error}</p>:null}
  </div>
}
