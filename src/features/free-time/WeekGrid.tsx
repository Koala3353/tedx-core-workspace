import type { ReactNode } from 'react'
import { clock, dayNames, dayShort, type Block } from './schedule'

const range = (blocks: Block[]) => {
  const from = Math.min(480, ...blocks.map(b => b.start)), to = Math.max(1080, ...blocks.map(b => b.end))
  return { from: Math.floor(from / 60) * 60, to: Math.ceil(to / 60) * 60 }
}

/** A week of classes. Each class is a button when `onPick` is given. */
export function WeekGrid({ blocks, onPick }: { blocks: Block[]; onPick?: (index: number) => void }) {
  const { from, to } = range(blocks), days = blocks.some(b => b.day === 7) ? 7 : 6, hours = (to - from) / 60
  const place = (b: Block) => ({ gridColumn: b.day + 1, top: `${(b.start - from) / (to - from) * 100}%`, height: `${(b.end - b.start) / (to - from) * 100}%` })
  return <div className="ft-week" style={{ ['--days' as string]: days, ['--hours' as string]: hours }}>
    <div className="ft-week__head" aria-hidden="true"><span />{dayShort.slice(0, days).map(d => <span key={d}>{d}</span>)}</div>
    <div className="ft-week__body">
      <div className="ft-week__hours" aria-hidden="true">{Array.from({ length: hours }, (_, i) => <span key={i}>{clock(from + i * 60)}</span>)}</div>
      {Array.from({ length: days }, (_, d) => <ul key={d} className="ft-week__day" aria-label={dayNames[d]}>
        {blocks.map((b, i) => {
          if (b.day !== d + 1) return null
          const { top, height } = place(b)
          const inside: ReactNode = <><span className="ft-block__name">{b.label || 'Busy'}</span><span className="ft-block__time">{clock(b.start)} to {clock(b.end)}</span></>
          return <li key={i} style={{ top, height }}>{onPick
            ? <button type="button" className="ft-block" onClick={() => onPick(i)} aria-label={`${b.label || 'Busy'}, ${dayNames[d]}, ${clock(b.start)} to ${clock(b.end)}. Change it`}>{inside}</button>
            : <div className="ft-block">{inside}</div>}</li>
        })}
      </ul>)}
    </div>
  </div>
}
