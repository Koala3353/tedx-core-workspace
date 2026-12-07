import type {FormDefinition} from './catalog/api'
import {validDate,type FormValues} from '../forms/validation'

// Form answers another page can fill in: ?a.<fieldKey>=value. Plain text only, at most 20 answers. Only answers
// that fit the field are used (text, whole numbers in range, real dates); the rest are left for the person to fill.
const answerKey=/^a\.([a-z][a-z0-9_]{0,59})$/

export function readAnswers(params:URLSearchParams,clean:(v:string)=>string):Record<string,string>{
  const out:Record<string,string>=Object.create(null)
  let n=0
  for(const [k,v] of params){const key=answerKey.exec(k)?.[1];if(!key||key in out||n>=20)continue;out[key]=clean(v);n++}
  return out
}

export function writeAnswers(q:URLSearchParams,answers:Record<string,string>){for(const [k,v] of Object.entries(answers))if(v)q.set('a.'+k,v)}

export function prefillAnswers(form:FormDefinition,answers:Record<string,string>):FormValues{
  const out:FormValues={}
  for(const f of form.fields){
    const raw=answers[f.key]
    if(raw===undefined||f.visibleWhen||(f.storage??'custom')!=='custom')continue
    if(f.type==='short_text'||f.type==='long_text'){
      const text=(f.type==='short_text'?raw.replace(/\n/g,' '):raw).trim().slice(0,f.maxLength??1000)
      if(text)out[f.key]=text
    }else if(f.type==='number'){
      const n=Number(raw)
      if(/^-?\d+(\.\d+)?$/.test(raw.trim())&&Number.isFinite(n)&&(f.min===undefined||n>=f.min)&&(f.max===undefined||n<=f.max))out[f.key]=n
    }else if(f.type==='date'&&/^\d{4}-\d{2}-\d{2}$/.test(raw)&&validDate(raw))out[f.key]=raw
  }
  return out
}
