import {useEffect,useId,useRef,useState,type FormEvent} from 'react'
import {useFinDecision} from '../finance/DecisionMemory'
import {forgetRecordDrafts} from '../auth/draftScope'
import {PersonPicker,personOptions} from '../../components/list'
import {Button,Card,TextAreaField,TextField,confirmSheet,focusFirstInvalid,toast} from '../../components/stage'
import {EditorSaveBar,firstInvalid} from '../rooms/EditorSaveBar'
import {labelPeople,usePeopleOptions} from '../people/peopleOptions'
import type {EvaluationCommand,EvaluationRecord,EvaluationsApi,EvaluationSetup} from './api'

export type EvaluationEdit={kind:'submit'|'note'|'prepareRelease';record:EvaluationRecord}|
  {kind:'publishRelease';record:EvaluationRecord;draft:EvaluationRecord['releaseDrafts'][number]}|
  {kind:'grantExport';caseRecord:EvaluationSetup['rounds'][number]['cases'][number];people:EvaluationSetup['people']}
const title={submit:'Your feedback',note:'Add a reviewer note',prepareRelease:'Write a summary',
  publishRelease:'Review and release summary',grantExport:'Approve a download'}
const sendLabel={submit:'Save feedback',note:'Save note',prepareRelease:'Save summary',publishRelease:'Release this summary',grantExport:'Approve download'}

