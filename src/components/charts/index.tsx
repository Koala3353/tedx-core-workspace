import { useId, useLayoutEffect, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent, type ReactNode } from 'react'
import { Link } from 'react-router'
import './charts.css'

/**
 * Small SVG charts in the Stage look, with no chart library.
 * Pick by the question: how much per thing (RankedBars), how it changes over time (TrendChart),
 * when things pile up (HeatMap), one number (Stats). At most three series, always with a table view.
 */
/** `slot` picks one of the three colours (1 blue, 2 orange, 3 green); without it the order decides. */
export type Series = { key: string; label: string; slot?: 1 | 2 | 3 }
export type Point = { label: string; values: Record<string, number> }
const ink = (s: Series, index: number) => `var(--ch-${s.slot ?? index + 1})`
const color = (s: Series, index: number) => ({ '--c': ink(s, index) }) as CSSProperties
const n = (value: number) => value.toLocaleString('en-PH')

/** The card around a chart: a title, one sentence saying what it shows, the same data as a table, and a link to the list behind it. */
export function ChartCard({ title, say, table, legend, empty, wide, more, level = 2, children }: {
  title: string; say?: ReactNode; legend?: Series[]; empty?: string | false; wide?: boolean; more?: { to: string; label: string }; level?: 2 | 3
  table?: { head: string[]; rows: (string | number)[][] }; children: ReactNode
}) {
  const id = useId()
  const [asTable, setAsTable] = useState(false)
  const Heading = level === 2 ? 'h2' : 'h3'
  return <section className={`ch${wide ? ' ch--wide' : ''}`} aria-labelledby={id}>
    <div className="ch__head">
      <div><Heading id={id}>{title}</Heading>{say ? <p className="ch__say">{say}</p> : null}</div>
      {table && !empty ? <button type="button" className="ch__toggle" aria-pressed={asTable} onClick={() => setAsTable(!asTable)}>{asTable ? 'Chart' : 'Table'}<span className="visually-hidden">: {title}</span></button> : null}
    </div>
    {empty ? <p className="ch__none">{empty}</p> : asTable && table ? <div className="ch__table"><table>
      <thead><tr>{table.head.map(h => <th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{table.rows.map((row, i) => <tr key={i}>{row.map((cell, j) => <td key={j}>{typeof cell === 'number' ? n(cell) : cell}</td>)}</tr>)}</tbody>
    </table></div> : <>
      {legend && legend.length > 1 ? <ul className="ch__legend">{legend.map((s, i) => <li key={s.key}><i className="ch__key" style={color(s, i)} aria-hidden="true" />{s.label}</li>)}</ul> : null}
      {children}
    </>}
    {more ? <Link className="ch__more" to={more.to}>{more.label}</Link> : null}
  </section>
}

/** One bar per thing, longest first as given. With several series the bar is split in the legend's order. */
export function RankedBars({ rows, series, unit = '', max: full }: { rows: { key: string; label: string; to?: string; values: Record<string, number>; note?: string }[]; series: Series[]; unit?: string
  /** What a full bar stands for, such as everyone in the team. Defaults to the longest row. */
  max?: number }) {
  const total = (values: Record<string, number>) => series.reduce((sum, s) => sum + (values[s.key] ?? 0), 0)
  const max = Math.max(1, full ?? 0, ...rows.map(r => total(r.values)))
  return <ul className="ch-rank">{rows.map(row => {
    const words = series.map(s => `${series.length > 1 ? s.label + ' ' : ''}${n(row.values[s.key] ?? 0)}${unit}`).join(', ')
    const body = <><span className="ch-rank__name">{row.label}</span>
      <span className="ch-rank__track" title={words} aria-hidden="true">{series.map((s, i) => row.values[s.key] ? <i key={s.key} style={{ ...color(s, i), width: `${row.values[s.key] / max * 100}%` }} /> : null)}</span>
      <span className="ch-rank__val"><span aria-hidden="true">{row.note ?? n(total(row.values)) + unit}</span><span className="visually-hidden">{words}</span></span></>
    return <li key={row.key}>{row.to ? <Link className="ch-rank__row" to={row.to}>{body}</Link> : <div className="ch-rank__row">{body}</div>}</li>
  })}</ul>
}

const niceMax = (value: number) => { if (value <= 4) return 4; const p = 10 ** Math.floor(Math.log10(value)); return [1, 2, 4, 5, 10].map(m => m * p).find(m => m >= value)! }

/** Change over time: columns (stacked when there are several series), pairs (side by side, to compare) or lines, with a readout on hover, touch or arrow keys. */
export function TrendChart({ points, series, kind = 'columns', label, height = 200, unit = '' }: { points: Point[]; series: Series[]; kind?: 'columns' | 'pairs' | 'lines'; label: string; height?: number; unit?: string }) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(560)
  const [at, setAt] = useState<number | null>(null)
  useLayoutEffect(() => {
    const el = box.current
    if (!el) return
    const read = () => setWidth(Math.max(240, el.clientWidth))
    read()
    const watch = new ResizeObserver(read)
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const left = 32, right = 8, top = 10, bottom = 26
  const w = width - left - right, h = height - top - bottom
  const sum = (p: Point) => series.reduce((t, s) => t + (p.values[s.key] ?? 0), 0)
  const max = niceMax(Math.max(0, ...points.map(p => kind === 'columns' ? sum(p) : Math.max(...series.map(s => p.values[s.key] ?? 0)))))
  const step = w / Math.max(1, points.length)
  const x = (i: number) => left + step * (i + .5)
  const y = (v: number) => top + h - v / max * h
  const pairs = kind === 'pairs', many = pairs ? series.length : 1
  const bar = Math.min(pairs ? 18 : 28, Math.max(3, (step - (pairs ? 8 : 4) - 2 * (many - 1)) / many))
  const every = Math.ceil(points.length / Math.max(2, Math.floor(w / 64)))
  const pick = (event: PointerEvent) => { const r = event.currentTarget.getBoundingClientRect(); setAt(Math.min(points.length - 1, Math.max(0, Math.floor(((event.clientX - r.left) / r.width * width - left) / step)))) }
  const keys = (event: KeyboardEvent) => {
    const d = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (event.key === 'Escape') setAt(null)
    if (d) { event.preventDefault(); setAt(i => Math.min(points.length - 1, Math.max(0, (i ?? (d > 0 ? -1 : points.length)) + d))) }
  }
  const p = at === null ? null : points[at]
  const say = (q: Point) => `${q.label}: ${series.map(s => `${series.length > 1 ? s.label + ' ' : ''}${n(q.values[s.key] ?? 0)}${unit}`).join(', ')}`
  return <div ref={box} style={{ position: 'relative' }}>
    <svg className="ch-svg" viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`${label}. ${points.length ? `Latest, ${say(points[points.length - 1])}. Use the arrow keys to read each one.` : ''}`} tabIndex={0}
      onPointerMove={pick} onPointerDown={pick} onPointerLeave={() => setAt(null)} onKeyDown={keys} onBlur={() => setAt(null)}>
      {[0, .5, 1].map(f => <g key={f}><line className={f ? 'ch-grid' : 'ch-base'} x1={left} x2={width - right} y1={y(max * f)} y2={y(max * f)} /><text x={left - 8} y={y(max * f) + 4} textAnchor="end">{n(max * f)}</text></g>)}
      {p && kind === 'lines' ? <line className="ch-cross" x1={x(at!)} x2={x(at!)} y1={top} y2={top + h} /> : null}
      {kind !== 'lines' ? points.map((q, i) => {
        let base = 0
        return <g key={i} opacity={at === null || at === i ? 1 : .45}>{series.map((s, k) => {
          const v = q.values[s.key] ?? 0
          if (!v) return null
          const y0 = y(base), y1 = y(base + v); if (!pairs) base += v
          const last = pairs || !series.slice(k + 1).some(o => q.values[o.key])
          const tall = Math.max(1, y0 - y1 - (last ? 0 : 2)), r = last ? Math.min(4, tall, bar / 2) : 0, l = pairs ? x(i) - (many * bar + 2 * (many - 1)) / 2 + k * (bar + 2) : x(i) - bar / 2
          return <path key={s.key} style={{ fill: ink(s, k) }} d={`M${l} ${y0}v${-(tall - r)}q0 ${-r} ${r} ${-r}h${bar - 2 * r}q${r} 0 ${r} ${r}v${tall - r}z`} />
        })}</g>
      }) : series.map((s, k) => <g key={s.key}>
        <polyline className="ch-line" style={{ stroke: ink(s, k) }} points={points.map((q, i) => `${x(i)},${y(q.values[s.key] ?? 0)}`).join(' ')} />
        {p ? <circle cx={x(at!)} cy={y(p.values[s.key] ?? 0)} r={5} style={{ fill: ink(s, k), stroke: 'var(--ch-surface)', strokeWidth: 2 }} /> : null}
      </g>)}
      {points.map((q, i) => (points.length - 1 - i) % every === 0 ? <text key={i} x={x(i)} y={height - 8} textAnchor="middle">{q.label}</text> : null)}
    </svg>
    {p ? <div className="ch-tip" style={{ left: Math.min(width - 90, Math.max(90, x(at!))), top: Math.max(56, y(kind === 'columns' ? sum(p) : Math.max(...series.map(s => p.values[s.key] ?? 0))) - 10) }}><b>{p.label}</b>{series.map(s => <span key={s.key} style={{ display: 'block' }}>{series.length > 1 ? s.label + ': ' : ''}{n(p.values[s.key] ?? 0)}{unit}</span>)}</div> : null}
    <span className="visually-hidden" aria-live="polite">{p ? say(p) : ''}</span>
  </div>
}

/** When or where things pile up: rows by columns, darker for more. */
export function HeatMap({ rows, columns, value, label, numbers = true, rowHead = '', firstWidth, cellWidth }: {
  rows: { key: string; label: string; to?: string }[]; columns: { key: string; label: string; short?: string }[]
  value: (row: string, column: string) => number; label: string; numbers?: boolean; rowHead?: string; firstWidth?: string
  /** Narrowest a column may get, in pixels, before the chart scrolls sideways. */
  cellWidth?: number
}) {
  const max = Math.max(1, ...rows.flatMap(r => columns.map(c => value(r.key, c.key))))
  return <div className="ch-heatbox"><div className="ch-heat" tabIndex={0} role="region" aria-label={label} style={{ '--ch-cols': columns.length, ...(firstWidth ? { '--ch-first': firstWidth } : null), ...(cellWidth ? { '--ch-cell': cellWidth + 'px' } : null) } as CSSProperties}><table>
    <colgroup><col />{columns.map(c => <col key={c.key} />)}</colgroup>
    <thead><tr><th scope="col"><span className="visually-hidden">{rowHead || 'Name'}</span></th>{columns.map(c => <th key={c.key} scope="col">{c.short !== undefined ? <><span aria-hidden="true">{c.short}</span><span className="visually-hidden">{c.label}</span></> : c.label}</th>)}</tr></thead>
    <tbody>{rows.map(r => <tr key={r.key}><th scope="row">{r.to ? <Link to={r.to}>{r.label}</Link> : r.label}</th>{columns.map(c => {
      const v = value(r.key, c.key), share = v ? .15 + .85 * v / max : 0
      return <td key={c.key} style={{ '--v': share } as CSSProperties} data-zero={v ? undefined : ''} data-strong={share > .82 ? '' : undefined} title={`${r.label}, ${c.label}: ${n(v)}`}>{numbers ? v ? n(v) : '' : <span className="visually-hidden">{n(v)}</span>}{numbers && !v ? <span className="visually-hidden">0</span> : null}</td>
    })}</tr>)}</tbody>
  </table></div><p className="ch-heat__scale" aria-hidden="true">Fewer<i />More, up to {n(max)}</p></div>
}

/** Headline numbers. Give each one a short line that says what it means. */
export function Stats({ items }: { items: { label: string; value: ReactNode; sub?: ReactNode; tone?: 'warn'; to?: string }[] }) {
  return <ul className="ch-stats">{items.map(item => {
    const body = <><span className="ch-stat__k">{item.label}</span><span className="ch-stat__n" data-tone={item.tone}>{typeof item.value === 'number' ? n(item.value) : item.value}</span>{item.sub ? <span className="ch-stat__sub">{item.sub}</span> : null}</>
    return <li key={item.label}>{item.to ? <Link className="ch-stat" to={item.to}>{body}</Link> : <div className="ch-stat">{body}</div>}</li>
  })}</ul>
}

/** Two charts side by side on laptops, one column on phones. Give a chart `wide` to span both. */
export function ChartGrid({ children }: { children: ReactNode }) { return <div className="ch-gridwrap">{children}</div> }
