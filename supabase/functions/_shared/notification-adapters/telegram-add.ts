// Reads "/add Call the caterer Friday" as a title and a due date (Asia/Manila). Only a date at the very end
// counts, and the member always sees the result on a card before anything is saved, so a wrong guess costs
// one press on Cancel. Slash dates (3/4) are left in the title because they can be read two ways.
const DAY=86400000
const WEEKDAYS=['sunday','monday','tuesday','wednesday','thursday','friday','saturday']
const MONTHS=['january','february','march','april','may','june','july','august','september','october','november','december']
const weekday='(sun(?:day)?|mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:rs?(?:day)?)?|fri(?:day)?|sat(?:urday)?)'
const month='(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const ordinal='(\\d{1,2})(?:st|nd|rd|th)?'
const lead='(?:^|[\\s,]+)(?:(?:due|by|on|before)\\s+)*'
const pattern=(body:string)=>new RegExp(lead+'(?:'+body+')[.!]?$','i')

const iso=(time:number)=>new Date(time).toISOString().slice(0,10)
function calendarDate(year:number,monthIndex:number,date:number):number|null {
  const time=Date.UTC(year,monthIndex,date),check=new Date(time)
  return check.getUTCMonth()===monthIndex&&check.getUTCDate()===date?time:null
}
function named(monthName:string,date:string,year:string|undefined,today:number):number|null {
  const index=MONTHS.findIndex(name=>name.startsWith(monthName.toLowerCase().slice(0,3)))
  const thisYear=new Date(today).getUTCFullYear()
  if(year)return calendarDate(Number(year),index,Number(date))
  const time=calendarDate(thisYear,index,Number(date))
  return time!==null&&time>=today?time:calendarDate(thisYear+1,index,Number(date))
}

const rules:[RegExp,(match:RegExpMatchArray,today:number)=>number|null][]=[
  [pattern('today|tonight'),(_,today)=>today],
  [pattern('tomorrow|tmrw|tmr'),(_,today)=>today+DAY],
  [pattern('in\\s+(\\d{1,2})\\s+(day|week)s?'),(m,today)=>today+Number(m[1])*(m[2].toLowerCase()==='week'?7:1)*DAY],
  [pattern('next\\s+week'),(_,today)=>today+7*DAY],
  // "next Friday" is the one in next week (Monday to Sunday); "Friday" and "this Friday" are the coming one,
  // and the same weekday as today means a week from now.
  [pattern('(?:(next|this)\\s+)?'+weekday),(m,today)=>{
    if(/\bthe\s+(?:sun|sat)[.!]?$/i.test(m.input??''))return null
    const wanted=WEEKDAYS.findIndex(name=>name.startsWith(m[2].toLowerCase().slice(0,3))),now=new Date(today).getUTCDay()
    if(m[1]?.toLowerCase()==='next')return today+(7-(now+6)%7+(wanted+6)%7)*DAY
    return today+((wanted-now+7)%7||7)*DAY
  }],
  [pattern(ordinal+'\\s+'+month+'(?:,?\\s+(20\\d\\d))?'),(m,today)=>named(m[2],m[1],m[3],today)],
  [pattern(month+'\\s+'+ordinal+'(?:,?\\s+(20\\d\\d))?'),(m,today)=>named(m[1],m[2],m[3],today)],
  [pattern('(20\\d\\d)-(\\d\\d)-(\\d\\d)'),m=>calendarDate(Number(m[1]),Number(m[2])-1,Number(m[3]))],
]

export function parseTask(value:string,todayIso:string):{title:string|null;due:string|null} {
  const clean=value.replace(/[\p{Cc}\u2028\u2029]+/gu,' ').replace(/\s+/g,' ').trim()
  const today=Date.parse(todayIso+'T00:00:00Z')
  for(const [rule,read] of rules) {
    const match=clean.match(rule)
    if(!match)continue
    const time=read(match,today),title=clean.slice(0,match.index).trim()
    // A date in the past, or a text that is only a date, stays in the title so nothing typed is lost.
    if(time!==null&&time>=today&&title)return {title:title.slice(0,200),due:iso(time)}
  }
  return {title:clean.slice(0,200).trim()||null,due:null}
}
