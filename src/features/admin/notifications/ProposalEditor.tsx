import {useId,useState} from 'react'
import {formatDateTime,formatDay} from '../../shared/dates'
import {Button,Checkbox,StatusPill} from '../../../components/stage'
import './rules.css'
import {defaultProposal,externalTemplate,planReminder,type NotificationProposal,type PlannedReminder} from './proposal'
export function ProposalEditor({value,onChange,disabled=false}:{value?:NotificationProposal;onChange?:(v:NotificationProposal)=>void;disabled?:boolean}={}){
 const[localRule,setRule]=useState(defaultProposal),[due,setDue]=useState('2027-04-17'),[rows,setRows]=useState<PlannedReminder[]|null>(null),[error,setError]=useState(''),[dirty,setDirty]=useState(false),id=useId(),rule=value??localRule
 function change(next:NotificationProposal){if(disabled)return;if(onChange)onChange(next);else setRule(next);setRows(null);setError('');setDirty(true)}
 function preview(){setRows(null);setError('');try{const d=Date.parse(due+'T00:00:00Z');if(!Number.isFinite(d))throw Error();setRows(planReminder(rule,'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaa8',due,new Date(d-3*86400000).toISOString(),new Date(d+5*86400000).toISOString()))}catch{setError('Pick a valid example date, use whole numbers for the timings, and give quiet hours a different start and end. Your settings are still here.')}}
 const hour=(key:'hour'|'quietStart'|'quietEnd',label:string)=><div className="rule-field"><label htmlFor={id+key}>{label}</label><select id={id+key} className="overview-example" value={rule[key]} onChange={e=>change({...rule,[key]:Number(e.target.value)})}>{Array.from({length:24},(_,h)=><option key={h} value={h}>{String(h).padStart(2,'0')}:00</option>)}</select></div>
 return <details className="rule-proposal" data-edit-form={value===undefined?true:undefined} data-unsaved-changes={value===undefined?dirty:undefined}><summary>{value?'Edit reminder settings':'Try reminder timing'}</summary>
 <div className="rule-proposal__body">
 <p className="rule-muted">{value?'Change the settings, then preview when reminders would go out for a sample task.':'Sample only. Nothing is saved or sent.'}</p>
 <fieldset disabled={disabled} className="rule-fields"><legend>Reminder settings</legend><p className="rule-muted">Reminders go to the people assigned to the work: before it's due, on the due day and when it's overdue.</p>
 <div className="rule-grid">
 <div className="rule-field"><label htmlFor={id+'channel'}>Send by</label><select id={id+'channel'} className="overview-example" value={rule.channel} onChange={e=>change({...rule,channel:e.target.value as NotificationProposal['channel']})}><option value="in_app">In-app</option><option value="email">Email (not connected yet)</option><option value="telegram">Telegram (for people who connected it)</option></select></div>
 <div className="rule-field"><label htmlFor={id+'mode'}>How often</label><select id={id+'mode'} className="overview-example" value={rule.mode} onChange={e=>change({...rule,mode:e.target.value as NotificationProposal['mode']})}><option value="immediate">Right away</option><option value="digest">Daily digest</option><option value="mute">Off</option></select></div>
 <label className="rule-field">Days before due<input placeholder="Example: 2" className="overview-example" type="number" min={1} max={7} value={rule.beforeDays} onChange={e=>change({...rule,beforeDays:Number(e.target.value)})}/></label>
 <label className="rule-field">Repeat overdue reminders every (days)<input placeholder="Example: 2" className="overview-example" type="number" min={1} max={7} value={rule.overdueEveryDays} onChange={e=>change({...rule,overdueEveryDays:Number(e.target.value)})}/></label>
 {hour('hour','Reminder time')}{hour('quietStart','Quiet hours start')}{hour('quietEnd','Quiet hours end')}
 <label className="rule-field">Sample due date<input className="overview-example" type="date" value={due} onChange={e=>{setDue(e.target.value);setDirty(true);setRows(null);setError('')}}/></label>
 </div>
 <Checkbox label="Include the due day" checked={rule.dueDay} onChange={e=>change({...rule,dueDay:e.target.checked})}/>
 </fieldset><p className="rule-muted">Quiet hours only delay email and Telegram. Work always stays visible in the app.</p>
 <p className="rule-muted">Message wording: {externalTemplate(rule.template)}</p>
 <div className="rule-actions"><Button variant="secondary" disabled={disabled} onClick={preview}>Preview timing</Button></div>{error?<p className="rule-note rule-note--warn" role="alert">{error}</p>:null}
 {rows?<section className="rule-timing" aria-label="Timing preview"><h3>Timing preview</h3><p className="rule-muted">When reminders would go out for one sample task. Nothing is sent.</p><ol className="st-list">{rows.map(r=><li key={r.key}><div className="st-row"><span className="st-row__txt"><span className="st-row__title">{r.event==='before_due'?'Before due':r.event==='due'?'Due day':'Overdue'}, for {formatDay(r.logicalDay)}</span><span className="st-row__meta">Sent {formatDateTime(r.at)}</span></span>{rule.mode==='mute'?<span className="st-row__val"><StatusPill state="paused" label="Off"/></span>:null}</div></li>)}</ol></section>:null}
 </div>
 </details>
}