export function EvaluationEditor({api,term,edit,checking,refresh,saved,close}:{api:EvaluationsApi;term:string;edit:EvaluationEdit;
  checking:boolean;refresh:()=>void;saved:(notice:string)=>void;close:()=>void}){
  const r='record'in edit?edit.record:null,own=r?.submissions.find(s=>s.own)
  const people=usePeopleOptions(term).people
  const id=useId(),formId=id+'form',running=useRef(false),caseId=r?.caseId??('caseRecord'in edit?edit.caseRecord.id:'')
  const version=edit.kind==='submit'?own?.revision??0:edit.kind==='publishRelease'?edit.draft.version:r?.version??('caseRecord'in edit?edit.caseRecord.version:0)
  const initial={...Object.fromEntries(r?.template.map(p=>['answer_'+p.key,own?.answers?.[p.key]??''])??[]),
    __base:String(version),__dirty:'',body:'',member:'',purpose:'',expires:''}
  const m=useFinDecision(api,'prism:'+term+':'+caseId+':'+edit.kind,initial)
  const fields=m.fields,stale=Number(fields.__base)!==version,dirty=fields.__dirty==='1'
  const [invalid,setInvalid]=useState<{field:string;message:string}|null>(null),form=useRef<HTMLFormElement>(null)
  useEffect(()=>{if(invalid&&form.current)focusFirstInvalid(form.current)},[invalid])
  const fe=(name:string)=>invalid?.field===name?invalid.message:undefined
  const changed=(key:string,value:string)=>{setInvalid(null);m.change({...fields,[key]:value,__dirty:'1'})}
  async function send(command?:EvaluationCommand){
    if(running.current)return
    running.current=true
    try{const result=await m.run(command);if(result)saved(edit.kind==='submit'?'Feedback saved.':
      edit.kind==='note'?'Reviewer note saved.':edit.kind==='prepareRelease'?'Summary saved. Next, another reviewer needs to release it.':
      edit.kind==='publishRelease'?'Summary released.':'Download approved.');else{toast('Couldn\'t save. Your text is kept. Check the message by the button.',{tone:'error'});refresh()}}
    finally{running.current=false}
  }
  function submit(e:FormEvent){
    e.preventDefault();if(m.locked||checking||stale)return
    const bad=form.current&&firstInvalid(form.current,id)
    if(bad){setInvalid(bad);return}
    const base=Number(fields.__base)
    if(edit.kind==='submit'&&r)void send({term,kind:'submit',caseId,revision:base,withdraw:false,
      answers:Object.fromEntries(r.template.map(p=>[p.key,fields['answer_'+p.key]??'']))})
    else if(edit.kind==='note')void send({term,kind:'note',caseId,version:base,body:fields.body})
    else if(edit.kind==='prepareRelease'&&r)void send({term,kind:'prepareRelease',caseId,version:base,subject:r.subjectId,summary:fields.body})
    else if(edit.kind==='publishRelease'&&r)void send({term,kind:'publishRelease',draft:edit.draft.id,version:base,subject:r.subjectId})
    else if(edit.kind==='grantExport'&&/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(fields.expires)){
      const expiry=new Date(fields.expires+':00+08:00')
      if(Number.isFinite(expiry.getTime()))void send({term,kind:'grantExport',caseId,version:base,member:fields.member,
        expiresAt:expiry.toISOString(),purposeReference:fields.purpose})
    }
  }
  function discard(){forgetRecordDrafts(caseId);close()}
  async function closeEditor(){
    if(dirty&&!await confirmSheet({title:'Discard what you wrote?',body:'Closing removes what you entered in this form, because it isn\'t saved yet.',
      confirmLabel:'Discard entries',cancelLabel:'Keep editing',tone:'danger'}))return
    discard()
  }
  return <Card raised className="prism-editor" aria-labelledby={id+'title'}>
    <h2 className="prism-editor__title" id={id+'title'}>{title[edit.kind]}</h2>
    {r?<p className="prism-muted"><strong>{r.subject}</strong> · {r.round}</p>:null}
    {stale&&!m.pending?<div role="alert" className="prism-note prism-note--warn"><p>This record changed since you opened it. What you typed is still here. Check the latest version before sending.</p>
      <Button variant="secondary" size="sm" onClick={()=>m.change({...fields,__base:String(version)})}>Keep my text and continue</Button></div>:null}
    <form id={formId} ref={form} noValidate onSubmit={submit} data-unsaved-changes={dirty} data-pending-command={m.locked}>
      <fieldset disabled={m.locked||stale||checking}>
        {edit.kind==='submit'&&r?<><p className="prism-muted">Saving creates a new version. Earlier versions are kept. Reviewers can see your name.</p>
          {r.template.map(p=><TextAreaField placeholder="Type your answer here" key={p.key} id={id+p.key} label={p.label} value={fields['answer_'+p.key]??''}
            required={p.required} maxLength={p.maxLength} error={fe(p.key)} onChange={e=>changed('answer_'+p.key,e.target.value)}/>)}</>:null}
        {edit.kind==='note'||edit.kind==='prepareRelease'?<TextAreaField placeholder={edit.kind==='note'?'Example: Finished every task on time and helped new members':'Example: Strong with deadlines. Next, share updates earlier.'} id={id+'body'} label={edit.kind==='note'?'Reviewer note':'Summary'}
          hint={edit.kind==='note'?'Your name is shown on this note. The person being reviewed doesn\'t see it.':
            'Write a summary for the person being reviewed. Leave out other people\'s names and private details. Another reviewer checks it before release.'}
          required maxLength={edit.kind==='note'?4000:6000} error={fe('body')} value={fields.body} onChange={e=>changed('body',e.target.value)}/>:null}
        {edit.kind==='publishRelease'?<><p>Release this summary to <strong>{edit.record.subject}</strong>. They won't see the individual feedback or reviewer notes.</p>
          <blockquote className="record-text prism-quote">{edit.draft.summary}</blockquote><p className="prism-muted">Check it's the right person and that it doesn't reveal anything about anyone else.</p></>:null}
        {edit.kind==='grantExport'?<>
          <p className="prism-muted">The person you choose can download their own view of this record. They're responsible for keeping the copy private.</p>
          <div className="form-field"><label htmlFor={id+'member'}>Who can download</label><PersonPicker id={id+'member'} value={fields.member} required onChange={value=>changed('member',value)}
            emptyText="No one matches. Only people assigned to this record are listed."
            options={personOptions(labelPeople(edit.people.filter(p=>edit.caseRecord.assignments.some(a=>a.memberId===p.id&&a.active)),people,'membershipId'))}/>
            {fe('member')?<p className="field-error" role="alert">Choose who can download.</p>:null}</div>
          <TextField placeholder="Example: For the end-of-term review" id={id+'purpose'} label="Reason for the download" required minLength={3} maxLength={500} error={fe('purpose')} value={fields.purpose} onChange={e=>changed('purpose',e.target.value)}/>
          <TextField id={id+'expires'} label="Available until (Manila time)" type="datetime-local" required error={fe('expires')} value={fields.expires} onChange={e=>changed('expires',e.target.value)}/>
        </>:null}
        {m.error?<p role="alert" className="field-error prism-error">{m.error}</p>:null}
        {m.pending?<p role="status" className="prism-muted">We couldn't confirm this was saved. Check before making changes.</p>:null}
        <div className="prism-actions">
          {m.pending?<Button pending={m.busy} pendingLabel="Checking…" disabled={checking} onClick={()=>send()}>Check and retry</Button>:
            <Button type="submit" pending={m.busy} pendingLabel="Saving…">{sendLabel[edit.kind]}</Button>}
          <Button variant="quiet" disabled={m.locked} onClick={()=>void closeEditor()}>Close</Button>
        </div>
      </fieldset>
    </form>
    <EditorSaveBar dirty={dirty&&!m.locked&&!stale} formId={formId} saveLabel={sendLabel[edit.kind]} saving={m.busy} message={invalid?'1 field needs a look':undefined} onDiscard={discard}/>
  </Card>
}

export function EvaluationAction({api,id,command,label,notice,checking,saved,refresh,confirm,confirmLabel,danger}:{api:EvaluationsApi;id:string;
  command:EvaluationCommand;label:string;notice:string;checking:boolean;saved:(notice:string)=>void;refresh:()=>void;
  confirm?:{title:string;body:string};confirmLabel?:string;danger?:boolean}){
  const m=useFinDecision(api,'prism:'+command.term+':'+id+':'+command.kind,{})
  const running=useRef(false)
  async function act(){
    if(running.current)return false
    running.current=true
    try{const result=await m.run(m.pending?undefined:command);if(result){saved(notice);return true}refresh();return false}
    finally{running.current=false}
  }
  return <div className="prism-action">
    <Button variant={danger?'danger':'secondary'} disabled={checking} pending={m.busy} pendingLabel="Saving…" onClick={()=>{
      if(m.pending||!confirm)return act()
      void (async()=>{if(await confirmSheet({title:confirm.title,body:confirm.body,confirmLabel:confirmLabel??label,cancelLabel:'Cancel',tone:danger?'danger':'default'}))await act()})()
    }}>{m.pending?'Check and retry':label}</Button>
    {m.error?<p role="alert" className="field-error prism-error">{m.error}</p>:null}
  </div>
}
