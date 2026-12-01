import {useEffect,useState,type ReactNode} from 'react'
import {SaveBar} from '../../components/stage'

/**
 * The kit SaveBar for an inline editor that already has its own submit button.
 * It only slides up while the form is dirty AND its submit button is out of view, so the
 * person always has a way to send or discard where their thumb is, without two
 * identical buttons on screen. Save submits the form (native validation and onSubmit run).
 * Used by the PRISM, mentoring, inventory and room booking editors.
 */
export function EditorSaveBar({dirty,formId,saveLabel,saving,message,onDiscard,discardLabel='Discard'}:{
  dirty:boolean;formId:string;saveLabel:string;saving?:boolean;message?:ReactNode;onDiscard:()=>void;discardLabel?:string
}){
  const [hidden,setHidden]=useState(false)
  useEffect(()=>{
    if(!dirty||typeof IntersectionObserver==='undefined')return
    const button=document.getElementById(formId)?.querySelector('[type="submit"]')
    if(!button)return
    const observer=new IntersectionObserver(([entry])=>setHidden(!entry.isIntersecting),{rootMargin:'0px 0px -120px 0px'})
    observer.observe(button)
    return()=>observer.disconnect()
  },[dirty,formId])
  const open=dirty&&hidden
  return <SaveBar dirty={open} saving={open&&saving} form={formId} saveLabel={saveLabel} message={message}
    onDiscard={onDiscard} discardLabel={discardLabel}/>
}

/**
 * For a `noValidate` form: the first field that fails native validation, as a plain message to show
 * under that field (`field` is its id without `prefix`). Null when the form is valid.
 */
export function firstInvalid(form:HTMLFormElement,prefix:string):{field:string;message:string}|null{
  const el=form.querySelector<HTMLInputElement|HTMLSelectElement|HTMLTextAreaElement>('input:invalid,select:invalid,textarea:invalid')
  if(!el)return null
  const v=el.validity,input=el as HTMLInputElement
  const message=v.valueMissing?(el.tagName==='SELECT'||input.type==='radio'?'Choose one.':'Fill this in.'):
    v.rangeOverflow?'Enter '+input.max+' or less.':v.rangeUnderflow?(input.type==='date'?'Choose a later date.':'Enter '+input.min+' or more.'):
    v.tooShort?'Use at least '+input.minLength+' characters.':v.tooLong?'Use '+input.maxLength+' characters or fewer.':
    v.badInput||v.typeMismatch||v.stepMismatch?'Check this value.':el.validationMessage
  const key=el.id||el.name
  return {field:key.startsWith(prefix)?key.slice(prefix.length):key,message}
}
