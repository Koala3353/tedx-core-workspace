/**
 * Class hours: reading an AISIS schedule, pasted or photographed, into weekly blocks.
 *
 * AISIS "My Class Schedule" is a grid: a Time column with half-hour rows ("0800-0830"), one column per
 * day, and the class repeated in every row it covers. Lines such as "M-TH 0800-0930" also work, where
 * the dash joins two days (Monday and Thursday), as AISIS writes them.
 */
export type Block = { day: number; start: number; end: number; label?: string }
/** A word found in a picture, in pixels. */
export type Word = { text: string; x0: number; y0: number; x1: number; y1: number }
/** What the reader found in a picture: words, and where the table's upright lines are, all in pixels of `width`. */
export type Picture = { words: Word[]; width: number; lines: number[] }
/** Where the day columns are, as fractions of the picture's width. A second screenshot can reuse them. */
export type Columns = { day: number; x: number }[]

export const dayNames = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']
export const dayShort = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

/** 570 gives "9:30 AM". */
export function clock(minutes: number): string {
  const h = Math.floor(minutes / 60) % 24, m = minutes % 60
  return `${h % 12 || 12}${m ? ':' + String(m).padStart(2, '0') : ''} ${h < 12 ? 'AM' : 'PM'}`
}
/** 570 gives "09:30", for a time field. */
export const field = (minutes: number) => `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
export const fromField = (value: string) => { const m = /^(\d{1,2}):(\d{2})$/.exec(value); return m ? Number(m[1]) * 60 + Number(m[2]) : null }

const digits = (text: string) => text.replace(/[Oo]/g, '0').replace(/[Il|]/g, '1').replace(/[–—~_]/g, '-')
const slot = /^(\d{3,4})-(\d{3,4})$/
function hhmm(value: string): number | null {
  const n = value.padStart(4, '0'), h = Number(n.slice(0, 2)), m = Number(n.slice(2))
  return h < 24 && m < 60 ? h * 60 + m : null
}
/** "0800-0830" in minutes, forgiving letters a picture reader mixes up with digits. */
function slotOf(text: string): { start: number; end: number } | null {
  const m = slot.exec(digits(text).replace(/[\s:.,]/g, ''))
  if (!m) return null
  const start = hhmm(m[1]), end = hhmm(m[2])
  return start !== null && end !== null && end > start && end - start <= 180 ? { start, end } : null
}
function dayOf(text: string): number | null {
  const key = text.toLowerCase().replace(/[^a-z]/g, '')
  const at = [/^mon(day)?$/, /^tue(s|sday)?$/, /^wed(nesday)?$/, /^thu(r|rs|rsday)?$/, /^fri(day)?$/, /^sat(urday)?$/, /^sun(day)?$/].findIndex(p => p.test(key))
  return at < 0 ? null : at + 1
}
const tidy = (text: string) => text.replace(/\s+/g, ' ').trim()
/** How alike two readings of the same cell are, from 0 to 1. */
function alike(a: string, b: string) {
  const x = new Set(a.toLowerCase().split(/\W+/).filter(Boolean)), y = new Set(b.toLowerCase().split(/\W+/).filter(Boolean))
  if (!x.size || !y.size) return 0
  return [...x].filter(w => y.has(w)).length / Math.min(x.size, y.size)
}

type Row = { start: number; end: number; cells: Map<number, string> }
/** Joins touching rows of the same class into one block per day. */
function blocksFrom(rows: Row[]): Block[] {
  const out: Block[] = []
  const sorted = [...rows].sort((a, b) => a.start - b.start)
  for (let day = 1; day <= 7; day++) {
    let open: Block | null = null
    for (const row of sorted) {
      const text = tidy(row.cells.get(day) ?? '')
      if (!text) continue
      if (open && row.start <= open.end && alike(open.label ?? '', text) >= .4) {
        open.end = Math.max(open.end, row.end)
        if (text.length > (open.label ?? '').length) open.label = text
      } else out.push(open = { day, start: row.start, end: row.end, label: text })
    }
  }
  return out.map(b => ({ ...b, label: shortLabel(b.label ?? '') }))
}
/** "ITMGT 25.03 N SEC-A210A (FULLY ONSITE)" becomes "ITMGT 25.03 N": the room and mode are not needed. */
export function shortLabel(text: string): string {
  const cut = /^([A-Za-z]{2,10})\s?(\d{1,3}(?:\.\d{1,2})?)(?:\s?([A-Z0-9]{1,4})(?![\w-]))?/.exec(tidy(text))
  if (cut) return [cut[1], cut[2], cut[3]].filter(Boolean).join(' ')
  return tidy(text).slice(0, 60)
}

/** The grid copied from the page: rows with tabs between the day columns. */
function fromTable(text: string): Block[] {
  const lines = text.replace(/\r/g, '').split('\n')
  const head = lines.findIndex(l => /\btime\b/i.test(l.split('\t')[0] ?? '') && l.split('\t').filter(c => dayOf(c)).length >= 3)
  if (head < 0) return []
  const days = lines[head].split('\t').map(c => dayOf(c))
  // A class name can wrap inside its cell, which splits a row over several lines.
  const joined: string[] = []
  for (const line of lines.slice(head + 1)) {
    if (slotOf(line.split('\t')[0].trim())) joined.push(line)
    else if (joined.length && line.trim()) joined[joined.length - 1] += ' ' + line
  }
  const rows = joined.map(line => {
    const cells = line.split('\t'), time = slotOf(cells[0].trim())!
    return { ...time, cells: new Map(cells.flatMap((c, i) => days[i] && tidy(c) ? [[days[i]!, c] as const] : [])) }
  })
  return blocksFrom(rows)
}

const dayCode: Record<string, number[]> = { M: [1], T: [2], W: [3], TH: [4], H: [4], F: [5], S: [6], SA: [6], SAT: [6], SU: [7], SUN: [7], MON: [1], TUE: [2], TUES: [2], WED: [3], THU: [4], THUR: [4], THURS: [4], FRI: [5] }
/** "M-TH", "TTH", "MWF" or "Tue/Fri" as day numbers. */
export function daysOf(text: string): number[] {
  const t = text.toUpperCase().trim()
  if (!t || !/^[A-Z]+(?:[-/, &]+[A-Z]+)*$/.test(t)) return []
  const days: number[] = []
  for (const part of t.split(/[-/, &]+/)) {
    if (dayCode[part]) { days.push(...dayCode[part]); continue }
    const bits = part.match(/TH|SAT|SA|SU|[MTWFS]/g)
    if (!bits || bits.join('') !== part) return []
    for (const b of bits) days.push(...dayCode[b])
  }
  return [...new Set(days)].sort()
}
const range = /(\d{1,2}:\d{2}|\d{3,4}|\d{1,2})\s*([ap]\.?m\.?)?\s*(?:-|–|to)\s*(\d{1,2}:\d{2}|\d{3,4}|\d{1,2})\s*([ap]\.?m\.?)?/i
function minute(text: string, half?: string): number | null {
  const raw = text.includes(':') ? text.replace(':', '') : text.length <= 2 ? text + '00' : text
  const value = hhmm(raw)
  if (value === null) return null
  if (!half) return value
  const pm = /^p/i.test(half), h = Math.floor(value / 60)
  if (h > 12) return value
  return (h % 12 + (pm ? 12 : 0)) * 60 + value % 60
}
/** Lines such as "CSCI 30 A  M-TH 0800-0930  SEC-A210" or "Wed 2:00-5:00 PM". */
function fromLines(text: string): Block[] {
  const out: Block[] = []
  for (const line of text.replace(/\r/g, '').split('\n')) {
    const found = /(^|[\s,(])([A-Za-z]+(?:\s?[-/&,]\s?[A-Za-z]+)*)[\s,:]+(?=\d)/g
    for (let m = found.exec(line); m; m = found.exec(line)) {
      const days = daysOf(m[2].replace(/\s/g, ''))
      if (!days.length) continue
      const rest = line.slice(m.index + m[0].length), time = range.exec(rest)
      if (!time || time.index !== 0) continue
      const end = minute(time[3], time[4]); let start = minute(time[1], time[2] ?? time[4])
      if (start !== null && end !== null && start >= end && !time[2]) start = minute(time[1], 'am')
      if (start === null || end === null || start >= end) continue
      const label = tidy(line.slice(0, m.index).replace(/\t/g, ' ')) || undefined
      for (const day of days) out.push({ day, start, end, ...(label ? { label: shortLabel(label) } : {}) })
      break
    }
  }
  return out
}

/** Reads whatever was pasted. Empty when nothing looks like class hours. */
export function readText(text: string): Block[] { const table = fromTable(text); return clean(table.length ? table : fromLines(text)) }

/** Day columns from the table's own lines: the gap that holds the times, then one gap per day from Monday. */
function columnsFromLines(lines: number[], labels: { x: number }[], width: number): Columns | null {
  if (lines.length < 5 || labels.length < 2) return null
  const at = median(labels.map(l => l.x)), edges = [...lines]
  const first = edges.findIndex(x => x > at)
  if (first < 0) return null
  const days = edges.slice(first)
  const gap = median(days.slice(1).map((x, i) => x - days[i]))
  // The right border can be cut off, so one more column may start at the last line.
  if (width - days[days.length - 1] > gap * .6 && days.length < 7) days.push(days[days.length - 1] + gap)
  const spans = days.slice(1).map((x, i) => ({ mid: (x + days[i]) / 2, size: x - days[i] }))
  if (spans.length < 3 || spans.length > 7 || spans.some(s => s.size < gap * .5 || s.size > gap * 1.9)) return null
  return spans.map((s, i) => ({ day: i + 1, x: s.mid / width }))
}
/** Half-hour rows are evenly spaced, so times the reader missed can be filled in from the ones around them. */
function fillRows<T extends { start: number; end: number; y: number }>(labels: T[], bottom: number): { start: number; end: number; y: number }[] {
  const sorted = [...labels].sort((a, b) => a.y - b.y), length = median(sorted.map(l => l.end - l.start)) || 30
  const steps = sorted.slice(1).flatMap((l, i) => l.start > sorted[i].start ? [(l.y - sorted[i].y) / ((l.start - sorted[i].start) / length)] : [])
  const step = median(steps)
  // A label out of step with the rest was misread, so it is dropped rather than trusted.
  const base = median(sorted.map(l => l.y - l.start / length * step))
  const good = step > 0 ? sorted.filter(l => Math.abs(l.y - (base + l.start / length * step)) < step * .8) : []
  if (good.length < Math.max(2, sorted.length * .6)) return sorted
  const out: { start: number; end: number; y: number }[] = []
  const last = good[good.length - 1]
  for (let start = good[0].start; ; start += length) {
    const known = good.find(l => l.start === start)
    const above = [...good].reverse().find(l => l.start < start), below = good.find(l => l.start > start)
    const y = known?.y ?? (above && below ? above.y + (below.y - above.y) * (start - above.start) / (below.start - above.start) : last.y + (start - last.start) / length * step)
    if (start > last.start && y > bottom + step * .5 || start + length > 24 * 60) break
    out.push({ start, end: start + length, y })
  }
  return out
}

/** Reads the words found in a screenshot of the grid. `known` helps a second screenshot without the day names. */
export function readWords({ words, width, lines }: Picture, known?: Columns): { blocks: Block[]; columns: Columns | null; rows: number } {
  const mid = (w: Word) => (w.x0 + w.x1) / 2, middle = (w: Word) => (w.y0 + w.y1) / 2
  const height = median(words.map(w => w.y1 - w.y0)) || 12
  // The day names sit on one line; take the line that has the most of them.
  const names = words.flatMap(w => { const day = dayOf(w.text); return day ? [{ w, day }] : [] })
  const heading = names.map(a => names.filter(b => Math.abs(middle(a.w) - middle(b.w)) < height * 1.5)).sort((a, b) => b.length - a.length)[0] ?? []
  const found = new Map(heading.map(n => [n.day, mid(n.w)]))
  let columns: Columns | null = found.size >= 3 ? spread(found).map(c => ({ day: c.day, x: c.x / width })) : null
  const top = columns ? median(heading.map(n => middle(n.w))) : -Infinity
  // Time labels: one word, or a pair such as "0800 -0830" that the reader split.
  const labels: { start: number; end: number; y: number; x: number; x1: number }[] = []
  const lefts = [...words].sort((a, b) => middle(a) - middle(b) || a.x0 - b.x0)
  const start = columns ?? known, first = start ? Math.min(...start.map(c => c.x)) * width : Infinity
  for (const w of lefts) {
    if (middle(w) <= top || mid(w) >= first) continue
    const near = words.filter(o => o !== w && Math.abs(middle(o) - middle(w)) < height * .6 && o.x0 >= w.x0 && mid(o) < first).sort((a, b) => a.x0 - b.x0)
    const time = slotOf(w.text) ?? slotOf([w, ...near].map(o => o.text).join(''))
    if (time && !labels.some(l => l.start === time.start)) labels.push({ ...time, y: middle(w), x: mid(w), x1: w.x1 })
  }
  columns = columnsFromLines(lines, labels, width) ?? columns ?? known ?? null
  if (!columns || labels.length < 2) return { blocks: [], columns, rows: labels.length }
  const edge = Math.max(...labels.map(l => l.x1)), used = columns
  const rows = fillRows(labels, Math.max(...words.map(middle))).map(l => ({ ...l, cells: new Map<number, string>(), centred: new Set<number>() }))
  for (const w of [...words].sort((a, b) => Math.abs(middle(a) - middle(b)) < height * .5 ? a.x0 - b.x0 : middle(a) - middle(b))) {
    if (middle(w) <= top + height * .5 || w.x0 <= edge - height * .5 || !/[A-Za-z0-9]/.test(w.text)) continue
    const row = rows.reduce((a, b) => Math.abs(b.y - middle(w)) < Math.abs(a.y - middle(w)) ? b : a)
    if (Math.abs(row.y - middle(w)) > height * 6) continue
    const day = used.reduce((a, b) => Math.abs(b.x * width - mid(w)) < Math.abs(a.x * width - mid(w)) ? b : a).day
    row.cells.set(day, tidy((row.cells.get(day) ?? '') + ' ' + w.text))
    // A class is centred on its own row. Lines that only spill over from a taller neighbour are not.
    if (Math.abs(row.y - middle(w)) <= height * 1.1) row.centred.add(day)
  }
  for (const row of rows) for (const day of [...row.cells.keys()]) if (!row.centred.has(day)) row.cells.delete(day)
  return { blocks: clean(blocksFrom(rows)), columns, rows: labels.length }
}

const median = (list: number[]) => { const s = [...list].sort((a, b) => a - b); return s[Math.floor(s.length / 2)] ?? 0 }
/** Fills in day columns the reader missed, using the spacing of the ones it found. */
function spread(found: Map<number, number>): Columns {
  const known = [...found].sort((a, b) => a[0] - b[0])
  const [d0, x0] = known[0], [d1, x1] = known[known.length - 1], step = (x1 - x0) / Math.max(1, d1 - d0)
  return Array.from({ length: Math.max(6, d1) }, (_, i) => i + 1).map(day => ({ day, x: found.get(day) ?? x0 + (day - d0) * step }))
}

/** Sorted, sensible and without overlaps on the same day. */
export function clean(blocks: Block[]): Block[] {
  const out: Block[] = []
  for (const b of [...blocks].sort((a, z) => a.day - z.day || a.start - z.start || a.end - z.end)) {
    if (b.end <= b.start || b.day < 1 || b.day > 7) continue
    const last = out[out.length - 1]
    if (last && last.day === b.day && b.start < last.end) { last.end = Math.max(last.end, b.end); continue }
    out.push({ ...b })
  }
  return out.slice(0, 80)
}
