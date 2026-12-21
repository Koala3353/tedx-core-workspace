import {Button} from '../../../components/stage'
import {RepeatableQuestions} from './RepeatableQuestions'
import {FormTemplates} from './FormTemplates'
import {ordinaryQuestionTypes,newQuestion,freshQuestionKey,type NewQuestionType} from './question-factory'
import {useState} from 'react'
import {TextField} from '../../../components/TextField'
import type {Condition,FormDefinition,FormField} from '../../requests/catalog/api'
import type {WorkflowDefinition} from './api'
import {QuestionRules} from './QuestionRules'
import {useFlip} from '../../../components/useFlip'

const types={...ordinaryQuestionTypes,line_items:'Repeatable rows'} as const
type NewType=NewQuestionType
const freshKey=freshQuestionKey
const refs=(condition:Condition|undefined,depth=0):string[]=>!condition||typeof condition!=='object'||depth>4?[]:'conditions'in condition?Array.isArray(condition.conditions)?condition.conditions.flatMap(c=>refs(c,depth+1)):[]:typeof condition.field==='string'?[condition.field]:[]
const allConditions=(form:FormDefinition,workflow:WorkflowDefinition)=>[...form.fields.flatMap(f=>[f.requiredWhen,f.visibleWhen]),...workflow.stages.map(s=>s.condition)]
function mentionsOption(c:Condition|undefined,field:string,option:string,depth=0):boolean{return !!c&&typeof c==='object'&&depth<=4&&('conditions'in c?Array.isArray(c.conditions)&&c.conditions.some(x=>mentionsOption(x,field,option,depth+1)):c.field===field&&(Array.isArray(c.value)?c.value.includes(option):c.value===option))}
function ordered(value:FormDefinition,sections=value.sections,fields=value.fields):FormDefinition{
 return{...value,sections,fields:[...sections.flatMap(s=>fields.filter(f=>f.section===s.key)),...fields.filter(f=>!sections.some(s=>s.key===f.section))]}
}
function orderedConditions(value:FormDefinition){return value.fields.every((f,i)=>[...refs(f.requiredWhen),...refs(f.visibleWhen)].every(key=>value.fields.findIndex(x=>x.key===key)>=0&&value.fields.findIndex(x=>x.key===key)<i))}
function swap<T>(items:T[],index:number,direction:number){const result=[...items],next=index+direction;if(next>=0&&next<items.length)[result[index],result[next]]=[result[next],result[index]];return result}
const newField=newQuestion
export function FormStructureEditor({value,workflow,restricted,change}:{value:FormDefinition;workflow:WorkflowDefinition;restricted:boolean;change:(next:FormDefinition)=>void}){
 const[type,setType]=useState<NewType>('short_text'),[error,setError]=useState(''),flip=useFlip<HTMLDivElement>()
 // Reorders apply instantly; the swapped rows glide into place and focus stays on the pressed control.
 function move(group:string,row:string,attr:string,dir:'up'|'down',apply:()=>void){
  flip.capture(group,()=>{const el=flip.ref.current?.querySelector(`[data-flip="${row}"]`);return el?.querySelector<HTMLButtonElement>(`[${attr}="${dir}"]:not(:disabled)`)??el?.querySelector<HTMLButtonElement>(`[${attr}]:not(:disabled)`)??null})
  apply()
 }
 const count=value.fields.reduce((n,f)=>n+1+(Array.isArray(f.itemFields)?f.itemFields.length:0),0)
 function commit(next:FormDefinition){if(!orderedConditions(next)){setError('Keep questions used by conditions before the questions that depend on them. The draft was not changed.');return}setError('');change(next)}
 const patch=(key:string,p:Partial<FormField>)=>{setError('');change({...value,fields:value.fields.map(f=>f.key===key?{...f,...p}:f)})}
 const moveSection=(i:number,d:number)=>ordered(value,swap(value.sections,i,d))
 function moveField(i:number,d:number){const field=value.fields[i],peers=value.fields.filter(f=>f.section===field.section),index=peers.findIndex(f=>f.key===field.key),moved=swap(peers,index,d);return ordered(value,value.sections,value.fields.map(f=>f.section===field.section?moved.shift()!:f))}
 function removalBlocked(f:FormField){return value.fields.length<=1||value.fields.some(other=>other.key!==f.key&&[...refs(other.requiredWhen),...refs(other.visibleWhen)].includes(f.key))||workflow.stages.some(s=>s.entryFields.includes(f.key)||refs(s.condition).includes(f.key))}
 return <div className="form-structure" ref={flip.ref}>
  <p>Add and arrange questions in this private draft. Renaming and moving questions or choices keeps stored answers connected to their original meaning. Published requests keep their original form and answers, and no existing draft is migrated automatically.</p>
  <p>Money, approval identities and decisions belong in their protected workflows. Confidential answers require a restricted request type, since this editor can't widen access. Rules use earlier ordinary questions, and repeatable rows use ordinary child questions that keep their stored identities.</p>
  <FormTemplates value={value} fieldCount={count} change={commit}/>
  <section aria-label="Form sections"><h3>Sections</h3>{value.sections.map((s,i)=><div key={s.key} className="form-structure-section" data-flip={'s:'+s.key}>
   <TextField id={'section-label-'+s.key} label={'Section '+(i+1)+' label'} maxLength={200} value={s.label} onChange={e=>change({...value,sections:value.sections.map(x=>x.key===s.key?{...x,label:e.target.value}:x)})}/>
   <div className="auth-actions"><Button variant="secondary" data-move-s="up" disabled={i===0||!orderedConditions(moveSection(i,-1))} onClick={()=>move('s','s:'+s.key,'data-move-s','up',()=>commit(moveSection(i,-1)))}>Move section {i+1} up</Button><Button variant="secondary" data-move-s="down" disabled={i===value.sections.length-1||!orderedConditions(moveSection(i,1))} onClick={()=>move('s','s:'+s.key,'data-move-s','down',()=>commit(moveSection(i,1)))}>Move section {i+1} down</Button><Button variant="secondary" disabled={value.sections.length<=1||value.fields.some(f=>f.section===s.key)} onClick={()=>commit({...value,sections:value.sections.filter(x=>x.key!==s.key)})}>Remove section {i+1}</Button></div><p>Move its questions to another section before removing it.</p>
  </div>)}<Button variant="secondary" disabled={value.sections.length>=10} onClick={()=>change({...value,sections:[...value.sections,{key:freshKey('section'),label:'New section'}]})}>Add section</Button></section>
  <section aria-label="Form questions"><h3>Questions</h3>{value.fields.map((f,i)=>{
   const choices=Array.isArray(f.options)?f.options:[],protectedField=(f.storage??'custom')!=='custom'||f.type==='currency'||(Array.isArray(f.itemFields)&&f.itemFields.some(c=>(c.storage??'custom')!=='custom'||c.type==='currency'||c.type==='line_items')),peers=value.fields.filter(x=>x.section===f.section),position=peers.findIndex(x=>x.key===f.key)
   return <section key={f.key} className="form-structure-question" data-flip={'q:'+f.key} aria-label={'Question '+(i+1)}><h4>Question {i+1}: {f.label||'Enter a label'} · {types[f.type as NewType]??(f.type==='line_items'?'Repeatable rows':'Protected value')}</h4>
    <fieldset disabled={protectedField}><TextField id={'field-label-'+f.key} label={'Question '+(i+1)+' label'} maxLength={200} value={f.label} onChange={e=>patch(f.key,{label:e.target.value})}/><TextField id={'field-help-'+f.key} label={'Question '+(i+1)+' guidance'} maxLength={1000} value={f.help} onChange={e=>patch(f.key,{help:e.target.value})}/>
    <label>Section for question {i+1}<select aria-label={'Section for question '+(i+1)} value={f.section} onChange={e=>commit(ordered(value,value.sections,value.fields.map(x=>x.key===f.key?{...x,section:e.target.value,...(Array.isArray(x.itemFields)?{itemFields:x.itemFields.map(c=>({...c,section:e.target.value}))}:{})}:x)))}>{value.sections.map(s=><option key={s.key} value={s.key}>{s.label||'Unnamed section'}</option>)}</select></label>
    <label className="configuration-check"><input type="checkbox" checked={f.required} onChange={e=>patch(f.key,{required:e.target.checked})}/>Always require question {i+1}</label>
    <label>Answer privacy for question {i+1}<select aria-label={'Answer privacy for question '+(i+1)} value={f.classification} onChange={e=>patch(f.key,{classification:e.target.value as FormField['classification']})}><option value="ordinary">Same access as this request</option><option value="confidential" disabled={!restricted}>Confidential · restricted request only</option></select></label>
    {['short_text','long_text','url'].includes(f.type)?<TextField id={'field-length-'+f.key} label={'Maximum characters for question '+(i+1)} type="number" min={1} max={20000} value={f.maxLength??''} onChange={e=>patch(f.key,{maxLength:e.target.value===''?undefined:Number(e.target.value)})}/>:null}
    {f.type==='number'?<div className="form-structure-limits"><TextField id={'field-min-'+f.key} label={'Minimum for question '+(i+1)} type="number" value={f.min??''} onChange={e=>patch(f.key,{min:e.target.value===''?undefined:Number(e.target.value)})}/><TextField id={'field-max-'+f.key} label={'Maximum for question '+(i+1)} type="number" value={f.max??''} onChange={e=>patch(f.key,{max:e.target.value===''?undefined:Number(e.target.value)})}/></div>:null}
    {['multi_choice','file'].includes(f.type)?<TextField id={'field-items-'+f.key} label={'Maximum selections for question '+(i+1)} type="number" min={1} max={100} value={f.maxItems??''} onChange={e=>patch(f.key,{maxItems:e.target.value===''?undefined:Number(e.target.value)})}/>:null}
    {f.type==='single_choice'||f.type==='multi_choice'?<fieldset><legend>Choices for question {i+1}</legend>{choices.map((o,j)=><div key={o.id} data-flip={'c:'+f.key+':'+o.id}><TextField id={'option-label-'+f.key+'-'+o.id} label={'Question '+(i+1)+' choice '+(j+1)+' label'} maxLength={200} value={o.label} onChange={e=>patch(f.key,{options:choices.map(x=>x.id===o.id?{...x,label:e.target.value}:x)})}/><div className="auth-actions"><Button variant="secondary" data-move-c="up" disabled={j===0} onClick={()=>move('c:'+f.key,'c:'+f.key+':'+o.id,'data-move-c','up',()=>patch(f.key,{options:swap(choices,j,-1)}))}>Move choice {j+1} in question {i+1} up</Button><Button variant="secondary" data-move-c="down" disabled={j===choices.length-1} onClick={()=>move('c:'+f.key,'c:'+f.key+':'+o.id,'data-move-c','down',()=>patch(f.key,{options:swap(choices,j,1)}))}>Move choice {j+1} in question {i+1} down</Button><Button variant="secondary" disabled={choices.length<=1||allConditions(value,workflow).some(c=>mentionsOption(c,f.key,o.id))} onClick={()=>patch(f.key,{options:choices.filter(x=>x.id!==o.id)})}>Remove choice {j+1} from question {i+1}</Button></div></div>)}<Button variant="secondary" disabled={choices.length>=50} onClick={()=>patch(f.key,{options:[...choices,{id:freshKey('option'),label:'New choice'}]})}>Add choice to question {i+1}</Button></fieldset>:null}
    <QuestionRules field={f} earlier={value.fields.slice(0,i)} index={i+1} change={next=>{setError('');change({...value,fields:value.fields.map(x=>x.key===f.key?next:x)})}}/>
    {f.requiredWhen||f.visibleWhen?<p>Dependent questions must keep their order, and choices that other questions refer to can't be removed.</p>:null}
    {f.type==='line_items'?<RepeatableQuestions value={f} index={i+1} restricted={restricted} remaining={50-count} change={next=>{setError('');change({...value,fields:value.fields.map(x=>x.key===f.key?next:x)})}}/>:null}
    <div className="auth-actions"><Button variant="secondary" data-move-q="up" disabled={position===0||!orderedConditions(moveField(i,-1))} onClick={()=>move('q','q:'+f.key,'data-move-q','up',()=>commit(moveField(i,-1)))}>Move question {i+1} up</Button><Button variant="secondary" data-move-q="down" disabled={position===peers.length-1||!orderedConditions(moveField(i,1))} onClick={()=>move('q','q:'+f.key,'data-move-q','down',()=>commit(moveField(i,1)))}>Move question {i+1} down</Button><Button variant="secondary" disabled={removalBlocked(f)} onClick={()=>commit({...value,fields:value.fields.filter(x=>x.key!==f.key)})}>Remove question {i+1} from draft</Button></div>
    {removalBlocked(f)?<p>Keep at least one question. Questions used by review steps or other conditions cannot be removed here.</p>:null}</fieldset>{protectedField?<p>This value is managed by its protected workflow and cannot be edited here.</p>:null}
   </section>
  })}<label>New question type<select aria-label="New question type" value={type} onChange={e=>setType(e.target.value as NewType)}>{Object.entries(types).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label><Button variant="secondary" disabled={count+(type==='line_items'?2:1)>50||value.sections.length===0} onClick={()=>commit(ordered(value,value.sections,[...value.fields,newField(type,value.sections.at(-1)!.key)]))}>Add question</Button><p>Up to 50 questions including repeatable children, 10 sections and 50 choices per question. Save and validate the draft before reviewing its exact changes for publication.</p></section>
  {error?<p role="alert">{error}</p>:null}
 </div>
}
