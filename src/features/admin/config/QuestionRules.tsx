import {Button} from '../../../components/stage'
import type {Condition,FormField} from '../../requests/catalog/api'
import {ConditionEditor} from '../workflows/ConditionEditor'
export function QuestionRules({field,earlier,index,change}:{field:FormField;earlier:FormField[];index:number;change:(next:FormField)=>void}){
 const eligible=earlier.filter(f=>(f.storage??'custom')==='custom'&&['short_text','long_text','number','single_choice','checkbox'].includes(f.type))
 const fresh=():Condition=>{const f=eligible[0];return{op:'eq',field:f.key,value:f.type==='checkbox'?true:f.type==='number'?0:f.options?.[0]?.id??''}}
 const remove=(key:'visibleWhen'|'requiredWhen')=>{const next={...field};delete next[key];change(next)}
 return <details><summary>Rules for question {index}</summary><p>Use earlier ordinary questions by name. A visibility rule hides this question when it doesn't match, and hidden answers aren't submitted. A required rule asks for an answer only when it matches, but Always required still takes precedence. Review and permission requirements don't change.</p>
  {(['visibleWhen','requiredWhen'] as const).map(key=>{const title=key==='visibleWhen'?'visibility':'required',value=field[key];return <section key={key} aria-label={title+' rule for question '+index}><h5>{key==='visibleWhen'?'Show this question when':'Require this question when'}</h5>
   {value?<><ConditionEditor value={value} fields={eligible} path={'question '+index+' '+title} change={c=>change({...field,[key]:c})}/><Button variant="secondary" onClick={()=>remove(key)}>Remove {title} rule for question {index}</Button></>:<Button variant="secondary" disabled={!eligible.length} onClick={()=>change({...field,[key]:fresh()})}>Add {title} rule for question {index}</Button>}
   {!eligible.length?<p>No eligible earlier question is available. Add or move an ordinary question before this one.</p>:null}
  </section>})}
 </details>
}
