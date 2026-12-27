import { isUuid as uuid } from '../../lib/uuid'
export type WorkReferenceValue={value:string;termId:string;termLabel:string}
export function validReferenceText(value:unknown,kind:'task'|'deliverable'){
 if(typeof value!=='string')return false
 const match=value.match(kind==='task'?/^TASK-([0-9]{3,16})$/:/^DEL-([0-9]{3,16})$/)
 if(!match)return false
 const number=Number(match[1]);return Number.isSafeInteger(number)&&number>0&&String(number).padStart(3,'0')===match[1]
}
export function validWorkReference(value:unknown,kind:'task'|'deliverable',term?:string):value is WorkReferenceValue{
 const r=value as WorkReferenceValue|undefined
 return !!r&&validReferenceText(r.value,kind)&&uuid(r.termId)&&(!term||r.termId===term)&&typeof r.termLabel==='string'&&r.termLabel.trim().length>0&&r.termLabel.length<=200
}
// Missing fields keep older provider projections compatible; they never fabricate an issued reference.
export const optionalWorkReference=(value:unknown,kind:'task'|'deliverable',term?:string)=>value===undefined||value===null||validWorkReference(value,kind,term)
