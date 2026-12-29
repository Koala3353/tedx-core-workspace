import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { CalendarPlus, ChevronLeft, ChevronRight } from 'lucide-react'
import { CopyButton, InlineError, SelectField, SectionLoader } from '../../components/stage'
import { manilaToday } from '../../lib/format'
import { usePageRead } from '../today/reads'
import { teamHoursRead, type FreeTimeApi } from './api'
import { clock, dayShort, field } from './schedule'
import { bestTimes, clash, mondayOf, plusDays, weekday, weekSlots, type Slot } from './team'
import { formatDay, formatLongDay, names } from './words'

const lengths = [30, 60, 90, 120]
const firstHour = 480, lastHour = 1260
export const meetingLink = (slot: Slot, length: number, unit: string) => `/calendar?${new URLSearchParams({ compose: '1', on: slot.date, at: field(slot.start), until: field(slot.start + length), ...(unit ? { unit } : {}) })}`

/** For heads and PMs: when most of a committee is free, and who isn't. */
export function FindTime({ api, termId, epoch }: { api: FreeTimeApi; termId: string; epoch: number }) {
  const today = manilaToday()
  const [again, setAgain] = useState(0), read = usePageRead(teamHoursRead(api, termId), epoch + again)
  const [unit, setUnit] = useState<string | null>(null), [length, setLength] = useState(60), [monday, setMonday] = useState(() => mondayOf(weekday(today) > 4 ? plusDays(today, 3) : today)), [picked, setPicked] = useState<Slot | null>(null)
  const team = read.value
  const chosen = unit ?? (team?.units.length === 1 ? team.units[0].id : team?.units[0]?.id ?? '')
  const people = useMemo(() => team?.people.filter(p => !chosen || p.units.includes(chosen)) ?? [], [team, chosen])
  const shared = useMemo(() => people.filter(p => p.shared), [people]), waiting = people.filter(p => !p.shared)
  const slots = useMemo(() => weekSlots(shared, monday, length, firstHour, lastHour, 6, 60), [shared, monday, length])
  const best = useMemo(() => bestTimes(weekSlots(shared, monday, length, firstHour, lastHour), length, today), [shared, monday, length, today])
  if (!team) return read.error ? <InlineError title="Your team's free time didn't load" onRetry={() => setAgain(n => n + 1)} /> : <SectionLoader rows={5} label="Loading your team's free time" />

  const busy = (slot: Slot) => shared.flatMap(p => { const why = clash(p, slot.date, slot.start, slot.start + length); return why ? [{ name: p.name, why }] : [] })
  const move = (weeks: number) => { setMonday(plusDays(monday, weeks * 7)); setPicked(null) }
  const everyone = (free: number) => free === shared.length
  const words = (free: number) => everyone(free) ? shared.length === 1 ? 'The one person who shared is free' : `All ${shared.length} are free` : `${free} of ${shared.length} are free`
  const thisWeek = mondayOf(today)

  return <section className="ft-find" aria-labelledby="ft-find-title">
    <header className="ft-head"><h2 id="ft-find-title">Find a time to meet</h2><p>These are the times that clash with the fewest classes, exams and days away.</p></header>
    <div className="ft-filters">
      {team.units.length > 1 ? <SelectField id="ft-unit" label="Committee" value={chosen} onChange={e => { setUnit(e.target.value); setPicked(null) }}>{team.units.map(u => <option key={u.id} value={u.id}>{u.name}</option>)}<option value="">Everyone</option></SelectField> : null}
      <SelectField id="ft-length" label="How long" value={length} onChange={e => { setLength(Number(e.target.value)); setPicked(null) }}>{lengths.map(l => <option key={l} value={l}>{l < 60 ? `${l} minutes` : l === 60 ? '1 hour' : l === 90 ? '1 hour 30 minutes' : `${l / 60} hours`}</option>)}</SelectField>
      <div className="ft-weekpick" role="group" aria-label="Week"><button type="button" className="ft-x" aria-label="Week before" disabled={monday <= thisWeek} onClick={() => move(-1)}><ChevronLeft size={20} strokeWidth={1.75} aria-hidden="true" /></button>
        <span aria-live="polite">{formatDay(monday)} to {formatDay(plusDays(monday, 5))}</span>
        <button type="button" className="ft-x" aria-label="Week after" onClick={() => move(1)}><ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" /></button></div>
    </div>
    {!people.length ? <p className="ft-note">Nobody is in this committee yet, which leaves no one to plan around.</p>
      : !shared.length ? <div className="ft-ask"><h3>Nobody has added their schedule yet</h3><p>Send this to your group chat. It takes them about a minute.</p><Ask /></div>
      : <>
        {best.length ? <ol className="ft-best">{best.map(slot => {
          const out = busy(slot)
          return <li key={slot.date + slot.start}><div><h3>{formatLongDay(slot.date)}</h3><p className="ft-best__time">{clock(slot.start)} to {clock(slot.start + length)}</p>
            <p>{words(slot.free)}{out.length ? `. Not ${names(out.map(o => o.name))}` : ''}</p></div>
            <Link className="button button--secondary button--sm" to={meetingLink(slot, length, chosen)} aria-label={`Add a meeting on ${formatLongDay(slot.date)} at ${clock(slot.start)}`}><CalendarPlus className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Add meeting</Link></li>
        })}</ol> : <p className="ft-note">There are no free times left this week. Try the next one.</p>}
        <div className="ft-heat"><h3>The whole week</h3><p className="ft-note">Each box shows how many people can make a meeting that starts then. Tap one to see who.</p>
          <div className="ft-heat__scroll"><table><thead><tr><th scope="col"><span className="visually-hidden">Starts</span></th>{dayShort.slice(0, 6).map((d, i) => <th key={d} scope="col">{d}<span>{Number(plusDays(monday, i).slice(8))}</span></th>)}</tr></thead>
            <tbody>{Array.from({ length: (lastHour - firstHour) / 60 }, (_, i) => firstHour + i * 60).filter(start => start + length <= lastHour).map(start => <tr key={start}><th scope="row">{clock(start)}</th>
              {Array.from({ length: 6 }, (_, d) => {
                const slot = slots.find(s => s.date === plusDays(monday, d) && s.start === start)!, on = picked?.date === slot.date && picked.start === start, tone = (slot.free / shared.length) ** 2.4 * .88
                return <td key={d}><button type="button" aria-pressed={on} disabled={slot.date < today} style={{ ['--v' as string]: tone.toFixed(2) }} data-strong={tone > .62 || undefined}
                  aria-label={`${formatLongDay(slot.date)}, ${clock(start)}. ${words(slot.free)}`} onClick={() => setPicked(on ? null : slot)}>{slot.free}</button></td>
              })}</tr>)}</tbody></table></div>
          {picked ? <div className="ft-picked" role="status"><div><h3>{formatLongDay(picked.date)}, {clock(picked.start)} to {clock(picked.start + length)}</h3><p>{words(picked.free)}.</p>
            {busy(picked).length ? <ul>{busy(picked).map(b => <li key={b.name}>{b.name} {b.why === 'class' ? 'has class' : b.why === 'exams' ? 'has exams' : 'is away'}</li>)}</ul> : null}</div>
            <Link className="button button--secondary" to={meetingLink(picked, length, chosen)}><CalendarPlus className="icon" size={16} strokeWidth={1.75} aria-hidden="true" />Add meeting</Link></div> : null}
        </div>
        {waiting.length ? <div className="ft-ask"><h3>{waiting.length === 1 ? '1 person hasn\'t' : `${waiting.length} people haven't`} added their schedule</h3><p>{names(waiting.map(w => w.name), 8)} {waiting.length === 1 ? 'isn\'t' : 'aren\'t'} counted above, so remind them in your group chat.</p><Ask /></div> : null}
      </>}
  </section>
}

function Ask() {
  const link = new URL(`${import.meta.env.BASE_URL}calendar?view=free`, location.origin).href
  return <CopyButton label="Copy a reminder" value={`Please add your class schedule to the TEDx workspace so we can pick meeting times that work for you. A screenshot of My Class Schedule in AISIS is enough: ${link}`} ariaLabel="Copy a reminder to send" />
}
